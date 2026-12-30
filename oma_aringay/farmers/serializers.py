from datetime import date
from core.idnumbers import by_id_key, id_key
from core.uniqueness import UniqueNameMixin
from core.validators import validate_birthdate_range, validate_contact_number

from rest_framework import serializers
from accounts.login_email import validate_record_email
from core.pcic import PcicPhotoListMixin, photo_list
from core.remembered_choices import RemembersTypedNames, listed_spelling, remember

from accounts.models import User
from accounts.utils import citizen_account_info
from core.constants import validate_prefix_gender

from associations.models import FarmersOrganization as AssocFarmersOrganization, FarmersOrganizationMember
from associations.registration import check_organization_choice, join_organizations, other_organizations_field

from .area_rules import parcel_change_problem
from .models import Farmer, FarmCrop, FarmerMachinery, FarmMachinery, FarmParcel, ParcelClassification


# Batch (Phase B — multi-org membership): shared accessors for the farmer's
# real FarmersOrganizationMember rows (farmer_organizations related_name),
# used by the serializers below instead of the removed
# Farmer.farmers_organization field. "Main" here is the real, stored
# is_main flag (see associations.models.FarmersOrganizationMember) — not a
# live guess.
def _active_memberships(farmer):
    """The farmer's active organization memberships, oldest first. When the list view has prefetched them (see
    FarmerListView) this reads them from memory; otherwise it is one query. Either way a page of farmers costs a fixed
    number of queries: each query is a network round trip to the database, so one per row made the list (and the name
    search that uses it) take seconds."""
    cached = getattr(farmer, '_prefetched_objects_cache', {}).get('farmer_organizations')
    if cached is not None:
        members = [m for m in cached if m.is_active]
    else:
        members = list(farmer.farmer_organizations.filter(is_active=True).select_related('organization'))
    return sorted(members, key=lambda m: m.pk)


def _farmer_main_membership(farmer):
    return next((m for m in _active_memberships(farmer) if m.is_main), None)


def validate_contact_format(value, instance=None):
    return validate_contact_number(value, instance)


class FarmCropSerializer(PcicPhotoListMixin, serializers.ModelSerializer):
    pcic_form_photos = serializers.SerializerMethodField()

    class Meta:
        model = FarmCrop
        fields = [
            'id', 'farm_parcel', 'crop_name', 'crop_name_other', 'area_hectares', 'is_main_crop',
            'number_of_trees', 'variety_used', 'seed_source', 'quantity_of_seeds_used', 'seeds_unit',
            'has_pcic_insurance', 'pcic_form_photo', 'pcic_form_photos',
        ]
        read_only_fields = ['id', 'pcic_form_photo']
        extra_kwargs = {
            'farm_parcel': {'required': False},
        }

    def validate_area_hectares(self, value):
        if value <= 0:
            raise serializers.ValidationError('The crop area must be more than 0.')
        return value


class FarmMachinerySerializer(RemembersTypedNames, serializers.ModelSerializer):
    class Meta:
        model = FarmMachinery
        fields = [
            'id',
            'farm_parcel',
            'machinery_type',
            'machinery_type_other',
            'quantity',
            'ownership',
        ]
        read_only_fields = ['id']
        extra_kwargs = {
            'farm_parcel': {'required': False},
        }

    def typed_names(self, record):
        return {'crop_equipment': record.machinery_type_other if record.machinery_type == 'Other' else ''}

    def validate_quantity(self, value):
        if value is not None and value < 1:
            raise serializers.ValidationError('The quantity must be at least 1.')
        return value


class FarmerMachinerySerializer(RemembersTypedNames, serializers.ModelSerializer):
    """One line of a farmer's machinery: what it is, how many, and whose it is."""
    class Meta:
        model = FarmerMachinery
        fields = ['id', 'machinery_type', 'machinery_type_other', 'quantity', 'ownership']
        read_only_fields = ['id']

    def typed_names(self, record):
        return {'crop_equipment': record.machinery_type_other if record.machinery_type == 'Other' else ''}

    def validate_quantity(self, value):
        if value is not None and value < 1:
            raise serializers.ValidationError('The quantity must be at least 1.')
        return value

    def validate(self, data):
        kind = data.get('machinery_type', getattr(self.instance, 'machinery_type', ''))
        other = data.get('machinery_type_other', getattr(self.instance, 'machinery_type_other', ''))
        if kind == FarmMachinery.MachineryType.OTHER and not (other or '').strip():
            raise serializers.ValidationError({'machinery_type_other': 'Say what kind of machinery it is.'})
        return data


