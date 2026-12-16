from decimal import ROUND_HALF_UP, Decimal

from django.db import transaction
from rest_framework import serializers
from core.pcic import PcicPhotoListMixin, photo_list
from core.remembered_choices import RemembersTypedNames

from core.seasons import season_for_date
from core.validators import validate_not_future_date
from core.constants import BARANGAY_CHOICES
from fisheries.models import WATER_SOURCE_CHOICES, SpeciesOption, StockingRecord

from .models import (
    AquacultureFeedingLog, AquacultureFeedingLogUnit, AquacultureHealthLog, AquacultureProductionCycle,
    AquacultureProductionUnit, FarmVisit, FisheryInputLog, health_requires_force_harvest,
)


class FarmVisitSerializer(serializers.ModelSerializer):
    farmer_name = serializers.CharField(source='farmer.full_name', read_only=True)
    farmer_barangay = serializers.CharField(source='farmer.barangay', read_only=True)

    class Meta:
        model = FarmVisit
        fields = [
            'id', 'farmer', 'farmer_name', 'farmer_barangay',
            'visit_date', 'next_visit_date', 'purpose', 'notes',
            'conducted_by', 'date_recorded',
        ]
        read_only_fields = ['id', 'farmer_name', 'farmer_barangay', 'conducted_by', 'date_recorded']

    def validate_visit_date(self, value):
        validate_not_future_date(value, 'Visit date')
        return value
    # next_visit_date deliberately NOT capped — it's a planned future visit — but it cannot come before the visit.

    def validate(self, attrs):
        visit = attrs.get('visit_date', getattr(self.instance, 'visit_date', None))
        following = attrs.get('next_visit_date', getattr(self.instance, 'next_visit_date', None))
        if visit and following and following < visit:
            raise serializers.ValidationError({'next_visit_date': 'The next visit cannot be before the visit date.'})
        return attrs


# ─── Aquaculture Production Cycle (RESTORED from commit 4da000a0) ────────────

class FisheryInputLogSerializer(serializers.ModelSerializer):
    logged_by_name = serializers.SerializerMethodField()

    class Meta:
        model = FisheryInputLog
        fields = [
            'id', 'production_cycle', 'input_type', 'item_name', 'quantity', 'unit',
            'date_acquired', 'source', 'notes',
            'logged_by', 'logged_by_name', 'date_logged',
        ]
        read_only_fields = ['id', 'production_cycle', 'logged_by', 'logged_by_name', 'date_logged']

    def get_logged_by_name(self, obj):
        return obj.logged_by.full_name if obj.logged_by else None


class AquacultureFeedingLogUnitSerializer(serializers.ModelSerializer):
    unit_label = serializers.SerializerMethodField()

    class Meta:
        model = AquacultureFeedingLogUnit
        fields = ['production_unit', 'unit_label', 'quantity_kg']
        read_only_fields = ['unit_label']

    def get_unit_label(self, obj):
        return f'{obj.production_unit.get_unit_type_display()} {obj.production_unit.unit_number}'


