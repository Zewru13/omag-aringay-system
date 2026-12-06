from datetime import time

from django.utils import timezone
from rest_framework import serializers

from core.uniqueness import UniqueNameMixin, clashing_name
from .models import AssistanceCustomType
from .quantity import quantity_problem
from .types import DOMAINS, built_in_clash, domain_of, valid_type_names
from production.naming import normalize_name
from .models import (
    AssistanceAgency,
    AssistanceOption,
    AssistancePlace,
    BeneficiaryConfirmationRequest,
    BeneficiaryRecord,
    FisherfolkBeneficiaryConfirmationRequest,
    FisherfolkBeneficiaryRecord,
)


class AssistanceAgencySerializer(UniqueNameMixin, serializers.ModelSerializer):
    class Meta:
        model = AssistanceAgency
        fields = ['id', 'name']
        read_only_fields = ['id']


class AssistancePlaceSerializer(UniqueNameMixin, serializers.ModelSerializer):
    class Meta:
        model = AssistancePlace
        fields = ['id', 'name']
        read_only_fields = ['id']


class AssistanceOptionSerializer(UniqueNameMixin, serializers.ModelSerializer):
    unique_name_scope = ('domain', 'kind')   # a name is only compared inside its own list
    class Meta:
        model = AssistanceOption
        fields = ['id', 'domain', 'kind', 'name']
        read_only_fields = ['id']

    def validate(self, data):
        domain = data.get('domain', getattr(self.instance, 'domain', ''))
        kind = data.get('kind', getattr(self.instance, 'kind', ''))
        if self.instance is not None and (domain != self.instance.domain or kind != self.instance.kind):
            raise serializers.ValidationError('A name cannot be moved to another list.')
        if kind not in AssistanceOption.DOMAIN_KINDS.get(domain, ()):
            raise serializers.ValidationError('There is no such list.')
        return super().validate(data)   # the name: tidied and not already in this list (core.uniqueness)


def _photo_list(obj, request):
    """[{id, url}] of a parent's photo rows (absolute URLs when a request is in context)."""
    return [
        {'id': p.id, 'url': request.build_absolute_uri(p.image.url) if request else p.image.url}
        for p in obj.photos.all()
    ]


class NotInThePastMixin:
    """Assistance is recorded for today or a future date. A new record needs such a date; an existing one keeps the date it has
    (so a typo in its notes can still be fixed) and can only be moved to today or later."""
    def validate_date_given(self, value):
        if self.context.get('allow_past_dates'):
            return value
        unchanged = self.instance is not None and getattr(self.instance, 'date_given', None) == value
        if not unchanged and value < timezone.localdate():
            raise serializers.ValidationError('Assistance can only be recorded for today or a future date.')
        return value


class ScheduleRuleMixin:
    """Every new distribution says where and at what time it is claimed (the day is date_given). A record that has them cannot
    lose them. An import (context `allow_past_dates`) loads past assistance, so it may leave them out."""
    SCHEDULE_FIELDS = (('distribution_place', 'Enter the place where it is claimed.'),
                       ('distribution_time', 'Enter the time it is claimed.'))

    def validate(self, data):
        data = super().validate(data)
        if self.context.get('allow_past_dates'):
            return data
        if data.get('distribution_place') is not None:
            data['distribution_place'] = data['distribution_place'].strip()
        errors = {}
        for field, message in self.SCHEDULE_FIELDS:
            if self.instance is None:
                missing = not data.get(field) and data.get(field) != time(0, 0)
            else:
                missing = field in data and data[field] in (None, '') and getattr(self.instance, field) not in (None, '')
            if missing:
                errors[field] = [message]
        if errors:
            raise serializers.ValidationError(errors)
        return data


class QuantityRuleMixin:
    """The quantity must be a real amount when it is filled in (see interventions.quantity)."""
    def validate_quantity(self, value):
        problem = quantity_problem(value)
        if problem:
            raise serializers.ValidationError(problem)
        return value


def _custom_type_name(value, domain, exclude_pk=None):
    """A tidy, valid name for a custom assistance type of `domain`: not blank, not longer than a record can hold, not a built-in type, not one
    this domain already has."""
    name = ' '.join(str(value or '').split())
    if not name:
        raise serializers.ValidationError('Enter the name of the assistance.')
    if len(name) > 30:
        raise serializers.ValidationError('The name can be at most 30 characters.')
    if built_in_clash(name):
        raise serializers.ValidationError(f'"{name}" is already an assistance type.')
    others = AssistanceCustomType.objects.filter(domain=domain)
    if exclude_pk is not None:
        others = others.exclude(pk=exclude_pk)
    existing = clashing_name(others, 'name', name)
    if existing:
        raise serializers.ValidationError(f'"{existing}" is already in the {domain} assistance list.')
    return name


