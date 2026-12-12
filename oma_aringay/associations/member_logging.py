"""Which members a cooperative works for: every CURRENT member (an ended membership does not count), whether or not they have an account of
their own. This is worked out again for every request, so leaving the cooperative ends it at once.

The endpoints here let it log crop and pond/cage activities and report disasters for many members or one; everything else a member does on their
crops or ponds it does by acting for that member (associations.acting).

A caller that is not a cooperative of the right kind gets an EMPTY set, never "everything": see accounts.permissions.scope_to_farmer
and scope_to_fisherfolk, which must not be used for a cooperative (the fisheries one filters nothing for it).
"""
from accounts.permissions import IsStaffOrOwnRecordCitizen

from .models import FarmersOrganizationMember, FisherfolkOrganizationMember

# the member's kind of record -> (the cooperative account that may act for them, the membership table, its person column)
KINDS = {
    'FARMER': ('FARMERS_ORG', FarmersOrganizationMember, 'farmer_id'),
    'FISHERFOLK': ('FISHERFOLK_ORG', FisherfolkOrganizationMember, 'fisherfolk_id'),
}


def is_cooperative_for(user, person_type):
    """A signed-in cooperative account whose members are of this kind ('FARMER' or 'FISHERFOLK')."""
    return bool(
        user and user.is_authenticated and user.role == 'CITIZEN'
        and user.linked_record_type == KINDS[person_type][0] and user.linked_record_id is not None
    )


def loggable_member_ids(user, person_type):
    """The ids of the farmers / fisherfolk this cooperative account may work for: its current members."""
    if not is_cooperative_for(user, person_type):
        return set()
    _account_type, membership, column = KINDS[person_type]
    return set(membership.objects.filter(organization_id=user.linked_record_id, is_active=True).values_list(column, flat=True))


class IsStaffOwnRecordOrCooperative(IsStaffOrOwnRecordCitizen):
    """IsStaffOrOwnRecordCitizen, which also lets a cooperative of the view's kind (`owner_record_type`) as far as the view. The view must then
    refuse a person who is not in loggable_member_ids: this class does not check whose record it is."""

    def has_permission(self, request, view):
        kind = getattr(view, 'owner_record_type', None)
        if kind in KINDS and is_cooperative_for(request.user, kind):
            return True
        return super().has_permission(request, view)