class AquacultureFeedingLogSerializer(RemembersTypedNames, serializers.ModelSerializer):
    # Optional per-pond/cage breakdown. When sent, quantity_kg (the total) is always recomputed here
    # as the sum - a client-supplied total is ignored. Without it the plain single quantity_kg is used.
    unit_quantities = AquacultureFeedingLogUnitSerializer(many=True, required=False)

    def typed_names(self, record):
        # The feed is plain text, so a name typed under Custom Feed is any feed the Feeding Log does not offer by itself.
        return {'feed_name': record.feed_type}

    class Meta:
        model = AquacultureFeedingLog
        fields = ['id', 'production_cycle', 'feeding_date', 'feed_type', 'quantity_kg', 'notes', 'unit_quantities', 'sampled_weight_g']
        read_only_fields = ['id', 'production_cycle']
        extra_kwargs = {'quantity_kg': {'required': False}, 'sampled_weight_g': {'required': False, 'allow_null': True}}

    def validate_sampled_weight_g(self, value):
        # Optional: the average weight of the fish weighed that day (g).
        if value is not None and not (Decimal('0.01') <= value <= Decimal('20000')):
            raise serializers.ValidationError('The sampled weight must be between 0.01 and 20,000 g.')
        return value

    def validate(self, data):
        rows = data.get('unit_quantities')
        if self.instance is not None and rows is not None:
            raise serializers.ValidationError({'unit_quantities': 'The pond/cage breakdown cannot be edited after logging.'})
        if rows:
            view = self.context.get('view')
            # The cycle: handed in by the caller (a feeding made on several cycles at once) or named in the URL.
            cycle_id = self.context.get('cycle_id') or (view.kwargs.get('cycle_id') if view is not None else None)
            valid_ids = set(AquacultureProductionUnit.objects.filter(production_cycle_id=cycle_id).values_list('id', flat=True))
            seen = set()
            for row in rows:
                unit = row['production_unit']
                if unit.id not in valid_ids:
                    raise serializers.ValidationError({'unit_quantities': 'Each pond/cage must belong to this production cycle.'})
                if unit.id in seen:
                    raise serializers.ValidationError({'unit_quantities': 'Each pond/cage can only be listed once.'})
                seen.add(unit.id)
                if row['quantity_kg'] < 0:
                    raise serializers.ValidationError({'unit_quantities': 'Feed quantity cannot be negative.'})
            total = sum((row['quantity_kg'] for row in rows), Decimal('0'))
            if total <= 0:
                raise serializers.ValidationError({'unit_quantities': 'Enter a feed quantity for at least one pond/cage.'})
            if total > Decimal('999999.99'):
                raise serializers.ValidationError({'unit_quantities': 'Total feed quantity is too large.'})
            data['quantity_kg'] = total
        elif self.instance is None and data.get('quantity_kg') is None:
            raise serializers.ValidationError({'quantity_kg': 'This field is required.'})
        self._enforce_feed_limit(data)
        return data

    def _enforce_feed_limit(self, data):
        """A feeding may not take a pond or cage past the guide's upper rate for the day (see monitoring.guidance.feed_limit_problems). Nothing is refused when
        the limit cannot be worked out, and a saved log is only re-checked when its amount, its date or its weighing changes."""
        from . import guidance
        instance = self.instance
        if instance is not None and not {'quantity_kg', 'feeding_date', 'sampled_weight_g'} & set(data):
            return
        view = self.context.get('view')
        cycle_id = self.context.get('cycle_id') or (view.kwargs.get('cycle_id') if view is not None else None) or (instance.production_cycle_id if instance else None)
        day = data.get('feeding_date') or (instance.feeding_date if instance else None)
        cycle = AquacultureProductionCycle.objects.filter(pk=cycle_id).first() if cycle_id else None
        if cycle is None or day is None:
            return
        rows = data.get('unit_quantities')
        if rows:
            by_unit = {row['production_unit'].id: row['quantity_kg'] for row in rows}
        elif instance is not None:
            by_unit = {u.production_unit_id: u.quantity_kg for u in instance.unit_quantities.all()}
        else:
            by_unit = {}
        sampled = data['sampled_weight_g'] if 'sampled_weight_g' in data else (instance.sampled_weight_g if instance else None)
        problems = guidance.feed_limit_problems(cycle, day, by_unit, data.get('quantity_kg', instance.quantity_kg if instance else None), sampled,
                                                exclude_log_id=instance.pk if instance else None,
                                                feed_type=(data.get('feed_type') if 'feed_type' in data else (instance.feed_type if instance else '')) or '')
        if problems:
            raise serializers.ValidationError({'unit_quantities' if by_unit else 'quantity_kg': problems[0]})

    @transaction.atomic
    def create(self, validated_data):
        rows = validated_data.pop('unit_quantities', None) or []
        log = super().create(validated_data)
        AquacultureFeedingLogUnit.objects.bulk_create([
            AquacultureFeedingLogUnit(feeding_log=log, production_unit=row['production_unit'], quantity_kg=row['quantity_kg'])
            for row in rows
        ])
        return log

    def update(self, instance, validated_data):
        validated_data.pop('unit_quantities', None)
        return super().update(instance, validated_data)


