"""
A farmer, fisherfolk or organization edits their own profile directly, once every EDIT_EVERY_DAYS days.

Nothing waits for an approval: the change is saved at once, the office is told what changed, and one ProfileChangeRequest row per
detail keeps the old and new value (status APPROVED with no review date: nobody reviewed it). Those rows are also how the last edit
is known. Rows with a review date are the requests the office used to decide; they stay in the record's history and never count as
an edit. A correction by the office writes no row, so it does not use up the person's edit either.

Own-record-only: the record is never taken from the request body, it is resolved from the signed-in account, so there is no id for a
client to tamper with. Only the details in EDITABLE are ever read or written; any other one is refused.
"""
from datetime import timedelta

from django.db import transaction
from django.utils import timezone
from rest_framework import serializers, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.login_email import validate_record_email
from accounts.models import User
from associations.models import FarmersOrganization, FisherfolkOrganization
from core.constants import BARANGAY_CHOICES
from core.models import ProfileChangeRequest
from core.notifications import PROFILE_EDITED, fit, notify_staff
from core.validators import validate_contact_number
from farmers.models import Farmer
from fisheries.models import Fisherfolk

EDIT_EVERY_DAYS = 30

RECORD_MODELS = {
    ProfileChangeRequest.RecordType.FARMER: Farmer,
    ProfileChangeRequest.RecordType.FISHERFOLK: Fisherfolk,
    ProfileChangeRequest.RecordType.FARMERS_ORG: FarmersOrganization,
    ProfileChangeRequest.RecordType.FISHERFOLK_ORG: FisherfolkOrganization,
}

# What each kind of account may change by itself, as { detail: may it be left empty }. Everything else is the office's.
_PERSON = {'first_name': False, 'middle_name': True, 'last_name': False, 'barangay': False, 'contact_number': True}
_ORGANIZATION = {'name': False, 'barangay': False, 'street_address': True, 'email_address': False, 'contact_person': False,
                 'contact_number': False}
EDITABLE = {
    ProfileChangeRequest.RecordType.FARMER: _PERSON,
    ProfileChangeRequest.RecordType.FISHERFOLK: _PERSON,
    ProfileChangeRequest.RecordType.FARMERS_ORG: _ORGANIZATION,
    ProfileChangeRequest.RecordType.FISHERFOLK_ORG: _ORGANIZATION,
}

VALID_BARANGAYS = {b[0] for b in BARANGAY_CHOICES}

FIELD_LABELS = {
    'first_name': 'first name',
    'middle_name': 'middle name',
    'last_name': 'last name',
    'barangay': 'barangay',
    'name': 'organization name',
    'street_address': 'street address',
    'email_address': 'email address',
    'contact_person': 'contact person',
    'contact_number': 'contact number',
}


def _record_label(record):
    return getattr(record, 'full_name', None) or getattr(record, 'name', '') or str(record)


def next_edit_date(record_type, record_id):
    """The first day the profile may be edited again, or None when it was never edited. A day, not an hour: the screen names the day,
    so an edit made late in the evening must not hold the person until late in the evening."""
    last = (ProfileChangeRequest.objects
            .filter(linked_record_type=record_type, linked_record_id=record_id,
                    status=ProfileChangeRequest.Status.APPROVED, reviewed_at__isnull=True)
            .order_by('-requested_at').values_list('requested_at', flat=True).first())
    return None if last is None else timezone.localtime(last).date() + timedelta(days=EDIT_EVERY_DAYS)


def edit_state(record_type, record_id):
    next_date = next_edit_date(record_type, record_id)
    can_edit = next_date is None or timezone.localdate() >= next_date
    return {'can_edit': can_edit, 'next_edit_date': None if can_edit else next_date}


def _checked(field, value, record_type, record):
    """The value to store for one detail, or a ValidationError that says what is wrong with it."""
    if not isinstance(value, str):
        raise serializers.ValidationError('Enter this as text.')
    value = value.strip()
    if not value and not EDITABLE[record_type][field]:
        raise serializers.ValidationError('This cannot be empty.')
    limit = record._meta.get_field(field).max_length
    if limit and len(value) > limit:
        raise serializers.ValidationError(f'Use at most {limit} characters.')
    if field == 'barangay' and value not in VALID_BARANGAYS:
        raise serializers.ValidationError('Choose a barangay of Aringay.')
    if field == 'contact_number':
        return validate_contact_number(value, record)
    if field == 'email_address':
        value = serializers.EmailField().run_validation(value)
        return validate_record_email(value, record_type, record)      # it is also how the organization signs in
    return value


