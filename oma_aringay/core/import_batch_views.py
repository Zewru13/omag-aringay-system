"""Endpoints behind every "Undo a recent import" panel. Admin and Evaluator only.

  GET  /api/imports/batches/?type=<key>        recent batches of one import type (last 30 days, newest first)
  GET  /api/imports/batches/<id>/undo-plan/    what an undo would do right now (writes nothing)
  POST /api/imports/batches/<id>/undo/         {"item_ids": [...]} undo those items (at most 100 per call)

A bulk undo is where the security key will be asked for once that rule is switched on: `_before_undo` is that hook."""
from datetime import timedelta

from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsAdminOrEvaluator
from core.barangay_scope import limit_of
from core.import_batches import IMPORT_TYPES
from core.import_undo import build_plan, execute_items
from core.models import ImportBatch

WINDOW_DAYS = 30
MAX_ITEMS_PER_CALL = 100


def _before_undo(request):
    """Placeholder for the planned security-key check on bulk operations (docs/superpowers/plans/2026-10-19-security-key.md)."""


class _StaffView(APIView):
    permission_classes = [IsAuthenticated, IsAdminOrEvaluator]


def _batches(user):
    """Every batch; for a Focal Person limited to barangays, only the imports they ran themselves."""
    return ImportBatch.objects.all() if limit_of(user) is None else ImportBatch.objects.filter(performed_by=user)


def recent_batches(user):
    """What the list shows: the batches of `_batches` from the last WINDOW_DAYS."""
    return _batches(user).filter(created_at__gte=timezone.now() - timedelta(days=WINDOW_DAYS))


class ImportBatchListView(_StaffView):
    def get(self, request):
        import_type = request.query_params.get('type', '')
        if import_type not in IMPORT_TYPES:
            return Response({'detail': 'Say which import to list (type=...).'}, status=400)
        batches = list(recent_batches(request.user).filter(import_type=import_type).select_related('performed_by'))
        # Parcel imports say whose parcels they added, so one can be told from another. Imported here: the farmers app builds on this one.
        farmers = {}
        if import_type == 'farm_parcels':
            from farmers.parcel_import_report import farmer_names
            farmers = farmer_names(batches)
        return Response({'batches': [{
            'id': str(b.id),
            'import_type': b.import_type,
            'label': b.label,
            'performed_by_name': (b.performed_by.full_name or b.performed_by.email or b.performed_by.username) if b.performed_by else '',
            'created_at': b.created_at.isoformat(),
            'row_count': b.row_count,
            'farmers': farmers.get(b.id, []),
            'undone': b.undone_at is not None,
        } for b in batches]})


class ImportBatchPlanView(_StaffView):
    def get(self, request, batch_id):
        batch = get_object_or_404(_batches(request.user), pk=batch_id)
        names = {}
        if batch.import_type == 'farm_parcels':   # "RSBSA - Parcel N" alone does not say whose it is
            from farmers.parcel_import_report import item_farmers
            names = item_farmers(batch)
        items = [{'item_id': p.item_id, 'label': f'{names[p.item_id]} — {p.label}' if p.item_id in names else p.label,
                  'can_undo': p.can_undo, 'reason': p.reason} for p in build_plan(batch)]
        return Response({
            'items': items,
            'can_undo': sum(1 for i in items if i['can_undo']),
            'kept': sum(1 for i in items if not i['can_undo']),
        })


class ImportBatchUndoView(_StaffView):
    def post(self, request, batch_id):
        batch = get_object_or_404(_batches(request.user), pk=batch_id)
        ids = request.data.get('item_ids')
        if (not isinstance(ids, list) or not ids or len(ids) > MAX_ITEMS_PER_CALL
                or not all(isinstance(i, int) and not isinstance(i, bool) for i in ids)):
            return Response({'detail': f'Send between 1 and {MAX_ITEMS_PER_CALL} item ids as whole numbers.'}, status=400)
        _before_undo(request)
        return Response({'results': execute_items(batch, ids, request.user)})
