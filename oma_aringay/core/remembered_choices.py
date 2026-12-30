"""A name typed under "Other" that joins its dropdown's list when an Admin or Focal Person saves the record.

The farm type, registration agency and the two disaster types keep their added names in core.RememberedChoice. Equipment goes to the
Equipment Types of Crop or Fisheries Settings, and a source agency to the Source Agencies (both in the interventions app). A farmer's,
fisherfolk's or cooperative's typed name stays on their record only. Names are the same when they differ only in capitals, spaces or
punctuation (core.uniqueness); the listed spelling is then the one kept. (Seed source and variety: production.remembered_choices.)"""
from django.db import IntegrityError, transaction

from core.uniqueness import clashing_name, tidy_name
from production.naming import normalize_name

from .models import RememberedChoice

STAFF_ROLES = ('ADMIN', 'EVALUATOR')
# typed to say there is nothing to name; never worth listing
NOT_A_NAME = {'other', 'others', 'na', 'none', 'nil'}
EQUIPMENT_LISTS = {'crop_equipment': 'crop', 'fisheries_equipment': 'fisheries'}
# Lists that already live in Settings: a typed name becomes a row there, so the dropdown (which reads that list) offers it from then on.
# key -> (app, model, extra fields of the new row, longest name)
MODEL_LISTS = {
    'crop_activity': ('production', 'ActivityType', {}, 150),
    'crop_fertilizer': ('production', 'CropInputType', {'input_type': 'Fertilizer'}, 100),
    'fish_activity': ('fisheries', 'FisheriesActivityType', {}, 150),
    'seed_source': ('production', 'SeedSource', {}, 150),
    'distribution_place': ('interventions', 'AssistancePlace', {}, 200),
    'source_agency': ('interventions', 'AssistanceAgency', {}, 150),
}
NAME_LENGTH = RememberedChoice._meta.get_field('name').max_length


# The names the dropdowns of these kinds always offer (the screens' own lists), so a typed name that is already one of them is not added again.
BUILT_IN_NAMES = {
    'land_status': ('Owner', 'Lessee', 'Tenant'),
    'fishing_ground': (
        'Beach', 'Municipal Waters', 'Coastal Waters', 'Nearshore Waters', 'Offshore Waters', 'Open Sea', 'River', 'Lake', 'Fishpond',
        'Fish Cage Area', 'Fish Pen Area', 'Mangrove Area', 'Estuary', 'Brackish Water', 'Freshwater Area', 'Irrigation Canal', 'Reservoir',
    ),
    'fishing_gear': (
        'Hook and Line', 'Gill Net', 'Cast Net', 'Fish Trap', 'Crab Trap', 'Spear Fishing', 'Long Line', 'Seine Net', 'Lift Net', 'Handline',
        'Multiple Hook and Line', 'Net',
    ),
    'catch_species': (
        'Bangus', 'Tilapia', 'Galunggong', 'Tamban', 'Tulingan', 'Maya-maya', 'Lapu-lapu', 'Dalagang Bukid', 'Alumahan', 'Bisugo', 'Hito', 'Dalag',
        'Hipon', 'Alimango', 'Tahong', 'Talaba', 'Squid',
    ),
    'health_observation': (
        'Fish Mortality', 'Bacterial Infection', 'Fungal Infection', 'Fin Rot', 'Gill Disease', 'White Spot (Ich)', 'Parasites',
        'Poor Water Quality', 'Low Dissolved Oxygen', 'Weak Swimming', 'Feeding Issue', 'Injury', 'Predator Attack',
    ),
    'end_term_reason': ('Migrated', 'Transferred Registration'),
    'water_source': ('River', 'Spring', 'Rain-fed', 'Deep Well'),
    'culture_phase': ('Nursery Phase', 'Stocking Phase', 'Grow-out Phase', 'Harvest Phase', 'Post-Harvest Phase'),
    'disaster_equipment': (
        'Fishpond Dike', 'Pond Gate', 'Pond Inlet / Outlet Pipe', 'Water Pump', 'Paddlewheel Aerator', 'Air Pump / Blower', 'Aeration Diffuser / Air Stone',
        'Fish Cage', 'Cage Net', 'Cage Frame / Floats', 'Mooring / Anchor', 'Fish Pen', 'Hapa Net', 'Feeding Platform', 'Feeding Tray',
        'Feed Storage Container', 'Scoop / Handling Net', 'Water Quality Testing Kit', 'Dissolved Oxygen Meter', 'pH Meter', 'Salinity Meter',
        'Weighing Scale', 'Generator', 'Electrical Control Panel', 'Feeds', 'Fingerlings',
    ),
    # Every feed the Feeding Log offers or suggests by itself (monitoring/cycleLogForms.js, AquacultureCycleDetailModal.jsx); the Feed Types
    # of Fisheries Settings are added to these when asked for (built_in).
    'feed_name': (
        'Starter/Fingerling Feed', 'Grower Feed', 'Production Feed', 'Finisher Feed', 'Natural Pond Food', 'Others',
        'Formulated Crumble', 'Formulated Pellet',
        'Rice Bran', 'Cooked Broken Rice', 'Trash Fish', 'Chopped/Blanched Chicken Entrails + Rice Bran', 'Stale Bread/Bakery Waste',
        'Corn Bran', 'Natural Pond Food/Algae', 'Plant/Leaf Meal', 'Custom Feed',
    ),
}