class FarmParcelDirectorySerializer(serializers.ModelSerializer):
    """One line of the Crop Records page: a parcel, whose it is, and how many crop records sit on it."""
    farmer_name = serializers.SerializerMethodField()
    rsbsa_number = serializers.CharField(source='farmer.rsbsa_number', read_only=True)
    crop_count = serializers.IntegerField(read_only=True)
    forceable_count = serializers.IntegerField(read_only=True)

    class Meta:
        model = FarmParcel
        fields = ['id', 'farmer', 'farmer_name', 'rsbsa_number', 'parcel_number', 'barangay', 'area_hectares',
                  'land_ownership', 'land_owner_name', 'commodity_name', 'crop_count', 'forceable_count']
        read_only_fields = fields

    def get_farmer_name(self, obj):
        f = obj.farmer
        return ' '.join(part for part in (f.first_name, f.last_name) if part)


class ParcelClassificationSerializer(UniqueNameMixin, serializers.ModelSerializer):
    class Meta:
        model = ParcelClassification
        fields = ['id', 'name']
        read_only_fields = ['id']


class FarmParcelSerializer(RemembersTypedNames, serializers.ModelSerializer):
    crops = FarmCropSerializer(many=True, read_only=True)
    machinery = FarmMachinerySerializer(many=True, read_only=True)
    # The hectares of the plantings growing on the parcel now (Planted, Near Harvest): what the Add Crop form subtracts from its area.
    growing_area_ha = serializers.SerializerMethodField()
    # Shown (disabled) in the Edit Parcel form: the farmer of a parcel cannot be changed.
    farmer_name = serializers.CharField(source='farmer.full_name', read_only=True)

    class Meta:
        model = FarmParcel
        fields = [
            'id',
            'farmer',
            'farmer_name',
            'parcel_number',
            'area_hectares',
            'land_ownership',
            'land_owner_name',
            'land_owner_rsbsa_number',
            'tax_declaration_number',
            'commodity_type',
            'commodity_name',
            'barangay',
            'farm_type',
            'classifications',
            'cropping_schedule',
            'crops',
            'machinery',
            'growing_area_ha',
        ]
        read_only_fields = ['id', 'farmer_name', 'commodity_type', 'commodity_name', 'crops', 'machinery', 'growing_area_ha']
        extra_kwargs = {
            'farmer': {'required': False},
            'farm_type': {'error_messages': {'max_length': 'Farm type can be at most 100 characters.'}},
        }

    def get_growing_area_ha(self, obj):
        from production.duplicates import growing_area_on_parcel
        return str(growing_area_on_parcel(obj.pk))

    def validate_area_hectares(self, value):
        if value <= 0:
            raise serializers.ValidationError('The parcel area must be more than 0.')
        return value

    def validate_farm_type(self, value):
        return listed_spelling('farm_type', value)

    def typed_names(self, record):
        return {'farm_type': record.farm_type}

    def validate_classifications(self, value):
        """The ticked classification names, each as spelled in Classification Settings. A name has to be in that list, unless
        this parcel already carries it (so editing a parcel never loses an old one)."""
        if not isinstance(value, list):
            raise serializers.ValidationError('Send the classifications as a list of names.')
        offered = {c.name.lower(): c.name for c in ParcelClassification.objects.all()}
        kept = {str(n).lower(): str(n) for n in (getattr(self.instance, 'classifications', None) or [])}
        names = []
        for raw in value:
            name = ' '.join(str(raw or '').split())
            if not name:
                continue
            canonical = offered.get(name.lower()) or kept.get(name.lower())
            if canonical is None:
                raise serializers.ValidationError(f'"{name}" is not one of the parcel classifications. Ask an Admin to add it in Classification Settings.')
            if canonical not in names:
                names.append(canonical)
        return names

    def validate(self, data):
        ownership = data.get('land_ownership', getattr(self.instance, 'land_ownership', ''))
        tenure = ownership in (FarmParcel.LandOwnership.TENANT, FarmParcel.LandOwnership.LESSEE)
        if tenure:
            # A tenant or lessee parcel has no Tax Dec (it is the land owner's): a new one is saved without it. A number saved
            # before this rule stays as it is, so an edit never writes the field.
            if self.instance is None:
                data['tax_declaration_number'] = ''
            else:
                data.pop('tax_declaration_number', None)
        else:
            # Cross-field rule: Parcel Number becomes required only once a Tax
            # Declaration Number is provided (not every parcel has a Tax Dec yet,
            # but if one is on file, the parcel it belongs to should be
            # identifiable). No reverse rule — Tax Dec stays optional regardless
            # of Parcel Number. Falls back to the existing instance for fields
            # not present in the payload, so a partial update is checked against
            # the resulting combined state, not just the patched fields.
            parcel_number = data.get('parcel_number', getattr(self.instance, 'parcel_number', ''))
            tax_declaration_number = data.get('tax_declaration_number', getattr(self.instance, 'tax_declaration_number', ''))
            if (tax_declaration_number or '').strip() and not (parcel_number or '').strip():
                raise serializers.ValidationError({
                    'parcel_number': 'Parcel Number is required when a Tax Declaration Number is provided.'
                })
        # A tenant or lessee parcel belongs to someone else, so it needs that owner's name (the RSBSA number stays optional). Checked
        # for a new parcel, and for an edit that sends the ownership or the name; an edit of anything else leaves an older parcel with
        # no name still correctable.
        if self.instance is None or 'land_ownership' in data or 'land_owner_name' in data:
            owner = data.get('land_owner_name', getattr(self.instance, 'land_owner_name', ''))
            if tenure and not (owner or '').strip():
                raise serializers.ValidationError({'land_owner_name': 'Enter the land owner name for a tenant or lessee parcel.'})
        if self.instance is not None:
            self._check_edit(data)
        return data

    def _check_edit(self, data):
        """Rules for editing a parcel that exists. A parcel is never moved to another farmer. The parcel number stays unique for the
        farmer. A new area or cropping schedule must still hold the crops declared on the parcel and the plantings growing on it
        (only checked when one of them changes, so a parcel that was already over can still have other details corrected)."""
        from production.duplicates import growing_area_on_parcel
        parcel = self.instance
        data.pop('farmer', None)
        number = (data.get('parcel_number') or '').strip()
        if number and number.lower() != (parcel.parcel_number or '').lower() and FarmParcel.objects.filter(
                farmer_id=parcel.farmer_id, parcel_number__iexact=number).exclude(pk=parcel.pk).exists():
            raise serializers.ValidationError({'parcel_number': f'This farmer already has parcel {number}.'})
        area = data.get('area_hectares', parcel.area_hectares)
        schedule = data.get('cropping_schedule', parcel.cropping_schedule)
        area_changed = 'area_hectares' in data and data['area_hectares'] != parcel.area_hectares
        schedule_changed = 'cropping_schedule' in data and data['cropping_schedule'] != parcel.cropping_schedule
        if area_changed or schedule_changed:
            message = parcel_change_problem(
                area, schedule, [c.area_hectares for c in parcel.crops.all()], growing_area_on_parcel(parcel.id))
            if message:
                raise serializers.ValidationError({'area_hectares' if area_changed else 'cropping_schedule': message})


