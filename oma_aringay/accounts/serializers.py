from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from rest_framework import serializers
from core.barangay_scope import limit_of, sector_of
from core.constants import BARANGAY_CHOICES
from core.validators import validate_contact_number

from . import focal_assignments, login_email


User = get_user_model()


BARANGAY_NAMES = [name for name, _label in BARANGAY_CHOICES]


class BarangaysField(serializers.ListField):
    """A Focal Person's barangays: real barangay names, once each, in the list's order."""
    child = serializers.CharField()

    def to_internal_value(self, data):
        names = super().to_internal_value(data)
        unknown = sorted(set(names) - set(BARANGAY_NAMES))
        if unknown:
            raise serializers.ValidationError(f'Not a barangay of Aringay: {", ".join(unknown)}.')
        return [name for name in BARANGAY_NAMES if name in names]


def _validate_contact(value, instance=None):
    return validate_contact_number(value, instance)


def _require_assignment(barangays, sector):
    """A Focal Person is saved with at least one barangay and a sector."""
    missing = {}
    if not barangays:
        missing['barangays'] = [focal_assignments.NEEDS_BARANGAY]
    if not sector:
        missing['monitoring_sector'] = [focal_assignments.NEEDS_SECTOR]
    if missing:
        raise serializers.ValidationError(missing)


class UserListSerializer(serializers.ModelSerializer):
    """One row of User Management: the fields that table shows and acts on. No linked-record details (those cost
    queries per row and the table never reads them); linked_record_type tells the table what kind of account it is."""
    linked_record_type = serializers.CharField(read_only=True)
    # A staff account whose e-mail link has not been clicked yet: it can still be edited, and it holds its barangays.
    is_waiting = serializers.SerializerMethodField()
    is_switched_off = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            'id', 'email', 'username', 'full_name', 'suffix', 'contact_number', 'role',
            'is_active', 'must_change_password', 'is_email_verified', 'date_joined', 'linked_record_type', 'barangays', 'monitoring_sector',
            'is_waiting', 'is_switched_off',
        ]

    def get_is_waiting(self, obj):
        return focal_assignments.is_waiting(obj)

    def get_is_switched_off(self, obj):
        return focal_assignments.is_deactivated(obj)


# What people read for the account types whose saved names still say organization.
ACCOUNT_TYPE_NAMES = {'FARMERS_ORG': 'Farmers Organization', 'FISHERFOLK_ORG': 'Fisherfolk Organization'}


