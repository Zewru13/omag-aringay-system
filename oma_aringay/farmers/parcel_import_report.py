"""GET /api/farmers/parcel-imports/<batch_id>/          who added one parcel import, and what it added
GET /api/farmers/parcel-imports/<batch_id>/report/  the same as a report (?format=pdf)

Built from the import's own record (core.ImportBatch), so it covers the same imports as the undo list: staff only, the last 30 days,
and a Focal Person limited to barangays sees only the imports they ran. A record removed since (by an undo or by hand) keeps no details,
so it is only counted. Read only."""
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsAdminOrEvaluator
from core.import_batch_views import recent_batches
from core.models import ImportBatchItem
from reports.documents import make_document, respond

from .models import FarmCrop, FarmParcel
from .parcel_overview import _listed_crop, _name_of

PARCEL, CROP = FarmParcel._meta.label_lower, FarmCrop._meta.label_lower


def _created(batches):
    return ImportBatchItem.objects.filter(batch__in=batches, action=ImportBatchItem.Action.CREATE)


def farmer_names(batches):
    """{batch id: names of the farmers it added parcels for, in the order of the file}."""
    items = list(_created(batches).filter(model_label=PARCEL).order_by('id').values_list('batch_id', 'object_id'))
    parcels = FarmParcel.objects.select_related('farmer').in_bulk([object_id for _, object_id in items])
    names = {}
    for batch_id, object_id in items:
        if object_id in parcels:
            names.setdefault(batch_id, {})[parcels[object_id].farmer.full_name] = None
    return {batch_id: list(found) for batch_id, found in names.items()}


def item_farmers(batch):
    """{item id: name of the farmer whose parcel or crop it is}, for the undo list. Items already removed are left out."""
    items = list(_created([batch]).filter(model_label__in=(PARCEL, CROP)).values_list('id', 'model_label', 'object_id'))
    parcels = FarmParcel.objects.select_related('farmer').in_bulk([pk for _, label, pk in items if label == PARCEL])
    crops = FarmCrop.objects.select_related('farm_parcel__farmer').in_bulk([pk for _, label, pk in items if label == CROP])
    owners = {PARCEL: {pk: p.farmer for pk, p in parcels.items()}, CROP: {pk: c.farm_parcel.farmer for pk, c in crops.items()}}
    return {item_id: owners[label][pk].full_name for item_id, label, pk in items if pk in owners[label]}


def _row(parcel, crop):
    return {'farmer': parcel.farmer.full_name, 'rsbsa': parcel.farmer.rsbsa_number, 'parcel_number': parcel.parcel_number,
            'barangay': parcel.barangay, 'area_hectares': str(parcel.area_hectares), 'crop': _listed_crop(crop)['name'] if crop else ''}


def _rows(batch):
    """(one row per crop the import added, plus one per added parcel without any; how many added records are gone)."""
    ids = {PARCEL: [], CROP: []}
    for label, object_id in _created([batch]).filter(model_label__in=(PARCEL, CROP)).order_by('id').values_list('model_label', 'object_id'):
        ids[label].append(object_id)
    parcels = FarmParcel.objects.select_related('farmer').in_bulk(ids[PARCEL])
    crops = FarmCrop.objects.select_related('farm_parcel__farmer').in_bulk(ids[CROP])
    gone = len(ids[PARCEL]) - len(parcels) + len(ids[CROP]) - len(crops)
    by_parcel = {parcels[pk].pk: (parcels[pk], []) for pk in ids[PARCEL] if pk in parcels}
    for pk in ids[CROP]:
        if pk in crops:
            parcel = crops[pk].farm_parcel
            by_parcel.setdefault(parcel.pk, (parcel, []))[1].append(crops[pk])
    return [_row(parcel, crop) for parcel, found in by_parcel.values() for crop in (found or [None])], gone


def detail(batch):
    rows, gone = _rows(batch)
    user = batch.performed_by
    return {'id': str(batch.pk), 'created_at': batch.created_at.isoformat(), 'uploaded_by': _name_of(user),
            'role': user.get_role_display() if user else '', 'file_name': batch.label, 'row_count': batch.row_count,
            'undone': batch.undone_at is not None, 'gone': gone, 'rows': rows}


def report_document(data, when):
    who = f'{data["uploaded_by"]} ({data["role"]})' if data['uploaded_by'] else 'Not recorded'
    sections = [
        {'title': 'Import', 'pairs': [['Uploaded by', who], ['Date and Time', f'{when:%Y-%m-%d %I:%M %p}'],
                                      ['File', data['file_name']], ['Status', 'Undone' if data['undone'] else 'Not undone']]},
        {'title': 'Added by This Import', 'headers': ['Farmer', 'RSBSA No.', 'Parcel No.', 'Barangay', 'Area (ha)', 'Crop'],
         'rows': [[r['farmer'], r['rsbsa'], r['parcel_number'] or '—', r['barangay'], r['area_hectares'], r['crop'] or '—']
                  for r in data['rows']],
         'empty': 'Everything this import added has since been removed.'},
    ]
    return make_document('Parcel Import', data['file_name'] or 'Parcel import',
                         [['Records Added', data['row_count']], ['Removed Since', data['gone']]], sections)


class _ImportView(APIView):
    permission_classes = [IsAuthenticated, IsAdminOrEvaluator]

    def batch(self):
        return get_object_or_404(recent_batches(self.request.user).filter(import_type='farm_parcels'), pk=self.kwargs['batch_id'])


class ParcelImportDetailView(_ImportView):
    def get(self, request, batch_id):
        return Response(detail(self.batch()))


class ParcelImportReportView(_ImportView):
    def get(self, request, batch_id):
        batch = self.batch()
        when = timezone.localtime(batch.created_at)
        return respond(report_document(detail(batch), when), request, f'parcel_import_{when:%Y%m%d}')