class AquacultureHealthLogSerializer(RemembersTypedNames, serializers.ModelSerializer):
    unit_label = serializers.SerializerMethodField()

    def typed_names(self, record):
        return {'health_observation': record.observation}

    class Meta:
        model = AquacultureHealthLog
        fields = [
            'id', 'production_cycle', 'production_unit', 'unit_label', 'log_date', 'observation',
            'mortality_count', 'treatment_applied', 'vet_consulted', 'notes', 'force_harvest',
        ]
        # force_harvest is decided here, never by the client: a submitted false (or true) is ignored.
        # It belongs to this log's own pond/cage (production_unit), not to the whole cycle.
        read_only_fields = ['id', 'production_cycle', 'unit_label', 'force_harvest']

    def get_unit_label(self, obj):
        unit = obj.production_unit
        return f'{unit.get_unit_type_display()} {unit.unit_number}' if unit else None

    def validate(self, data):
        # The affected pond/cage must be one of THIS cycle's own production units, and is required
        # whenever the cycle has any (cycles without units keep the plain behaviour - nothing is invented).
        view = self.context.get('view')
        cycle_id = self.context.get('cycle_id') or (view.kwargs.get('cycle_id') if view is not None else getattr(self.instance, 'production_cycle_id', None))
        unit = data.get('production_unit')
        if unit is not None and unit.production_cycle_id != cycle_id:
            raise serializers.ValidationError({'production_unit': 'Selected pond/cage does not belong to this production cycle.'})
        if self.instance is None and unit is None and AquacultureProductionUnit.objects.filter(production_cycle_id=cycle_id).exists():
            raise serializers.ValidationError({'production_unit': 'Please select the affected pond/cage.'})
        # A pond/cage that already has a Health Log in this cycle cannot be reported again (scoped to this
        # cycle only; deleting that log frees the unit). Old logs without a unit never block anything.
        if self.instance is None and unit is not None and AquacultureHealthLog.objects.filter(production_cycle_id=cycle_id, production_unit=unit).exists():
            label = f'{unit.get_unit_type_display()} {unit.unit_number}'
            raise serializers.ValidationError({'production_unit': f'{label} already has a Health Log for this cycle.'})
        # Mortality Count is required data for a Fish Mortality record (the number of fish that died).
        observation = data.get('observation', getattr(self.instance, 'observation', ''))
        if (observation or '').strip().lower() == 'fish mortality':
            count = data.get('mortality_count', getattr(self.instance, 'mortality_count', 0))
            if not count or count < 1:
                raise serializers.ValidationError({'mortality_count': 'Mortality count is required for Fish Mortality.'})
        return data

    def create(self, validated_data):
        validated_data['force_harvest'] = health_requires_force_harvest(
            validated_data.get('observation'), validated_data.get('mortality_count'),
        )
        return super().create(validated_data)

    def update(self, instance, validated_data):
        merged_observation = validated_data.get('observation', instance.observation)
        merged_mortality = validated_data.get('mortality_count', instance.mortality_count)
        validated_data['force_harvest'] = health_requires_force_harvest(merged_observation, merged_mortality)
        return super().update(instance, validated_data)


def _photo_link(record, request):
    """The link to the PCIC form photo of an insured record (a signed, short-lived link on the private bucket; a /media path in local
    development), or None."""
    if not record or not record.has_pcic_insurance or not record.pcic_form_photo:
        return None
    url = record.pcic_form_photo.url
    return request.build_absolute_uri(url) if request and url.startswith('/') else url