class UserSerializer(serializers.ModelSerializer):
    # Batch 10: minimal, read-only proof-of-chain data for CITIZEN accounts —
    # None for ADMIN/EVALUATOR (no linked_record_type set). Consumed by the
    # frontend's post-login citizen page (Step 6); reuses /accounts/me/
    # rather than a new endpoint since AuthContext already calls it on load.
    linked_record = serializers.SerializerMethodField()
    # Profile mockup parity: the reference draws Username as its own
    # read-only row (distinct from Email) on the Staff/Admin profile. The
    # field already exists on AbstractUser; it just was never exposed here.
    # Switchable-identity feature, Phase 4: every OTHER (inactive)
    # UserLinkedRecord this account has, besides the one linked_record_type
    # above already reflects. Empty list for every single-domain citizen —
    # this is exactly what the frontend switcher gates its own visibility
    # on (render nothing when this list is empty), so it doubles as the one
    # real, server-computed answer to "does this account have more than one
    # linked record" — no separate client-side guess.
    other_linked_records = serializers.SerializerMethodField()
    # null: this account is not limited; a list: the only barangays it works with (the screens offer just these).
    barangay_limit = serializers.SerializerMethodField()
    # null: not limited by sector; 'FARMERS' or 'FISHERFOLK': the only sector it works with (the screens show just that); 'NONE': a Focal
    # Person with no sector assigned yet, who works with neither until the Admin assigns one.
    sector_limit = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            'id', 'email', 'username', 'full_name', 'suffix', 'contact_number', 'role',
            'is_active', 'must_change_password', 'is_email_verified', 'date_joined',
            'linked_record_type', 'linked_record', 'other_linked_records', 'barangays', 'monitoring_sector', 'barangay_limit', 'sector_limit',
        ]

    def get_barangay_limit(self, obj):
        return limit_of(obj)

    def get_sector_limit(self, obj):
        return sector_of(obj)

    def get_other_linked_records(self, obj):
        return [
            {'record_type': link.record_type, 'label': ACCOUNT_TYPE_NAMES.get(link.record_type) or User.LinkedRecordType(link.record_type).label}
            for link in obj.linked_records.exclude(is_active=True).order_by('id')
        ]

    def get_linked_record(self, obj):
        record = obj.get_linked_record()
        if record is None:
            return None
        if obj.linked_record_type in (User.LinkedRecordType.FARMER, User.LinkedRecordType.FISHERFOLK):
            # Read-only registry detail for the citizen's own "My Profile"
            # screen. Purely additive to the Batch 10 payload above — the
            # four original keys are unchanged, so every existing consumer
            # keeps working. Still strictly own-record data: get_linked_record()
            # resolves from request.user's own linked_record_id and /accounts/me/
            # only ever serialises request.user, so no widening is possible here.
            #
            # No fallback/placeholder values are substituted for blanks: the
            # profile screen's rule is to OMIT an unknown field entirely, and
            # that decision needs to see the real '' / 'Unspecified' the
            # registry actually holds rather than a prettified stand-in.
            # Organization-membership batch: a single shape for both record
            # types (always a list) so the shared citizen profile screen
            # doesn't need to branch on record type to read it. Batch
            # (Phase B): Farmer can now genuinely have several memberships
            # too, resolved the same way as Fisherfolk — from the real
            # FarmersOrganizationMember join rows (Farmer.farmers_organization
            # no longer exists).
            if obj.linked_record_type == User.LinkedRecordType.FARMER:
                organization_names = list(
                    record.farmer_organizations.filter(is_active=True)
                    .values_list('organization__name', flat=True)
                )
            else:
                organization_names = list(
                    record.fisherfolk_organizations.filter(is_active=True)
                    .values_list('organization__name', flat=True)
                )

            data = {
                'id': record.id,
                'label': record.full_name,
                'rsbsa_number': record.rsbsa_number,
                'barangay': record.barangay,
                'civil_status': record.civil_status,
                'contact_number': record.contact_number,
                'highest_education': record.highest_education,
                # Profile Reference batch: the "Reference Information" card
                # (birthdate, PWD/4Ps status) needs these three, previously
                # never exposed to the citizen's own /accounts/me/ payload.
                'birthdate': record.birthdate,
                'is_pwd': record.is_pwd,
                'is_4ps_beneficiary': record.is_4ps_beneficiary,
                'organization_names': organization_names,
            }
            if obj.linked_record_type == User.LinkedRecordType.FISHERFOLK:
                # Fisherfolk-only identifiers. Deliberately not mirrored onto
                # Farmer — Farmer has no such columns, and emitting null keys
                # for them would invite the frontend to render empty rows.
                data['fishr_number'] = record.fishr_number
                data['fisherfolk_type'] = record.fisherfolk_type
            # Batch (profile self-service): the raw name parts are needed
            # because a change request is filed per part, not against the
            # composed full_name. `label` above stays the composed display
            # value every existing consumer already reads.
            data['first_name'] = record.first_name
            data['middle_name'] = record.middle_name
            data['last_name'] = record.last_name
            # The avatar: a man's or a woman's of the account's kind (no picture is uploaded).
            data['gender'] = record.gender
            return data
        # FARMERS_ORG / FISHERFOLK_ORG
        return {
            'id': record.id,
            'label': record.name,
            'registration_number': record.registration_number,
            'barangay': record.barangay,
            # Batch (profile self-service): organizations edit these too.
            'name': record.name,
            'street_address': record.street_address,
            'contact_number': record.contact_number,
            'contact_person': record.contact_person,
            # Org parity batch: read-only registered details the
            # Impormasyon screen displays but this payload never carried —
            # dates/agency/email exist on both org models but had no
            # consumer until now.
            'date_established': record.date_established,
            'date_organized': record.date_organized,
            'date_registered': record.date_registered,
            'registration_agency': record.registration_agency,
            'email_address': record.email_address,
        }