class FarmerListSerializer(serializers.ModelSerializer):
    full_name = serializers.CharField(read_only=True)
    commodity = serializers.SerializerMethodField()
    # Batch (Phase B): a farmer can now belong to several organizations —
    # these three describe the MAIN one only (real, stored is_main flag,
    # not a guess), matching what a table column has room to show.
    # organizations_count tells the UI when there's more than one to see
    # on the detail page. Field names deliberately kept from the old
    # single-org shape (farmers_organization_name, is_org_membership_active)
    # where the meaning carries over unchanged, so existing frontend reads
    # of "the org" keep working for a single-membership farmer.
    farmers_organization = serializers.SerializerMethodField()
    farmers_organization_name = serializers.SerializerMethodField()
    is_org_membership_active = serializers.SerializerMethodField()
    organizations_count = serializers.SerializerMethodField()

    class Meta:
        model = Farmer
        fields = [
            'id',
            'rsbsa_number',
            'prefix',
            'full_name',
            'gender',
            'birthdate',
            'barangay',
            'commodity',
            'is_senior_citizen',
            'is_farm_laborer',
            'date_registered',
            'farmers_organization',
            'farmers_organization_name',
            'is_org_membership_active',
            'organizations_count',
        ]

    def get_commodity(self, obj):
        parcels = sorted(obj.farm_parcels.all(), key=lambda p: p.pk)     # prefetched by the list view: no query per row
        return parcels[0].commodity_name if parcels else ''

    def get_farmers_organization(self, obj):
        main = _farmer_main_membership(obj)
        return main.organization_id if main else None

    def get_farmers_organization_name(self, obj):
        main = _farmer_main_membership(obj)
        return main.organization.name if main else None

    def get_is_org_membership_active(self, obj):
        return _farmer_main_membership(obj) is not None

    def get_organizations_count(self, obj):
        return len(_active_memberships(obj))


