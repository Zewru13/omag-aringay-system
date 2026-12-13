"""What a distribution adds to the Assistance Settings lists when it is saved: the distribution place typed under "Other", the assistance type typed under "Other" (an added type of that
domain) and the type of item typed under "Other" (a name in the Seeds / Fertilizer / Equipment / Training / Feed / Fishing Gear / Fingerlings
list). Only an Admin or Focal Person adds to the lists; an organization account's distribution is saved with the name it typed and the lists
stay as they are. A name already in a list (ignoring capitals, spaces and punctuation) is never added twice."""
from django.db import IntegrityError, transaction
from rest_framework.exceptions import ValidationError

from core.remembered_choices import remember_agencies
from core.uniqueness import clashing_name, tidy_name

from .models import AssistanceCustomType, AssistanceOption, AssistancePlace
from .serializers import canonical_type, is_new_type_request
from .types import BUILT_IN, ITEM_FIELDS

STAFF_ROLES = ('ADMIN', 'EVALUATOR')


def remember_new_choices(domain, user, data):
    """Add the new names of one saved distribution (`data`: the request or its validated data) to the lists of `domain`."""
    if getattr(user, 'role', None) not in STAFF_ROLES:
        return
    remember_agencies(data.get('source_agencies'), user)
    place = tidy_name(data.get('distribution_place'))   # a place typed under Other (the dropdown only offers the listed ones)
    if place and len(place) <= 200:
        _add(AssistancePlace, AssistancePlace.objects.all(), place)
    typed = tidy_name(data.get('assistance_type'))
    if not typed:
        return
    try:
        name = canonical_type(typed, domain, allow_new=is_new_type_request(data))
    except ValidationError:
        return
    if name not in BUILT_IN[domain]:
        _add(AssistanceCustomType, AssistanceCustomType.objects.filter(domain=domain), name, domain=domain)
    spec = ITEM_FIELDS[domain].get(name)
    if spec:
        field, kind = spec
        item = tidy_name(data.get(field))
        if item and len(item) <= 150:
            _add(AssistanceOption, AssistanceOption.objects.filter(domain=domain, kind=kind), item, domain=domain, kind=kind)


def _add(model, existing, name, **where):
    if clashing_name(existing, 'name', name):
        return
    try:
        with transaction.atomic():
            model.objects.create(name=name, **where)
    except IntegrityError:
        pass   # added by someone else a moment ago
