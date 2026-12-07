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

# How each kind of record is tied to a barangay: the ORM lookups, any of which may match. A kind that is not listed cannot be narrowed, and asking
# is an error (KeyError) so that nothing is ever shown unfiltered by accident.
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
    match = Q()
    for path in paths:
        match |= Q(**{f'{path}__in': limit})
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