class FarmerDetailSerializer(serializers.ModelSerializer):
    full_name = serializers.CharField(read_only=True)
    farm_parcels = FarmParcelSerializer(many=True, read_only=True)
    machinery = FarmerMachinerySerializer(many=True, read_only=True)
    # Batch (Phase B): farmers_organization/is_org_membership_active/
    # org_membership_deactivation_reason describe the MAIN membership only
    # (real, stored is_main — see _farmer_main_membership), kept for any
    # remaining single-org-shaped reader; `organizations` is the real,
    # complete list (every membership, active or not) for the detail page.
    farmers_organization = serializers.SerializerMethodField()
    farmers_organization_name = serializers.SerializerMethodField()
    is_org_membership_active = serializers.SerializerMethodField()
    org_membership_deactivation_reason = serializers.SerializerMethodField()
    organizations = serializers.SerializerMethodField()
    citizen_account = serializers.SerializerMethodField()

    class Meta:
        model = Farmer
        fields = [
            'id',
            'rsbsa_number',
            'prefix',
            'first_name',
            'last_name',
            'middle_name',
            'full_name',
            'gender',
            'birthdate',
            'contact_number',
            'email',
            'barangay',
            'municipality',
            'province',
            'civil_status',
            'highest_education',
            'philsys_number',
            'is_pwd',
            'is_4ps_beneficiary',
            'is_icc_ip_member',
            'icc_ip_name',
            'is_senior_citizen',
            'is_farm_laborer',
            'date_registered',
            'registered_by',
            'farm_parcels',
            'machinery',
            'farmers_organization',
            'farmers_organization_name',
            'is_org_membership_active',
            'org_membership_deactivation_reason',
            'organizations',
            'citizen_account',
        ]
        read_only_fields = [
            'id', 'date_registered', 'registered_by', 'farm_parcels', 'machinery',
            'farmers_organization', 'farmers_organization_name', 'is_org_membership_active',
            'org_membership_deactivation_reason', 'organizations', 'citizen_account',
        ]

    def get_citizen_account(self, obj):
        return citizen_account_info(User.LinkedRecordType.FARMER, obj.id)

    def get_farmers_organization(self, obj):
        main = _farmer_main_membership(obj)
        return main.organization_id if main else None

    def get_farmers_organization_name(self, obj):
        main = _farmer_main_membership(obj)
        return main.organization.name if main else None

    def get_is_org_membership_active(self, obj):
        return _farmer_main_membership(obj) is not None

    def get_org_membership_deactivation_reason(self, obj):
        main = _farmer_main_membership(obj)
        return main.deactivation_reason if main else ''

    def get_organizations(self, obj):
        return [
            {
                'membership_id': m.id,
                'organization_id': m.organization_id,
                'organization_name': m.organization.name,
                'position': m.position,
                'is_main': m.is_main,
                'is_active': m.is_active,
                'deactivation_reason': m.deactivation_reason,
            }
            for m in obj.farmer_organizations.select_related('organization').order_by('-is_active', '-is_main', 'organization__name')
        ]

    def validate_birthdate(self, value):
        return validate_birthdate_range(value)

    def validate_rsbsa_number(self, value):
        queryset = by_id_key(Farmer.objects.all(), 'rsbsa_number', value)

        if self.instance:
            queryset = queryset.exclude(pk=self.instance.pk)
            if value and id_key(value) != id_key(self.instance.rsbsa_number):
                from fisheries.models import Fisherfolk
                if by_id_key(Fisherfolk.objects.all(), 'rsbsa_number', value).exists():
                    raise serializers.ValidationError(
                        'This RSBSA number already belongs to a registered fisherfolk. A person who is both a farmer '
                        'and a fisherfolk needs a different RSBSA number for each.'
                    )

        if queryset.exists():
            raise serializers.ValidationError(
                'A farmer with this RSBSA number is already registered in the system.'
            )

        return value

    def validate_contact_number(self, value):
        return validate_contact_format(value, self.instance)

    def validate_email(self, value):
        return validate_record_email(value, 'FARMER', self.instance)

    def validate(self, data):
        prefix = data.get('prefix', getattr(self.instance, 'prefix', ''))
        gender = data.get('gender', getattr(self.instance, 'gender', ''))
        error = validate_prefix_gender(prefix, gender)
        if error:
            raise serializers.ValidationError({'prefix': error})
        return data