class AquacultureProductionUnitSerializer(serializers.ModelSerializer):
    MAX_AREA = Decimal('99999999.99')
    # PCIC insurance is per pond/cage: the box is written here when the cycle starts; the photo of the form is uploaded afterwards to
    # /monitoring/aquaculture-units/<id>/pcic-form/ and comes back here as `pcic_form_photo`.
    has_pcic_insurance = serializers.BooleanField(required=False, default=False)
    pcic_form_photo = serializers.SerializerMethodField()
    pcic_form_photos = serializers.SerializerMethodField()

    class Meta:
        model = AquacultureProductionUnit
        fields = ['id', 'unit_type', 'unit_number', 'length_m', 'width_m', 'depth_m', 'size_sqm',
                  'fingerling_count', 'has_pcic_insurance', 'pcic_form_photo', 'pcic_form_photos']
        # unit_type/unit_number come from the cycle's culture system and list order; size_sqm is
        # always derived from length x width.
        read_only_fields = ['id', 'unit_type', 'unit_number', 'size_sqm']

    def get_pcic_form_photo(self, obj):
        return _photo_link(obj, self.context.get('request'))

    def get_pcic_form_photos(self, obj):
        return photo_list(obj, self.context.get('request'))
        # length/width are nullable for legacy units but mandatory for every newly submitted unit.
        extra_kwargs = {'length_m': {'required': True, 'allow_null': False}, 'width_m': {'required': True, 'allow_null': False},
                        'depth_m': {'required': False, 'allow_null': True}}

    def validate_depth_m(self, value):
        # Optional: a cage's depth, for the volume its stocking density is counted in.
        if value is not None and not (Decimal('0.1') <= value <= Decimal('100')):
            raise serializers.ValidationError('Depth must be between 0.1 and 100 metres.')
        return value

    def validate_length_m(self, value):
        if value <= 0:
            raise serializers.ValidationError('Length must be greater than 0.')
        return value

    def validate_width_m(self, value):
        if value <= 0:
            raise serializers.ValidationError('Width must be greater than 0.')
        return value

    def validate_fingerling_count(self, value):
        if value <= 0:
            raise serializers.ValidationError('Number of fingerlings must be a positive integer.')
        return value

    def validate(self, attrs):
        area = (attrs['length_m'] * attrs['width_m']).quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)
        if area < Decimal('0.01'):
            raise serializers.ValidationError({'length_m': 'Length x width must be at least 0.01 sq.m.'})
        if area > self.MAX_AREA:
            raise serializers.ValidationError({'length_m': 'Length x width is too large.'})
        attrs['size_sqm'] = area  # never trust a client-provided area
        return attrs

class AquacultureUnitPcicSerializer(serializers.ModelSerializer):
    """A pond/cage's PCIC insurance on its own (edit the box; the photos have their own upload endpoint)."""
    pcic_form_photo = serializers.SerializerMethodField()
    pcic_form_photos = serializers.SerializerMethodField()

    class Meta:
        model = AquacultureProductionUnit
        fields = ['id', 'unit_type', 'unit_number', 'depth_m', 'has_pcic_insurance', 'pcic_form_photo', 'pcic_form_photos']
        read_only_fields = ['id', 'unit_type', 'unit_number']

    def validate_depth_m(self, value):
        # A cage saved before depth was asked can have it added later.
        if value is not None and not (Decimal('0.1') <= value <= Decimal('100')):
            raise serializers.ValidationError('Depth must be between 0.1 and 100 metres.')
        return value

    def get_pcic_form_photo(self, obj):
        return _photo_link(obj, self.context.get('request'))

    def get_pcic_form_photos(self, obj):
        return photo_list(obj, self.context.get('request'))


def _first_stocking_record(cycle):
    """The stocking record a cycle created (normally exactly one; None for legacy cycles without one)."""
    return next(iter(cycle.stocking_records.all()), None)


def sync_stocking_pcic(cycle):
    """A cycle with ponds/cages is insured when any of its ponds/cages is: the box on its stocking record (which the stocking
    record's own pages read) follows the ponds/cages. Unticking it removes the stocking record's form photo, as everywhere."""
    record = StockingRecord.objects.filter(production_cycle=cycle).first()
    if record is None or not cycle.units.exists():
        return
    insured = cycle.units.filter(has_pcic_insurance=True).exists()
    if record.has_pcic_insurance != insured:
        record.has_pcic_insurance = insured
        record.save(update_fields=['has_pcic_insurance', 'pcic_form_photo'])


class _StockingFingerlingSource(serializers.CharField):
    """The fingerling source of the cycle: read from, and (when the cycle starts) written to, its linked stocking record."""

    def get_attribute(self, instance):
        record = _first_stocking_record(instance)
        return record.fingerling_source if record else ''


