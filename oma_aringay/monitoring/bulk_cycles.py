"""Start Production Cycle for SEVERAL fisherfolk at once (the Admin and the Focal Person).

    POST /api/monitoring/aquaculture-cycles/bulk-start/
        { cycles: [ { ...exactly what the single Start Production Cycle form sends, with its `fisherfolk`... }, ... ] }

Each item is one fisherfolk's own production cycle: it is checked and saved by the same serializer as the single form (their cooperative,
culture phase, species, system, water source, fingerling source, pond location, dates, ownership, ponds/cages and PCIC box), so the rules cannot
drift apart, and nothing of one fisherfolk is ever put into another's cycle. The whole batch is saved in ONE transaction: when any cycle is
refused, none is saved, and the answer names every fisherfolk whose form needs fixing:

    201 { created: n, cycles: [ ...the saved cycles, in the order sent, each with its `stocking_record_id` for the PCIC document... ] }
    400 { detail: "Fisherfolk 2 (Ben Reyes): water source: This field is required.",
          errors: [ { index: 1, fisherfolk: <id>, errors: { ...the serializer's own errors... } } ] }

A fisherfolk can be listed only once. At most 100 at a time. Fisherfolk accounts keep the single form (POST /aquaculture-cycles/), which this does
not touch. The PCIC documents are uploaded afterwards, cycle by cycle, with the existing stocking PCIC endpoint.
"""
from django.db import transaction
from rest_framework import status as drf_status
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsAdminOrEvaluator
from fisheries.models import Fisherfolk
from fisheries.notifications import queue_cycle_started

from .bulk_logs import _message
from .serializers import AquacultureProductionCycleSerializer

MAX_CYCLES = 100


def _describe(errors):
    """The first problem as one sentence that says which field it is about."""
    if isinstance(errors, dict) and errors:
        field, value = next(iter(errors.items()))
        text = _message(value)
        return text if field in ('non_field_errors', 'detail') else f"{str(field).replace('_', ' ')}: {text}"
    return _message(errors)


def _id_of(value):
    try:
        return int(value)
    except (TypeError, ValueError):
        return None


class AquacultureBulkStartView(APIView):
    permission_classes = [IsAuthenticated, IsAdminOrEvaluator]

    def post(self, request):
        items = request.data.get('cycles') if hasattr(request.data, 'get') else None
        if not isinstance(items, list) or not items:
            raise ValidationError({'cycles': 'Choose at least one fisherfolk.'})
        if len(items) > MAX_CYCLES:
            raise ValidationError({'cycles': f'At most {MAX_CYCLES} fisherfolk can be started at once.'})
        if not all(isinstance(i, dict) for i in items):
            raise ValidationError({'cycles': 'Each fisherfolk needs a production cycle form.'})
        ids = [_id_of(i.get('fisherfolk')) for i in items]
        named = [i for i in ids if i is not None]
        if len(set(named)) != len(named):
            raise ValidationError({'cycles': 'The same fisherfolk is listed twice. Each fisherfolk gets one production cycle here.'})

        people = Fisherfolk.objects.in_bulk(named)
        validated, errors = [], []
        for index, (item, fisherfolk_id) in enumerate(zip(items, ids)):
            serializer = AquacultureProductionCycleSerializer(data=item, context={'request': request})
            if serializer.is_valid():
                validated.append(serializer)
            else:
                person = people.get(fisherfolk_id)
                errors.append({'index': index, 'fisherfolk': item.get('fisherfolk'), 'name': person.full_name if person else '', 'errors': serializer.errors})
        if errors:
            first = errors[0]
            who = f"Fisherfolk {first['index'] + 1} ({first['name']})" if first['name'] else f"Fisherfolk {first['index'] + 1}"
            return Response(
                {'detail': f"{who}: {_describe(first['errors'])}", 'errors': [{k: v for k, v in e.items() if k != 'name'} for e in errors]},
                status=drf_status.HTTP_400_BAD_REQUEST,
            )

        # One transaction: a cycle that cannot be saved takes the others back with it. The "cycle started" notices go out when it commits.
        with transaction.atomic():
            for serializer in validated:
                cycle = serializer.save(recorded_by=request.user)
                queue_cycle_started(cycle, request.user)
        return Response({'created': len(validated), 'cycles': [s.data for s in validated]}, status=drf_status.HTTP_201_CREATED)