class FarmerCreateSerializer(serializers.ModelSerializer):
    # Batch (Phase B): farmers_organization is no longer a real field on
    # Farmer — kept here as a write-only convenience so AddFarmerModal.jsx's
    # "pick an initial organization" step needs no frontend change. create()
    # below turns it into a real FarmersOrganizationMember row (is_main=True
    # — it's necessarily this farmer's first and only membership at the
    # moment of registration) instead of a field write.
    farmers_organization = serializers.PrimaryKeyRelatedField(
        queryset=AssocFarmersOrganization.objects.all(),
        write_only=True, required=False, allow_null=True,
    )
    other_organizations = other_organizations_field(AssocFarmersOrganization)
    farmers_organization_name = serializers.SerializerMethodField()
    # The machinery the farmer has, entered on the registration form; saved with the farmer or not at all.
    machinery = FarmerMachinerySerializer(many=True, required=False, write_only=True)

    class Meta:
        model = Farmer
        fields = [
            'id',
            'rsbsa_number',
            'prefix',
            'first_name',
            'last_name',
            'middle_name',
            'gender',
            'birthdate',
            'contact_number',
            'email',
            'barangay',
            'municipality',
            'province',
            'civil_status',
            'highest_education',
            'philsys_number',
            'is_pwd',
            'is_4ps_beneficiary',
            'is_icc_ip_member',
            'icc_ip_name',
            'is_senior_citizen',
            'date_registered',
            'registered_by',
            'farmers_organization',
            'other_organizations',
            'farmers_organization_name',
            'machinery',
        ]
        read_only_fields = ['id', 'date_registered', 'registered_by', 'farmers_organization_name']

    def get_farmers_organization_name(self, obj):
        main = _farmer_main_membership(obj)
        return main.organization.name if main else None

    def create(self, validated_data):
        organization = validated_data.pop('farmers_organization', None)
        others = validated_data.pop('other_organizations', [])
        machinery = validated_data.pop('machinery', [])
        farmer = super().create(validated_data)
        user = getattr(self.context.get('request'), 'user', None)
        for line in machinery:
            FarmerMachinery.objects.create(farmer=farmer, **line)
            if line.get('machinery_type') == 'Other':
                remember('crop_equipment', line.get('machinery_type_other'), user)
        join_organizations(FarmersOrganizationMember, 'farmer', farmer, organization, others)
        return farmer

    def validate_birthdate(self, value):
        return validate_birthdate_range(value)

    def validate_rsbsa_number(self, value):
        if by_id_key(Farmer.objects.all(), 'rsbsa_number', value).exists():
            raise serializers.ValidationError(
                'A farmer with this RSBSA number is already registered in the system.'
            )
        from fisheries.models import Fisherfolk
        if by_id_key(Fisherfolk.objects.all(), 'rsbsa_number', value).exists():
            raise serializers.ValidationError(
                'This RSBSA number already belongs to a registered fisherfolk. A person who is both a farmer and a '
                'fisherfolk needs a different RSBSA number for each.'
            )
        return value

    def validate_contact_number(self, value):
        return validate_contact_format(value, self.instance)

    def validate_email(self, value):
        return validate_record_email(value, 'FARMER', self.instance)

    def validate(self, data):
        data = check_organization_choice(data, 'farmers_organization')
        prefix = data.get('prefix', '')
        gender = data.get('gender', '')
        error = validate_prefix_gender(prefix, gender)
        if error:
            raise serializers.ValidationError({'prefix': error})
        return data