class UserCreateSerializer(serializers.ModelSerializer):
    """
    No `password` field: the account is always created with a system-generated
    default password (see accounts.utils.generate_default_password) that is
    emailed to the user, never chosen by the admin creating the account.

    This is the ADMIN/EVALUATOR "Add User" path only — CITIZEN accounts are
    created in bulk by accounts.management.commands.create_citizen_accounts
    and never go through this serializer (Batch 10).
    """

    barangays = BarangaysField(required=False)
    monitoring_sector = serializers.ChoiceField(choices=User.Sectors.choices, required=False, allow_blank=True)

    class Meta:
        model = User
        fields = [
            'id',
            'email',
            'full_name',
            'suffix',
            'contact_number',
            'role',
            'is_active',
            'barangays',
            'monitoring_sector',
        ]
        read_only_fields = ['id']

    def validate_contact_number(self, value):
        return _validate_contact(value, self.instance)

    def validate(self, attrs):
        # Batch 10: User.email is nullable at the model level (CITIZEN
        # accounts have none) — but this endpoint only ever creates
        # ADMIN/EVALUATOR accounts, for which email stays a hard
        # requirement, unchanged from before email became nullable.
        role = attrs.get('role') or User.Roles.EVALUATOR
        if role != User.Roles.CITIZEN and not (attrs.get('email') or '').strip():
            raise serializers.ValidationError({'email': 'Email is required.'})
        if role != User.Roles.EVALUATOR:
            attrs['barangays'], attrs['monitoring_sector'] = [], ''   # only a Focal Person is assigned barangays
        else:
            _require_assignment(attrs.get('barangays'), attrs.get('monitoring_sector'))
        return attrs

    def create(self, validated_data):
        email = validated_data['email']
        user = User(**validated_data)
        user.username = email
        user.set_unusable_password()
        with transaction.atomic():
            if user.role == User.Roles.EVALUATOR:
                focal_assignments.check_free(user.barangays, user.monitoring_sector)
            user.save()
        return user


class UserUpdateSerializer(serializers.ModelSerializer):
    barangays = BarangaysField(required=False)
    monitoring_sector = serializers.ChoiceField(choices=User.Sectors.choices, required=False, allow_blank=True)

    class Meta:
        model = User
        fields = ['email', 'full_name', 'suffix', 'contact_number', 'role', 'is_active', 'barangays', 'monitoring_sector']
        extra_kwargs = {
            'email': {'required': False},
            'full_name': {'required': False},
            'suffix': {'required': False},
            'contact_number': {'required': False},
            'role': {'required': False},
            'is_active': {'required': False},
        }

    def validate_contact_number(self, value):
        return _validate_contact(value, self.instance)

    def validate_is_active(self, value):
        if self.instance and self.instance.role == User.Roles.CITIZEN and value != self.instance.is_active:
            raise serializers.ValidationError('Citizen accounts are not deactivated.')
        return value

    def validate_email(self, value):
        value = (value or '').strip().lower()
        if not value and self.instance and self.instance.role == User.Roles.CITIZEN:
            raise serializers.ValidationError(login_email.REQUIRED)
        qs = User.objects.filter(email__iexact=value)
        if self.instance:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError('This email address is already in use.')
        return value

    def update(self, instance, validated_data):
        citizen = instance.role == User.Roles.CITIZEN
        role = validated_data.get('role', instance.role)
        # Switching an account off asks for nothing, and cancels the activation link it may still have.
        deactivating = not citizen and validated_data.get('is_active') is False
        if focal_assignments.is_waiting(instance) and validated_data.get('is_active'):
            validated_data.pop('is_active')       # only the e-mail link (or Reactivate) switches a new account on
        if role != User.Roles.EVALUATOR:
            validated_data['barangays'], validated_data['monitoring_sector'] = [], ''   # only a Focal Person is assigned barangays
        if 'email' in validated_data and not citizen:
            instance.username = validated_data['email']
        if deactivating:
            if not instance.is_email_verified:
                instance.email_verification_token = focal_assignments.LINK_CANCELLED
            else:
                instance.email_verification_token = None
        with transaction.atomic():
            if role == User.Roles.EVALUATOR and not deactivating:
                barangays = validated_data.get('barangays', instance.barangays)
                sector = validated_data.get('monitoring_sector', instance.monitoring_sector)
                _require_assignment(barangays, sector)
                focal_assignments.check_free(barangays, sector, exclude_id=instance.pk)
            user = super().update(instance, validated_data)
        if citizen and 'email' in validated_data:
            login_email.apply_login_email(user, user.email)          # the record shows the same address
        return user