class AquacultureProductionCycleSerializer(RemembersTypedNames, serializers.ModelSerializer):
    def typed_names(self, record):
        # the culture phase is the cycle's name; the water source and pond location are typed on the form and kept on the stocking it starts
        data = getattr(self, '_validated_data', None) or {}
        typed = lambda choice, field: (data.get(field) or '').strip() if data.get(choice) == 'Other' else ''
        return {'culture_phase': record.cycle_name, 'water_source': typed('water_source', 'water_source_other_specify'),
                'pond_location': typed('pond_location_barangay', 'pond_location_other_specify')}

    fisherfolk_name = serializers.CharField(source='fisherfolk.full_name', read_only=True)
    fisherfolk_barangay = serializers.CharField(source='fisherfolk.barangay', read_only=True)
    organization_name = serializers.CharField(source='organization.name', read_only=True, default=None)
    # Read-only: the linked StockingRecord's own estimated_harvest_kg. Never accepted from the client.
    estimated_harvest_kg = serializers.SerializerMethodField()
    # Read-only: always derived from stocking_date (core.seasons); a client-sent value is ignored.
    season = serializers.SerializerMethodField()
    feeding_logs = AquacultureFeedingLogSerializer(many=True, read_only=True)
    health_logs = AquacultureHealthLogSerializer(many=True, read_only=True)
    input_logs = FisheryInputLogSerializer(many=True, read_only=True)
    # Create-only: the SpeciesOption the cycle's StockingRecord is stocked with.
    # species_farmed stays the free-text label; this picks the FK the record needs.
    species_option = serializers.PrimaryKeyRelatedField(queryset=SpeciesOption.objects.all(), write_only=True, required=False)
    # Fishpond/Fishcage only. Writable on create; read-only afterwards (PATCH ignores it).
    units = AquacultureProductionUnitSerializer(many=True, required=False)
    # Create-only, stored on the linked StockingRecord (its existing pond_location_barangay /
    # water_source fields) - not duplicated on the cycle. Choices are the backend's own lists.
    # A listed barangay, or 'Other' + pond_location_other_specify for a location outside the list. The
    # custom text is what gets stored in StockingRecord.pond_location_barangay - 'Other' itself never is.
    pond_location_barangay = serializers.ChoiceField(choices=[*BARANGAY_CHOICES, ('Other', 'Other')], write_only=True, required=False)
    pond_location_other_specify = serializers.CharField(max_length=100, write_only=True, required=False, allow_blank=True)
    # Read-only: the linked StockingRecord's pond location (barangay or the custom text).
    pond_location = serializers.SerializerMethodField()
    water_source = serializers.ChoiceField(choices=WATER_SOURCE_CHOICES, write_only=True, required=False)
    water_source_other_specify = serializers.CharField(max_length=150, write_only=True, required=False, allow_blank=True)
    # Create-only: PCIC insurance is recorded ONCE per cycle when it starts (Start Production Cycle). It marks every pond/cage of the cycle insured
    # and its stocking record, which also holds the one uploaded document (POST /fisheries/stocking/<id>/pcic-form/, see stocking_record_id).
    pcic_insured = serializers.BooleanField(write_only=True, required=False, default=False)
    # Read-only: a cycle counts as insured when any of its ponds/cages is; a cycle made before ponds/cages existed reads the box of its
    # stocking record. The cycle's document is its stocking record's.
    has_pcic_insurance = serializers.SerializerMethodField()
    pcic_form_photo = serializers.SerializerMethodField()
    pcic_form_photos = serializers.SerializerMethodField()
    # The name of a source from Fisheries Settings > Fingerling Sources (optional). Set when the cycle starts, stored on the linked
    # StockingRecord; the stocking record's own edit form changes it afterwards.
    fingerling_source = _StockingFingerlingSource(max_length=100, required=False, allow_blank=True)
    # Read-only: the stocking record this cycle created (None for legacy cycles without one).
    stocking_record_id = serializers.SerializerMethodField()

    class Meta:
        model = AquacultureProductionCycle
        fields = [
            'id', 'fisherfolk', 'fisherfolk_name', 'fisherfolk_barangay', 'organization', 'organization_name',
            'cycle_name', 'species_farmed', 'culture_system', 'stocking_date', 'stocking_count', 'stocking_density', 'avg_fingerling_weight_g',
            'area_sqm', 'target_harvest_date', 'actual_harvest_date',
            'harvest_volume_kg',
            'status', 'area_cage_harvested', 'notes', 'recorded_by', 'date_recorded',
            'feeding_logs', 'health_logs', 'input_logs', 'species_option', 'units',
            'estimated_harvest_kg', 'season',
            'pond_location_barangay', 'pond_location_other_specify', 'pond_location',
            'water_source', 'water_source_other_specify', 'fingerling_source', 'pcic_insured', 'has_pcic_insurance', 'pcic_form_photo', 'pcic_form_photos', 'stocking_record_id',
            'ownership', 'owner_name', 'owner_registration_number',
        ]
        read_only_fields = [
            'id', 'fisherfolk_name', 'fisherfolk_barangay', 'pcic_form_photo',
            'recorded_by', 'date_recorded', 'feeding_logs', 'health_logs', 'input_logs',
        ]

    # StockingRecord.culture_type only knows Pond/Cage/Pen.
    CULTURE_TYPE_BY_SYSTEM = {'Fishpond': 'Pond', 'Fishcage': 'Cage', 'Fishpen': 'Pen'}
    UNIT_TYPE_BY_SYSTEM = {'Fishpond': 'pond', 'Fishcage': 'cage'}
    MAX_UNITS = 50
    # Start Production Cycle (aquaculture) creates Fishpond / Fishcage cycles only. The model's other
    # choices stay so older cycles keep their recorded value and remain readable/editable.
    CREATABLE_CULTURE_SYSTEMS = ('Fishpond', 'Fishcage')

    def validate_culture_system(self, value):
        current = getattr(self.instance, 'culture_system', None)
        if value not in self.CREATABLE_CULTURE_SYSTEMS and value != current:
            raise serializers.ValidationError('Culture system must be Fishpond or Fishcage.')
        return value

    def get_pond_location(self, obj):
        for record in obj.stocking_records.all():
            if record.pond_location_barangay:
                return record.pond_location_barangay
        return None

    def get_season(self, obj):
        return season_for_date(obj.stocking_date)

    def get_stocking_record_id(self, obj):
        record = _first_stocking_record(obj)
        return record.id if record else None

    def validate_avg_fingerling_weight_g(self, value):
        # Optional: the average weight of one fingerling when stocked (g), the start of the growth the Feeding Log's recommendation follows.
        if value is not None and not (Decimal('0.01') <= value <= Decimal('5000')):
            raise serializers.ValidationError('The average fingerling weight must be between 0.01 and 5,000 g.')
        return value

    def get_has_pcic_insurance(self, obj):
        units = list(obj.units.all())
        if units:
            return any(u.has_pcic_insurance for u in units)
        record = _first_stocking_record(obj)
        return bool(record and record.has_pcic_insurance)

    # The cycle's own document is its stocking record's (older cycles may also have documents on their ponds/cages, listed with each unit).
    def get_pcic_form_photo(self, obj):
        return _photo_link(_first_stocking_record(obj), self.context.get('request'))

    def get_pcic_form_photos(self, obj):
        return photo_list(_first_stocking_record(obj), self.context.get('request'))

    def _check_ownership(self, data):
        """Ownership rules: Tenant needs the owner's name and registration number; Lease and Owner need nothing more, and any owner
        details sent with them are dropped so outdated ones cannot be saved. A cycle with no ownership yet (made before this existed)
        is left alone unless the request touches ownership."""
        stored = self.instance
        touched = any(f in data for f in ('ownership', 'owner_name', 'owner_registration_number'))
        if stored is not None and not touched:
            return
        ownership = data.get('ownership', getattr(stored, 'ownership', ''))
        if not ownership:
            raise serializers.ValidationError({'ownership': 'Choose the ownership.'})
        if ownership != 'Tenant':
            data['owner_name'] = ''
            data['owner_registration_number'] = ''
            return
        for field, label in (('owner_name', 'the owner\'s name'), ('owner_registration_number', 'the owner\'s RSBSA / FishR number')):
            value = (data.get(field, getattr(stored, field, '')) or '').strip()
            if not value:
                raise serializers.ValidationError({field: f'Enter {label}, since the ownership is {ownership}.'})
            data[field] = value

    def get_estimated_harvest_kg(self, obj):
        # Sum over the linked stocking record(s) - normally exactly one; None for legacy cycles without one.
        values = [r.estimated_harvest_kg for r in obj.stocking_records.all() if r.estimated_harvest_kg is not None]
        return str(sum(values, Decimal('0'))) if values else None

    def validate(self, data):
        # The species duration only supplies the default estimate, so any date on/after stocking is accepted.
        stocking = data.get('stocking_date', getattr(self.instance, 'stocking_date', None))
        target = data.get('target_harvest_date', getattr(self.instance, 'target_harvest_date', None))
        if stocking and target and target < stocking:
            raise serializers.ValidationError({'target_harvest_date': 'Target harvest date cannot be earlier than the stocking date.'})
        organization = data.get('organization')
        if organization is not None:
            fisherfolk = data.get('fisherfolk', getattr(self.instance, 'fisherfolk', None))
            if not organization.members.filter(fisherfolk=fisherfolk, is_active=True).exists():
                raise serializers.ValidationError({'organization': 'Selected organization is not registered to this fisherfolk.'})
        if self.instance is not None:
            self._check_ownership(data)
            return data
        units = data.get('units') or []
        unit_type = self.UNIT_TYPE_BY_SYSTEM.get(data.get('culture_system'))
        if unit_type:
            label = 'pond' if unit_type == 'pond' else 'cage'
            if not units:
                raise serializers.ValidationError({'units': f'At least one {label} is required.'})
            if len(units) > self.MAX_UNITS:
                raise serializers.ValidationError({'units': f'At most {self.MAX_UNITS} {label}s are allowed.'})
        elif units:
            raise serializers.ValidationError({'units': 'Pond/cage details apply only to Fishpond and Fishcage cycles.'})
        if unit_type and units:
            # A pond or cage may not be stocked with more fingerlings than the highest reference density allows for its size. No reference (or no cage depth)
            # means no limit, so nothing is refused then.
            from . import guidance
            species = guidance.species_of(data.get('species_option') or data.get('species_farmed'))
            if species is not None:
                problems = guidance.fingerling_limit_problems(species, data.get('culture_system'), [
                    {'label': f"{'Pond' if unit_type == 'pond' else 'Cage'} {n}", 'fingerlings': u['fingerling_count'], 'area_sqm': u['size_sqm'], 'depth_m': u.get('depth_m')}
                    for n, u in enumerate(units, start=1)])
                if problems:
                    raise serializers.ValidationError({'units': problems[0]})
        if data.get('pcic_insured') and not data.get('species_option'):
            raise serializers.ValidationError({'pcic_insured': 'PCIC insurance is recorded with the stocking, so choose a species first.'})
        if any(u.get('has_pcic_insurance') for u in units) and not data.get('species_option'):
            raise serializers.ValidationError({'units': 'PCIC insurance is recorded with the stocking, so choose a species first.'})
        if data.get('species_option'):
            # With units the count is derived from them, so it is only required otherwise.
            if not units and not data.get('stocking_count'):
                raise serializers.ValidationError({'stocking_count': 'Stocking count is required to record the stocking.'})
            validate_not_future_date(data['stocking_date'], 'Stocking date')
            # Start Production Cycle: the season comes from the stocking date (always set), and the target harvest date is required.
            if not data.get('target_harvest_date'):
                raise serializers.ValidationError({'target_harvest_date': 'Target harvest date is required.'})
            # Both are recorded on the StockingRecord this creates, so both are mandatory here.
            for field, label in (('pond_location_barangay', 'Pond location'), ('water_source', 'Water source')):
                if not data.get(field):
                    raise serializers.ValidationError({field: f'{label} is required.'})
            if data['pond_location_barangay'] == 'Other' and not (data.get('pond_location_other_specify') or '').strip():
                raise serializers.ValidationError({'pond_location_other_specify': 'Please specify the pond location.'})
            if data['water_source'] == 'Other' and not (data.get('water_source_other_specify') or '').strip():
                raise serializers.ValidationError({'water_source_other_specify': 'Please specify the water source.'})
        self._check_ownership(data)
        source = (data.get('fingerling_source') or '').strip()
        if source:
            from fisheries.models import FingerlingSource
            match = FingerlingSource.objects.filter(name__iexact=source).first()
            if match is None:
                raise serializers.ValidationError({'fingerling_source': 'Choose a fingerling source from the list.'})
            data['fingerling_source'] = match.name
        elif data.get('species_option'):
            # The source is recorded on the stocking this creates, so a cycle that starts one must say where the fingerlings came from.
            raise serializers.ValidationError({'fingerling_source': 'Fingerling source is required.'})
        else:
            data['fingerling_source'] = ''
        return data
    @transaction.atomic
    def create(self, validated_data):
        species = validated_data.pop('species_option', None)
        pond_location = validated_data.pop('pond_location_barangay', '')
        pond_location_other = validated_data.pop('pond_location_other_specify', '')
        if pond_location == 'Other':
            pond_location = pond_location_other.strip()
        water_source = validated_data.pop('water_source', '')
        water_source_other = validated_data.pop('water_source_other_specify', '')
        units = validated_data.pop('units', None) or []
        cycle_insured = bool(validated_data.pop('pcic_insured', False))   # the one cycle-level checkbox: every pond/cage and the stocking
        has_pcic_insurance = cycle_insured or any(u.get('has_pcic_insurance') for u in units)   # the stocking is insured when a pond/cage is
        fingerling_source = validated_data.pop('fingerling_source', '')
        if units:
            # Totals are always derived from the units — any client-sent values are overridden.
            validated_data['stocking_count'] = sum(u['fingerling_count'] for u in units)
            validated_data['area_sqm'] = sum((u['size_sqm'] for u in units), Decimal('0'))
        cycle = super().create(validated_data)
        unit_type = self.UNIT_TYPE_BY_SYSTEM.get(cycle.culture_system)
        AquacultureProductionUnit.objects.bulk_create([
            AquacultureProductionUnit(
                production_cycle=cycle, unit_type=unit_type, unit_number=n,
                length_m=u['length_m'], width_m=u['width_m'], depth_m=u.get('depth_m'), size_sqm=u['size_sqm'],
                fingerling_count=u['fingerling_count'],
                has_pcic_insurance=cycle_insured or bool(u.get('has_pcic_insurance')),
            )
            for n, u in enumerate(units, start=1)
        ])
        if species is not None:
            # Same transaction: if this fails the cycle and its units are rolled back too.
            date_stocked = cycle.stocking_date
            StockingRecord.objects.create(
                fisherfolk=cycle.fisherfolk,
                production_cycle=cycle,
                species=species,
                culture_type=self.CULTURE_TYPE_BY_SYSTEM.get(cycle.culture_system, 'Pond'),
                date_stocked=date_stocked,
                number_of_fingerlings=cycle.stocking_count,
                number_of_units=len(units) or None,
                area_hectares=(cycle.area_sqm / Decimal('10000')).quantize(Decimal('0.0001')) if cycle.area_sqm else None,
                pond_location_barangay=pond_location,
                water_source=water_source,
                water_source_other_specify=water_source_other.strip() if water_source == 'Other' else '',
                season=season_for_date(date_stocked),
                year=date_stocked.year,
                has_pcic_insurance=has_pcic_insurance,
                fingerling_source=fingerling_source,
                notes=cycle.notes,
                recorded_by=cycle.recorded_by,
            )
        return cycle
    def update(self, instance, validated_data):
        validated_data.pop('species_option', None)
        validated_data.pop('units', None)
        validated_data.pop('pcic_insured', None)   # chosen when the cycle starts; the ponds'/cages' own PCIC boxes change it afterwards
        validated_data.pop('fingerling_source', None)   # chosen when the cycle starts; the stocking record's edit form changes it
        for field in ('pond_location_barangay', 'pond_location_other_specify', 'water_source', 'water_source_other_specify'):
            validated_data.pop(field, None)
        return super().update(instance, validated_data)