class AssistanceCustomTypeSerializer(serializers.ModelSerializer):
    """One added assistance type of one domain; only its name can change."""
    class Meta:
        model = AssistanceCustomType
        fields = ['id', 'domain', 'name']
        read_only_fields = ['id', 'domain']

    def validate_name(self, value):
        return _custom_type_name(value, self.instance.domain, exclude_pk=self.instance.pk)


class AssistanceCustomTypeCreateSerializer(serializers.Serializer):
    """Add Assistance: one name for crop assistance, fisheries assistance or both, with the units its quantity box offers (optional)."""
    name = serializers.CharField(allow_blank=True)
    domains = serializers.ListField(child=serializers.ChoiceField(choices=list(DOMAINS)), allow_empty=False)
    units = serializers.ListField(child=serializers.CharField(), required=False)

    def validate_units(self, value):
        from .type_units import UNITS
        if any(u not in UNITS for u in value):
            raise serializers.ValidationError(f'Units are: {", ".join(UNITS)}.')
        return value

    def validate(self, data):
        data['domains'] = list(dict.fromkeys(data['domains']))
        name = ' '.join(str(data.get('name') or '').split())
        for domain in data['domains']:
            data['name'] = _custom_type_name(name, domain)
        return data


def is_new_type_request(data):
    """True when a distribution form says its assistance type was typed under "Other" (`new_assistance_type`)."""
    return str((data or {}).get('new_assistance_type', '')).strip().lower() in ('true', '1')


def canonical_type(value, domain, allow_new=False):
    """The assistance type `value` stands for: a built-in or added type (a different spelling of capitals, spaces or punctuation gives the
    name that is already in the list), or, when `allow_new` (typed under Other), a tidy new name. Anything else is refused."""
    names = valid_type_names(domain)
    if value in names:
        return value
    name = ' '.join(str(value or '').split())
    if allow_new and name:
        for known in names:
            if normalize_name(known) == normalize_name(name):
                return known
        return _custom_type_name(name, domain)
    raise serializers.ValidationError(f'"{value}" is not an assistance type. Add it in Assistance Settings first.')


class AssistanceTypeRuleMixin:
    """The assistance type is one of the domain's built-in types or a type added in Assistance Settings (or, from a distribution form, one typed
    under Other: it is accepted here and added to the list when the distribution is saved). A record keeps the type it already has, so an old
    record of a type that was later deleted can still be edited."""
    type_domain = 'crop'

    def validate_assistance_type(self, value):
        unchanged = self.instance is not None and getattr(self.instance, 'assistance_type', '') == value
        if value and not unchanged:
            return canonical_type(value, self.type_domain, allow_new=is_new_type_request(self.initial_data))
        return value


class TrainingTypeRuleMixin:
    """Training names its type of training (a new record must; an older one can be edited without), and no other type keeps one. An import
    (context `training_type_optional`) may leave it out."""
    def validate(self, data):
        data = super().validate(data)
        kind = data.get('assistance_type', getattr(self.instance, 'assistance_type', ''))
        if kind != 'Training':
            if 'training_type' in data or self.instance is None:
                data['training_type'] = ''
        elif self.instance is None and not str(data.get('training_type') or '').strip() and not self.context.get('training_type_optional'):
            raise serializers.ValidationError({'training_type': 'Choose the type of training.'})
        return data