class MeUpdateSerializer(serializers.ModelSerializer):
    # Staff self-service profile popup batch: email and username are now
    # self-editable here (previously read-only on this endpoint — Admin/
    # Focal Person could only have staff-management change them via
    # UserUpdateSerializer). Deliberately independent fields, not mirrored
    # to each other: LoginView's _resolve_login_identifier() accepts EITHER
    # as a real, separate login identifier, unlike UserUpdateSerializer's
    # admin-editing-someone-else convenience default of keeping username in
    # sync with email.
    class Meta:
        model = User
        fields = ['full_name', 'contact_number', 'email', 'username']
        extra_kwargs = {
            'full_name': {'required': False},
            'contact_number': {'required': False},
            'email': {'required': False},
            'username': {'required': False},
        }

    def validate_contact_number(self, value):
        return _validate_contact(value, self.instance)

    def validate_email(self, value):
        value = value.strip().lower()
        qs = User.objects.filter(email__iexact=value)
        if self.instance:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError('This email address is already in use.')
        return value

    def validate_username(self, value):
        value = value.strip()
        if not value:
            raise serializers.ValidationError('Username cannot be blank.')
        qs = User.objects.filter(username__iexact=value)
        if self.instance:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError('This username is already in use.')
        return value

    # NOTE: deliberately NO update() override mirroring username to email.
    # A pre-existing override here did exactly that (inherited from when
    # only email was self-editable and username wasn't exposed at all), and
    # it silently changed username as a side effect of an email-only edit —
    # caught live while verifying this batch: submitting just a new email
    # rewrote username to match it even though username was never touched
    # in the request. That directly contradicts these two being independent
    # fields (see the class comment above), so it's removed rather than
    # kept "for compatibility" — the old behavior was never correct once
    # username became independently visible/editable.


class ChangePasswordSerializer(serializers.Serializer):
    current_password = serializers.CharField(write_only=True)
    new_password = serializers.CharField(write_only=True)
    confirm_new_password = serializers.CharField(write_only=True)

    def validate(self, attrs):
        new_password = attrs.get('new_password', '')
        confirm = attrs.get('confirm_new_password', '')

        if new_password != confirm:
            raise serializers.ValidationError(
                'New password and confirmation do not match.'
            )
        try:
            validate_password(new_password, user=self.context.get('user'))
        except DjangoValidationError as exc:
            raise serializers.ValidationError({'new_password': list(exc.messages)})
        return attrs


class VerifyEmailSerializer(serializers.Serializer):
    token = serializers.CharField()


class ResendVerificationSerializer(serializers.Serializer):
    email = serializers.EmailField()