def built_in(kind):
    """The names a dropdown always offers, read from the models' own lists."""
    from associations.models import FarmersOrganization, FisherfolkOrganization
    from farmers.models import FarmParcel
    from fisheries.models import FisheriesDisasterReport
    from production.models import CropDisasterReport
    if kind == 'feed_name':   # a Feed Type of Fisheries Settings is already one of the Feeding Log's own choices
        from fisheries.models import FeedType
        return list(BUILT_IN_NAMES[kind]) + list(FeedType.objects.values_list('name', flat=True))
    if kind in BUILT_IN_NAMES:
        return list(BUILT_IN_NAMES[kind])
    if kind == 'pond_location':   # the barangays are the dropdown's own choices; a place typed under Other is what is remembered
        from core.constants import BARANGAY_CHOICES
        return [value for value, _ in BARANGAY_CHOICES]
    choices = {
        'farm_type': FarmParcel.FARM_TYPE_CHOICES,
        'registration_agency': FarmersOrganization.REGISTRATION_AGENCY_CHOICES + FisherfolkOrganization.REGISTRATION_AGENCY_CHOICES,
        'crop_disaster': CropDisasterReport.DISASTER_TYPE_CHOICES,
        'fisheries_disaster': FisheriesDisasterReport.DISASTER_TYPE_CHOICES,
    }[kind]
    return list(dict.fromkeys(value for value, _ in choices if value != 'Other'))


def listed_spelling(kind, name):
    """`name` tidied, spelled as the built-in or listed name it is the same as."""
    name = tidy_name(name)
    key = normalize_name(name)
    if not key:
        return name
    known = built_in(kind) + list(RememberedChoice.objects.filter(kind=kind).values_list('name', flat=True))
    return next((other for other in known if normalize_name(other) == key), name)


def remember(key, name, user):
    """Add `name` to the list `key` (a RememberedChoice kind, one of EQUIPMENT_LISTS or one of MODEL_LISTS) if `user` is staff and it is a new name."""
    name = tidy_name(name)
    bare = normalize_name(name)
    if getattr(user, 'role', None) not in STAFF_ROLES or not bare or bare in NOT_A_NAME:
        return
    if key in EQUIPMENT_LISTS:
        from interventions.models import AssistanceOption
        domain = EQUIPMENT_LISTS[key]
        existing = AssistanceOption.objects.filter(domain=domain, kind='equipment')
        # An empty list means the dropdowns offer the built-in names; one added name would replace them all.
        if len(name) <= 150 and existing.exists():
            _add(AssistanceOption, existing, name, domain=domain, kind='equipment')
        return
    if key in MODEL_LISTS:
        from django.apps import apps
        app, model_name, where, longest = MODEL_LISTS[key]
        model = apps.get_model(app, model_name)
        if len(name) <= longest:
            _add(model, model.objects.all(), name, **where)
        return
    if len(name) <= NAME_LENGTH and not any(normalize_name(other) == bare for other in built_in(key)):
        _add(RememberedChoice, RememberedChoice.objects.filter(kind=key), name, kind=key)


