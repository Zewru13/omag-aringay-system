"""Who holds which barangay for which sector.

A barangay has at most one Farmers and at most one Fisherfolk Focal Person; "Both" takes both places. A person may hold any number of
barangays. An account holds its places while it is active or still waiting to activate by e-mail. An account with no sector yet (made before
there was one) holds none until the Admin sets it.

check_free() is the guarantee: every path that can make a holder calls it inside the transaction that saves, so two saves cannot both
succeed."""
from django.db.models import Q
from rest_framework import serializers

from core.constants import BARANGAY_CHOICES

from .models import User

NEEDS_BARANGAY = 'Choose at least one barangay.'
NEEDS_SECTOR = 'Choose Farmers, Fisherfolk or Both.'
# The places each choice takes.
PLACES = {'FARMERS': ('FARMERS',), 'FISHERFOLK': ('FISHERFOLK',), 'BOTH': ('FARMERS', 'FISHERFOLK'), '': ()}
PLACE_NAMES = {'FARMERS': 'Farmers', 'FISHERFOLK': 'Fisherfolk'}
BARANGAY_NAMES = [name for name, _label in BARANGAY_CHOICES]
STAFF = (User.Roles.ADMIN, User.Roles.EVALUATOR)
# Kept in place of the verification token of an account switched off before it ever activated: its link is dead, and it is not waiting.
LINK_CANCELLED = ''


def name_of(user):
    return user.full_name or user.email or user.username


def is_waiting(user):
    """A Focal Person whose e-mail link has been sent and not clicked yet: it holds its barangays, so the Admin can still edit or
    deactivate it. (Admin accounts hold none and behave as they always have.)"""
    return (user.role == User.Roles.EVALUATOR and not user.is_active and not user.is_email_verified
            and bool(user.email_verification_token))


def is_deactivated(user):
    """Switched off: after it was verified, or before (its link was then cancelled). Only the Admin brings it back.
    (An older account never verified and with no link stored is neither this nor waiting: it behaves as it always has.)"""
    return (user.role in STAFF and not user.is_active
            and (user.is_email_verified or user.email_verification_token == LINK_CANCELLED))


def holding(exclude_id=None):
    """The Focal Persons whose barangays count: active, or waiting to activate."""
    waiting = Q(is_email_verified=False, email_verification_token__isnull=False) & ~Q(email_verification_token=LINK_CANCELLED)
    accounts = User.objects.filter(role=User.Roles.EVALUATOR).filter(Q(is_active=True) | waiting)
    return accounts.exclude(pk=exclude_id) if exclude_id else accounts


def holders(exclude_id=None):
    """{barangay: {'FARMERS': account or None, 'FISHERFOLK': account or None, 'unset': [accounts with no sector]}} for every barangay."""
    found = {name: {'FARMERS': None, 'FISHERFOLK': None, 'unset': []} for name in BARANGAY_NAMES}
    for account in holding(exclude_id).order_by('full_name', 'pk'):
        places = PLACES.get(account.monitoring_sector, ())
        for barangay in account.barangays or []:
            if barangay not in found:
                continue
            if not places:
                found[barangay]['unset'].append(account)
            for place in places:
                found[barangay][place] = found[barangay][place] or account
    return found


def clashes(barangays, sector, exclude_id=None):
    """Why these barangays cannot be given for this sector: one message per taken place ([] when all are free)."""
    taken = holders(exclude_id)
    return [f'{barangay} is already assigned to {name_of(taken[barangay][place])} for {PLACE_NAMES[place]}.'
            for barangay in BARANGAY_NAMES if barangay in (barangays or [])
            for place in PLACES.get(sector, ()) if taken[barangay][place]]


def summary(exclude_id=None):
    """What the barangay picker and the User Management notice are made of.

    barangays       every barangay with its holder for each sector, and the holders with no sector yet (`exclude_id` left out)
    without_sector  the accounts whose sector the Admin still has to choose
    shared          barangays held by several people that are not settled: someone has no sector, or two hold the same one
    waiting         accounts not yet activated that hold barangays (the user list hides them unless its status filter asks)"""
    named = lambda account: name_of(account) if account else None
    rows = [{'name': barangay, 'farmers': named(held['FARMERS']), 'fisherfolk': named(held['FISHERFOLK']),
             'unset': [name_of(a) for a in held['unset']]} for barangay, held in holders(exclude_id).items()]
    accounts = list(holding().order_by('full_name', 'pk'))
    shared = []
    for barangay in BARANGAY_NAMES:
        people = [a for a in accounts if barangay in (a.barangays or [])]
        places = [place for a in people for place in PLACES.get(a.monitoring_sector, ())]
        if len(people) > 1 and (any(not a.monitoring_sector for a in people) or len(places) != len(set(places))):
            shared.append({'name': barangay, 'people': [name_of(a) for a in people]})
    return {'barangays': rows,
            'without_sector': [{'id': a.id, 'full_name': name_of(a)} for a in accounts if not a.monitoring_sector],
            'shared': shared,
            'waiting': [{'id': a.id, 'full_name': name_of(a)} for a in accounts if a.barangays and is_waiting(a)]}


def lock_assignments():
    """Make other assignment saves wait until this transaction ends. They all queue on the same row, the first account."""
    list(User.objects.select_for_update().order_by('pk').values_list('pk', flat=True)[:1])


def check_free(barangays, sector, exclude_id=None):
    """Inside the saving transaction: refuse a barangay someone else holds for the same sector."""
    lock_assignments()
    found = clashes(barangays, sector, exclude_id)
    if found:
        raise serializers.ValidationError({'barangays': found})