class BeneficiaryRecordCreateSerializer(ScheduleRuleMixin, NotInThePastMixin, QuantityRuleMixin, TrainingTypeRuleMixin,
                                        AssistanceTypeRuleMixin, serializers.ModelSerializer):
    distribution_time = serializers.TimeField(required=False, allow_null=True, format='%H:%M')
    type_domain = 'crop'
    assistance_type = serializers.CharField(max_length=30, required=False, allow_blank=True)
    confirmation_photos = serializers.SerializerMethodField()
    farmer_full_name = serializers.CharField(source='farmer.full_name', read_only=True)
    farmer_rsbsa_number = serializers.CharField(source='farmer.rsbsa_number', read_only=True)
    farmer_barangay = serializers.CharField(source='farmer.barangay', read_only=True)
    recorded_by_name = serializers.SerializerMethodField()
    # Batch 7: computed by BeneficiaryRecord.save() — read-only, never accepted on write.
    attributed_organization_name = serializers.CharField(source='attributed_organization.name', read_only=True, default=None)

    class Meta:
        model = BeneficiaryRecord
        fields = [
            'id',
            'farmer',
            'farmer_full_name',
            'farmer_rsbsa_number',
            'farmer_barangay',
            'date_given',
            'distribution_place',
            'distribution_time',
            'remarks',
            'recorded_by',
            'recorded_by_name',
            'assistance_type',
            'source_agencies',
            'quantity',
            'season',
            'year',
            'training_duration_days',
            'equipment_type',
            'training_type',
            'seed_type',
            'fertilizer_type',
            'attributed_organization_name',
            # Scheduled distribution + confirmation lifecycle — read-only
            # here. status is server-computed on create (see
            # BeneficiaryRecord.save()); all four are otherwise only ever
            # written by the dedicated lifecycle-action endpoints
            # (interventions.lifecycle_views), never by a generic PATCH.
            'status',
            'confirmed_at',
            'non_receipt_reason',
            'follow_up_notes',
            'confirmation_photo',
            'confirmation_photos',
            'confirmation_note',
        ]
        read_only_fields = [
            'id',
            'farmer_full_name',
            'farmer_rsbsa_number',
            'farmer_barangay',
            'recorded_by',
            'recorded_by_name',
            'attributed_organization_name',
            'status',
            'confirmed_at',
            'non_receipt_reason',
            'follow_up_notes',
            'confirmation_photo',
            'confirmation_note',
        ]

    def get_recorded_by_name(self, obj):
        return obj.recorded_by.full_name if obj.recorded_by else None

    def get_confirmation_photos(self, obj):
        return _photo_list(obj, self.context.get('request'))

    # date_given no longer rejects future dates here — a future date is now
    # the deliberate trigger for the PENDING scheduling path
    # (BeneficiaryRecord.save()). validate_not_future_date (core.validators)
    # is untouched and still used by ~20 unrelated date fields elsewhere;
    # this removal is scoped to exactly this field on this serializer.


class BeneficiaryRecordUpdateSerializer(BeneficiaryRecordCreateSerializer):
    """
    Batch 12: used only by BeneficiaryRecordDetailView (GET/PATCH). Adds
    `farmer` to read_only_fields on top of the create serializer's own —
    otherwise an ORGANIZATION citizen editing their own record (which
    passes IsOrgMemberRecordCitizen's object-level check against the
    record's CURRENT farmer) could PATCH `farmer` to someone else's id in
    the same request and have it silently take, exactly the
    monitoring_record/farm_parcel hole Batch 11 found and closed in
    HarvestRecordSerializer.
    """
    class Meta(BeneficiaryRecordCreateSerializer.Meta):
        read_only_fields = BeneficiaryRecordCreateSerializer.Meta.read_only_fields + ['farmer']


class FisherfolkBeneficiaryRecordCreateSerializer(ScheduleRuleMixin, NotInThePastMixin, QuantityRuleMixin, TrainingTypeRuleMixin,
                                                  AssistanceTypeRuleMixin, serializers.ModelSerializer):
    distribution_time = serializers.TimeField(required=False, allow_null=True, format='%H:%M')
    type_domain = 'fisheries'
    assistance_type = serializers.CharField(max_length=30, required=False, allow_blank=True)
    fisherfolk_full_name = serializers.CharField(source='fisherfolk.full_name', read_only=True)
    fisherfolk_barangay = serializers.CharField(source='fisherfolk.barangay', read_only=True)
    fisherfolk_type = serializers.CharField(source='fisherfolk.fisherfolk_type', read_only=True)
    recorded_by_name = serializers.SerializerMethodField()
    # Batch 7: computed by FisherfolkBeneficiaryRecord.save() — read-only, never accepted on write.
    attributed_fisherfolk_organization_name = serializers.CharField(
        source='attributed_fisherfolk_organization.name', read_only=True, default=None,
    )

    class Meta:
        model = FisherfolkBeneficiaryRecord
        fields = [
            'id',
            'fisherfolk',
            'fisherfolk_full_name',
            'fisherfolk_barangay',
            'fisherfolk_type',
            'date_given',
            'distribution_place',
            'distribution_time',
            'remarks',
            'recorded_by',
            'recorded_by_name',
            'assistance_type',
            'source_agencies',
            'quantity',
            'description',
            'season',
            'year',
            'training_duration_days',
            'equipment_type',
            'training_type',
            'item_type',
            'attributed_fisherfolk_organization_name',
            'status',
            'confirmed_at',
            'non_receipt_reason',
            'follow_up_notes',
        ]
        read_only_fields = [
            'id',
            'fisherfolk_full_name',
            'fisherfolk_barangay',
            'fisherfolk_type',
            'recorded_by',
            'recorded_by_name',
            'attributed_fisherfolk_organization_name',
            'status',
            'confirmed_at',
            'non_receipt_reason',
            'follow_up_notes',
        ]

    def get_recorded_by_name(self, obj):
        return obj.recorded_by.full_name if obj.recorded_by else None

    # See BeneficiaryRecordCreateSerializer's comment above — same removal,
    # same reasoning, fisherfolk side.


