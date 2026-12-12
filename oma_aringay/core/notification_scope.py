"""The Focal Person barangay limit for notifications: they are told only about records of their assigned barangays.

A notification points at its record with `record_type` and `record_id`; RECORDS says which kind of record each type means. A type that is not
listed points at no one's record (or goes only to citizens or the Admin) and is left as it is."""
import logging

from django.apps import apps
from django.db.models import Q

from .barangay_scope import limit_of, scoped

logger = logging.getLogger(__name__)

_CYCLE = 'monitoring.AquacultureProductionCycle'
_CROP_CONFIRMATION = 'interventions.BeneficiaryConfirmationRequest'
_FISH_CONFIRMATION = 'interventions.FisherfolkBeneficiaryConfirmationRequest'

RECORDS = {
    'FARMER': 'farmers.Farmer',
    'FISHERFOLK': 'fisheries.Fisherfolk',
    'FARMERS_ORG': 'associations.FarmersOrganization',
    'FISHERFOLK_ORG': 'associations.FisherfolkOrganization',
    'crop': 'production.CropMonitoringRecord',
    'stocking': 'fisheries.StockingRecord',
    'fisherfolk_disaster': 'fisheries.Fisherfolk',                   # its record_id is the fisherfolk
    'fisheries_disaster_report': 'fisheries.FisheriesDisasterReport',
    'fisheries_cycle_started': _CYCLE,
    'fisheries_force_harvest': _CYCLE,
    'beneficiary': 'interventions.BeneficiaryRecord',
    'ff_beneficiary': 'interventions.FisherfolkBeneficiaryRecord',
    # older notices about confirmations, which are still in people's lists
    'beneficiary_obo': _CROP_CONFIRMATION,
    'beneficiary_obo_confirmed': _CROP_CONFIRMATION,
    'ff_beneficiary_obo': _FISH_CONFIRMATION,
    'ff_beneficiary_obo_confirmed': _FISH_CONFIRMATION,
}


def _visible(label, user):
    model = apps.get_model(label)
    # all_objects also has the removed entries: a notice about one is still about that person
    return scoped(getattr(model, 'all_objects', model._default_manager).all(), user).values('pk')


def theirs_only(queryset, user):
    """A notification list without those about records outside this account's barangays."""
    if limit_of(user) is None:
        return queryset
    for record_type, label in RECORDS.items():
        queryset = queryset.exclude(Q(record_type=record_type) & ~Q(record_id__in=_visible(label, user)))
    return queryset


def _may_be_told(notification):
    label = RECORDS.get(notification.record_type)
    if label is None or notification.record_id is None or limit_of(notification.recipient) is None:
        return True
    try:
        return _visible(label, notification.recipient).filter(pk=notification.record_id).exists()
    except Exception:   # told nothing rather than something of another barangay; the save being reported is never affected
        logger.exception('Barangay check of a notification failed: record=%s:%s', notification.record_type, notification.record_id)
        return False


def for_their_barangays(notifications):
    """The notifications about to be saved, without those a Focal Person would get about another barangay."""
    return [n for n in notifications if _may_be_told(n)]