class ChoiceRefused(Exception):
    """The name cannot join the list; the text says why."""


def add_choice(key, name):
    """"+ Add" of a dropdown: puts `name` in the list `key` (a RememberedChoice kind or one of MODEL_LISTS) at once. Returns the spelling
    the list has and whether it is new. Raises KeyError for a list that does not exist and ChoiceRefused for a name it cannot take."""
    if key in MODEL_LISTS:
        from django.apps import apps
        app, model_name, where, longest = MODEL_LISTS[key]
        model = apps.get_model(app, model_name)
        listed, fixed = model.objects.all(), []
    else:
        if key not in dict(RememberedChoice.KINDS):
            raise KeyError(key)
        model, where, longest = RememberedChoice, {'kind': key}, NAME_LENGTH
        listed, fixed = RememberedChoice.objects.filter(kind=key), built_in(key)
    name = tidy_name(name)
    bare = normalize_name(name)
    if not bare:
        raise ChoiceRefused('Enter a name.')
    if bare in NOT_A_NAME:
        raise ChoiceRefused('Enter the name itself.')
    if len(name) > longest:
        raise ChoiceRefused(f'The name can be at most {longest} characters.')
    known = next((other for other in fixed if normalize_name(other) == bare), None) or clashing_name(listed, 'name', name)
    if known:
        return known, False
    _add(model, listed, name, **where)
    return name, True


def remember_agencies(names, user):
    """The source agencies of a saved assistance record join the Source Agencies list."""
    if getattr(user, 'role', None) not in STAFF_ROLES or not isinstance(names, (list, tuple)):
        return
    from interventions.models import AssistanceAgency
    for name in map(tidy_name, names):
        bare = normalize_name(name)
        if bare and bare not in NOT_A_NAME and len(name) <= 150:
            _add(AssistanceAgency, AssistanceAgency.objects.all(), name)


def _add(model, existing, name, **where):
    if clashing_name(existing, 'name', name):
        return
    try:
        with transaction.atomic():
            model.objects.create(name=name, **where)
    except IntegrityError:
        pass   # added by someone else a moment ago


class RemembersTypedNames:
    """For a ModelSerializer: after a save, `typed_names(record)` ({list: name}) join their lists. On an edit only a name that differs
    from the record's earlier one is added, so a name an Admin deleted does not come back with an unrelated change."""

    def typed_names(self, record):
        """{list: name} (or {list: [names]} when one field holds several, such as a damaged-equipment text)."""
        raise NotImplementedError

    def save(self, **kwargs):
        before = {key: _names(value) for key, value in self.typed_names(self.instance).items()} if self.instance is not None else {}
        record = super().save(**kwargs)
        user = getattr(self.context.get('request'), 'user', None)
        for key, value in self.typed_names(record).items():
            earlier = {normalize_name(n) for n in before.get(key, [])}
            for name in _names(value):
                if normalize_name(name) not in earlier:
                    remember(key, name, user)
        return record


def _names(value):
    """One name or a list of names as a list of non-empty names."""
    return [n for n in ([value] if isinstance(value, str) or value is None else list(value)) if n and str(n).strip()]


def split_names(text):
    """The comma-separated names of a text field ("Fish Cage, Weighing Scale, Hand Net")."""
    return [part.strip() for part in str(text or '').split(',') if part.strip()]