class FisherfolkBeneficiaryRecordUpdateSerializer(FisherfolkBeneficiaryRecordCreateSerializer):
    """Batch 12: fisherfolk equivalent of BeneficiaryRecordUpdateSerializer — see its docstring."""
    class Meta(FisherfolkBeneficiaryRecordCreateSerializer.Meta):
        read_only_fields = FisherfolkBeneficiaryRecordCreateSerializer.Meta.read_only_fields + ['fisherfolk']


class OrganizationDistributionRequestSerializer(NotInThePastMixin, QuantityRuleMixin, TrainingTypeRuleMixin, serializers.Serializer):
    """
    Per-organization bulk assistance distribution (associations app's
    Farmers/FisherfolkOrganizationDistributeAssistanceView). Validates only
    the assistance details applied identically to every current member of
    the target organization — member resolution and the per-member
    30-day-cross-org-flag logic are the view's job, not this serializer's.

    `description` is the generic free-text field named in the batch brief;
    the view maps it to `remarks` for BeneficiaryRecord (no description
    field exists on that model) and `description` for
    FisherfolkBeneficiaryRecord (which has both remarks and description).
    """
    assistance_type = serializers.CharField()
    # Was a single CharField — see BeneficiaryRecord.source_agencies' own
    # model-level comment for why this is a plain list, not a new join
    # table. Empty list, not '', is the "nothing entered" default here.
    source_agencies = serializers.ListField(
        child=serializers.CharField(allow_blank=True), required=False, default=list,
    )
    date_given = serializers.DateField()
    distribution_place = serializers.CharField(max_length=200)   # where and when it is claimed: both required
    distribution_time = serializers.TimeField()
    quantity = serializers.CharField(required=False, allow_blank=True, default='')
    description = serializers.CharField(required=False, allow_blank=True, default='')
    season = serializers.CharField(required=False, allow_blank=True, default='')
    # Type-conditional fields (frontend shows/requires only the one
    # matching the selected assistance_type) — all optional here; the view
    # only ever writes seed_type/fertilizer_type for BeneficiaryRecord
    # (see _run_organization_distribution), since neither exists on
    # FisherfolkBeneficiaryRecord.
    training_duration_days = serializers.IntegerField(
        required=False, allow_null=True, default=None, min_value=1, max_value=3,
    )
    equipment_type = serializers.CharField(required=False, allow_blank=True, default='')
    training_type = serializers.CharField(required=False, allow_blank=True, default='', max_length=150)
    item_type = serializers.CharField(required=False, allow_blank=True, default='')
    seed_type = serializers.CharField(required=False, allow_blank=True, default='')
    fertilizer_type = serializers.CharField(required=False, allow_blank=True, default='')
    # Which members receive it. Absent = every active member; the view checks the ids against the roster.
    member_ids = serializers.ListField(child=serializers.IntegerField(), required=False, allow_empty=True)

    # True when the type was typed under Other in the form: a new name is then accepted (and added to Assistance Settings when it is saved).
    new_assistance_type = serializers.BooleanField(required=False, default=False)

    def validate_assistance_type(self, value):
        domain = domain_of(self.context['model'])
        valid_choices = valid_type_names(domain)
        if value not in valid_choices:
            if not is_new_type_request(self.initial_data):
                raise serializers.ValidationError(
                    f'Invalid assistance type. Must be one of: {", ".join(valid_choices)}.'
                )
            return canonical_type(value, domain, allow_new=True)
        return value

    # date_given no longer rejects future dates — see
    # BeneficiaryRecordCreateSerializer's comment. A bulk distribution that
    # is still to come schedules every member's record as PENDING, same as the
    # individual-report path; _run_organization_distribution's raw
    # record_model.objects.create() calls go through the model's save(),
    # so this needs no separate handling here.


