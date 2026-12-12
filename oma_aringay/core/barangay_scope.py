"""The one rule of the Focal Person barangay limit.

A Focal Person works only with what belongs to their assigned barangays (User.barangays): a farmer or fisherfolk by their home barangay, a
cooperative by the barangay it is registered in, and everything of theirs with them. The Admin is never limited, and neither are farmer,
fisherfolk and cooperative accounts, which have their own rules. A Focal Person with no barangay assigned gets nothing, never everything.

The limit applies only while settings.FOCAL_SCOPE_ENABLED is on (off until every address in core.scope_catalog marked SCOPED uses this module)."""
from django.conf import settings
from django.db.models import Q
from django.shortcuts import get_object_or_404
from rest_framework.exceptions import PermissionDenied

OUTSIDE_MESSAGE = 'That is outside your assigned barangays.'
# A duplicate check looks at the whole municipality (nobody is registered twice) but says only this about a record elsewhere.
ELSEWHERE = 'Already registered in another barangay'

def _of_a_crop(via=''):
    """A crop record follows its farmer; one with no farmer follows its cooperative. `via` leads to the crop record from another model."""
    return (f'{via}farmer__barangay', (f'{via}farmers_organization__barangay', {f'{via}farmer__isnull': True}))


# How each kind of record is tied to a barangay. Any entry may match: a lookup, or (lookup, extra conditions), or (None, conditions) for rows that
# belong to no one's barangay and everyone may see. A kind that is not listed cannot be narrowed, and asking is an error (KeyError) so that nothing
# is ever shown unfiltered by accident.
PATHS = {
    'farmers.Farmer': ('barangay',),
    'fisheries.Fisherfolk': ('barangay',),
    'associations.FarmersOrganization': ('barangay',),
    'associations.FisherfolkOrganization': ('barangay',),
    'farmers.FarmParcel': ('farmer__barangay',),
    'farmers.FarmCrop': ('farm_parcel__farmer__barangay',),
    'farmers.FarmMachinery': ('farm_parcel__farmer__barangay',),
    'farmers.FarmerMachinery': ('farmer__barangay',),
    'fisheries.Pond': ('fisherfolk__barangay',),
    'associations.FarmersOrganizationMember': ('organization__barangay',),
    'associations.FisherfolkOrganizationMember': ('organization__barangay',),
    'associations.OrganizationOfficer': ('organization__barangay',),
    'associations.FisherfolkOrganizationOfficer': ('organization__barangay',),
    'associations.FarmersOrganizationEquipment': ('organization__barangay',),
    'associations.FisherfolkOrganizationEquipment': ('organization__barangay',),
    'associations.FarmersOrganizationEquipmentLoan': ('equipment__organization__barangay',),
    'associations.FisherfolkOrganizationEquipmentLoan': ('equipment__organization__barangay',),
    'production.CropMonitoringRecord': _of_a_crop(),
    'production.CropActivityLog': _of_a_crop('monitoring_record__'),
    'production.CropDisasterReport': _of_a_crop('monitoring_record__'),
    'production.FarmInputLog': _of_a_crop('monitoring_record__'),
    'production.LaborOperationLog': _of_a_crop('monitoring_record__'),
    'production.PestDiseaseReport': _of_a_crop('monitoring_record__'),
    # a harvest follows its planting, or (older entries with none) its parcel's farmer
    'production.HarvestRecord': (*_of_a_crop('monitoring_record__'), ('farm_parcel__farmer__barangay', {'monitoring_record__isnull': True})),
    'production.PlantingRecord': ('farm_parcel__farmer__barangay',),
    'production.DamageReport': ('barangay',),
    'production.BarangayCropSummary': ('barangay',),
    'fisheries.StockingRecord': ('fisherfolk__barangay', ('pond_location_barangay', {'fisherfolk__isnull': True})),
    'fisheries.FisheriesActivityLog': ('stocking_record__fisherfolk__barangay',),
    'fisheries.FisheriesDisasterReport': ('stocking_record__fisherfolk__barangay', ('fisherfolk__barangay', {'stocking_record__isnull': True})),
    # a remark about a crop type in general is the office's; one about a planting follows it
    'production.CropRemark': (*_of_a_crop('monitoring_record__'), (None, {'monitoring_record__isnull': True})),
    'fisheries.FisheriesHarvestRecord': ('stocking_record__fisherfolk__barangay',),
    'fisheries.FishingTripLog': ('fisherfolk__barangay',),
    'fisheries.TripSpeciesEntry': ('fishing_trip__fisherfolk__barangay',),
    'monitoring.AquacultureProductionCycle': ('fisherfolk__barangay',),
    'monitoring.AquacultureProductionUnit': ('production_cycle__fisherfolk__barangay',),
    'monitoring.AquacultureFeedingLog': ('production_cycle__fisherfolk__barangay',),
    'monitoring.AquacultureHealthLog': ('production_cycle__fisherfolk__barangay',),
    'monitoring.FisheryInputLog': ('production_cycle__fisherfolk__barangay',),
    'monitoring.FarmVisit': ('farmer__barangay',),
    # assistance follows the person it was given to
    'interventions.BeneficiaryRecord': ('farmer__barangay',),
    'interventions.FisherfolkBeneficiaryRecord': ('fisherfolk__barangay',),
    'interventions.BeneficiaryConfirmationRequest': ('beneficiary_record__farmer__barangay',),
    'interventions.FisherfolkBeneficiaryConfirmationRequest': ('beneficiary_record__fisherfolk__barangay',),
}


def limit_of(user):
    """None when this account is not limited; otherwise the barangays it is limited to (possibly none at all)."""
    if not getattr(settings, 'FOCAL_SCOPE_ENABLED', False):
        return None
    if user is None or not getattr(user, 'is_authenticated', False) or user.role != 'EVALUATOR':
        return None
    return list(user.barangays or [])


def scoped(queryset, user):
    """`queryset` narrowed to what this account may see."""
    limit = limit_of(user)
    if limit is None:
        return queryset
    paths = PATHS[queryset.model._meta.label]
    if not limit:
        return queryset.none()
    match = Q(pk__in=[])
    for path in paths:
        lookup, conditions = (path, {}) if isinstance(path, str) else path
        if lookup is None:
            match |= Q(**conditions)
        else:
            match |= Q(**{f'{lookup}__in': limit}, **conditions)
    return queryset.filter(match)


def scoped_or_404(model_or_queryset, user, **lookup):
    """get_object_or_404 within what this account may see: a record outside it is simply not found."""
    queryset = model_or_queryset if hasattr(model_or_queryset, 'filter') else model_or_queryset.objects.all()
    return get_object_or_404(scoped(queryset, user), **lookup)


def require_in_scope(user, *barangays):
    """Refuse a change that names a barangay this account is not assigned."""
    limit = limit_of(user)
    if limit is None:
        return
    if any(barangay not in limit for barangay in barangays):
        raise PermissionDenied(OUTSIDE_MESSAGE)


def is_outside(user, barangay):
    """True when this account is limited and the barangay is not one of its own (for refusing one row of a file or one entry of a list)."""
    limit = limit_of(user)
    return limit is not None and barangay not in limit