def _changes(data, record_type, record, user):
    """{ detail: (old, new) } of what really changes. Raises ValidationError with every wrong detail named, so nothing is half saved."""
    errors, changes = {}, {}
    for field, value in data.items():
        if field == 'current_password':
            continue
        if field not in EDITABLE[record_type]:
            errors[field] = ['Only the office can change this.']
            continue
        try:
            new = _checked(field, value, record_type, record)
        except serializers.ValidationError as error:
            errors[field] = error.detail
            continue
        old = getattr(record, field) or ''
        same = new.lower() == old.lower() if field == 'email_address' else new == old
        if not same:
            changes[field] = (old, new)
    if 'email_address' in changes:
        password = data.get('current_password')
        if not password:
            errors['current_password'] = ['Enter the current password: this email is how the organization signs in.']
        elif not isinstance(password, str) or not user.check_password(password):
            errors['current_password'] = ['The current password is not correct.']
    if errors:
        raise serializers.ValidationError(errors)
    if not changes:
        raise serializers.ValidationError({'detail': 'Nothing was changed.'})
    return changes


class MyProfileEditView(APIView):
    """GET: may this account edit its profile now, and if not, from which day. PATCH: save the changed details, all or nothing."""
    permission_classes = [IsAuthenticated]

    @staticmethod
    def _own(request):
        """(record type, record number) of the signed-in account, or the answer that refuses it."""
        user = request.user
        if user.role != User.Roles.CITIZEN:
            return None, None, Response({'detail': 'Only farmer, fisherfolk and organization accounts have this profile.'},
                                        status=status.HTTP_403_FORBIDDEN)
        model = RECORD_MODELS.get(user.linked_record_type)
        if model is None or not model.objects.filter(pk=user.linked_record_id).exists():
            return None, None, Response({'detail': 'This account is not linked to a record.'}, status=status.HTTP_404_NOT_FOUND)
        return user.linked_record_type, user.linked_record_id, None

    def get(self, request):
        record_type, record_id, refused = self._own(request)
        return refused or Response(edit_state(record_type, record_id))

    def patch(self, request):
        record_type, record_id, refused = self._own(request)
        if refused:
            return refused
        if not isinstance(request.data, dict):
            return Response({'detail': 'Nothing was changed.'}, status=status.HTTP_400_BAD_REQUEST)
        with transaction.atomic():
            # The record is locked first, so two saves at the same moment cannot both count as the one edit.
            record = RECORD_MODELS[record_type].objects.select_for_update().get(pk=record_id)
            state = edit_state(record_type, record_id)
            if not state['can_edit']:
                return Response({
                    'detail': f'A profile can be edited once every {EDIT_EVERY_DAYS} days. '
                              f'You can edit it again on {state["next_edit_date"]:%b} {state["next_edit_date"].day}, {state["next_edit_date"].year}.',
                    **state,
                }, status=status.HTTP_400_BAD_REQUEST)
            changes = _changes(request.data, record_type, record, request.user)
            for field, (_, new) in changes.items():
                setattr(record, field, new)
            record.save(update_fields=list(changes))
            for field, (old, new) in changes.items():
                ProfileChangeRequest.objects.create(
                    linked_record_type=record_type, linked_record_id=record_id, field_name=field, old_value=old, requested_value=new,
                    requested_by=request.user, status=ProfileChangeRequest.Status.APPROVED)
        notify_staff(
            actor=request.user, verb=PROFILE_EDITED, record_type=record_type, record_id=record_id,
            record_label=fit(_record_label(record), 'record_label'),
            detail=fit('; '.join(f'{FIELD_LABELS[field]}: {old or "none"} → {new or "none"}' for field, (old, new) in changes.items()), 'detail'),
        )
        return Response(edit_state(record_type, record_id))