# ─── Earlier confirmations (history only: nobody confirms receipt any more) ──

class BeneficiaryConfirmationRequestSerializer(serializers.ModelSerializer):
    farmer_full_name = serializers.CharField(source='beneficiary_record.farmer.full_name', read_only=True)
    member_rsbsa = serializers.CharField(source='beneficiary_record.farmer.rsbsa_number', read_only=True)
    assistance_type = serializers.CharField(source='beneficiary_record.assistance_type', read_only=True)
    quantity = serializers.CharField(source='beneficiary_record.quantity', read_only=True)
    source_agencies = serializers.ListField(source='beneficiary_record.source_agencies', read_only=True)
    date_given = serializers.DateField(source='beneficiary_record.date_given', read_only=True)
    submitted_by_organization_name = serializers.CharField(source='submitted_by_organization.name', read_only=True)
    submitted_by_name = serializers.CharField(source='submitted_by.full_name', read_only=True, default=None)
    reviewed_by_name = serializers.CharField(source='reviewed_by.full_name', read_only=True, default=None)
    photo_url = serializers.SerializerMethodField()
    photo_urls = serializers.SerializerMethodField()

    class Meta:
        model = BeneficiaryConfirmationRequest
        fields = [
            'id', 'beneficiary_record', 'farmer_full_name', 'member_rsbsa', 'assistance_type', 'quantity',
            'source_agencies', 'date_given',
            'submitted_by_organization', 'submitted_by_organization_name',
            'submitted_by', 'submitted_by_name', 'photo_url', 'photo_urls',
            'status', 'submitted_at', 'reviewed_by', 'reviewed_by_name',
            'reviewed_at', 'rejection_reason',
        ]
        read_only_fields = fields

    def get_photo_url(self, obj):
        return obj.photo.url if obj.photo else None

    def get_photo_urls(self, obj):
        request = self.context.get('request')
        return [request.build_absolute_uri(p.image.url) if request else p.image.url for p in obj.photos.all()]


class FisherfolkBeneficiaryConfirmationRequestSerializer(serializers.ModelSerializer):
    fisherfolk_full_name = serializers.CharField(source='beneficiary_record.fisherfolk.full_name', read_only=True)
    member_rsbsa = serializers.CharField(source='beneficiary_record.fisherfolk.rsbsa_number', read_only=True)
    assistance_type = serializers.CharField(source='beneficiary_record.assistance_type', read_only=True)
    quantity = serializers.CharField(source='beneficiary_record.quantity', read_only=True)
    source_agencies = serializers.ListField(source='beneficiary_record.source_agencies', read_only=True)
    date_given = serializers.DateField(source='beneficiary_record.date_given', read_only=True)
    submitted_by_organization_name = serializers.CharField(source='submitted_by_organization.name', read_only=True)
    submitted_by_name = serializers.CharField(source='submitted_by.full_name', read_only=True, default=None)
    reviewed_by_name = serializers.CharField(source='reviewed_by.full_name', read_only=True, default=None)
    photo_url = serializers.SerializerMethodField()
    photo_urls = serializers.SerializerMethodField()

    class Meta:
        model = FisherfolkBeneficiaryConfirmationRequest
        fields = [
            'id', 'beneficiary_record', 'fisherfolk_full_name', 'member_rsbsa', 'assistance_type', 'quantity',
            'source_agencies', 'date_given',
            'submitted_by_organization', 'submitted_by_organization_name',
            'submitted_by', 'submitted_by_name', 'photo_url', 'photo_urls',
            'status', 'submitted_at', 'reviewed_by', 'reviewed_by_name',
            'reviewed_at', 'rejection_reason',
        ]
        read_only_fields = fields

    def get_photo_url(self, obj):
        return obj.photo.url if obj.photo else None

    def get_photo_urls(self, obj):
        request = self.context.get('request')
        return [request.build_absolute_uri(p.image.url) if request else p.image.url for p in obj.photos.all()]
