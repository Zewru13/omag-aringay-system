from django.urls import path

from fisheries.views import DisasterEligibilityView, GeneralDisasterReportDetailView, GeneralDisasterReportListCreateView

from .bulk_cycles import AquacultureBulkStartView
from .bulk_logs import AquacultureBulkFeedingView, AquacultureBulkHealthView, MemberCycleListView
from .views import (
    AquacultureFeedingLogDeleteView,
    AquacultureFeedingLogListCreateView,
    AquacultureHealthLogDeleteView,
    AquacultureHealthLogListCreateView,
    AquacultureProductionCycleDetailView,
    AquacultureProductionCycleListCreateView,
    AquacultureUnitDetailView,
    AquacultureUnitPcicFormView,
    EstimateHarvestView,
    FeedingRecommendationView,
    StockingCheckView,
    FarmVisitDetailView,
    FarmVisitListCreateView,
    FisheryInputLogDeleteView,
    FisheryInputLogListCreateView,
)

urlpatterns = [
    path('farm-visits/', FarmVisitListCreateView.as_view(), name='farm-visit-list-create'),
    path('farm-visits/<int:pk>/', FarmVisitDetailView.as_view(), name='farm-visit-detail'),
    # Aquaculture Production Cycle — RESTORED from commit 4da000a0 (same paths the frontend already calls)
    path('aquaculture-cycles/', AquacultureProductionCycleListCreateView.as_view(), name='aquaculture-cycle-list'),
    path('aquaculture-cycles/estimate-harvest/', EstimateHarvestView.as_view(), name='aquaculture-cycle-estimate-harvest'),
    path('aquaculture-cycles/stocking-check/', StockingCheckView.as_view(), name='aquaculture-stocking-check'),
    path('aquaculture-cycles/<int:cycle_id>/feeding-recommendation/', FeedingRecommendationView.as_view(), name='aquaculture-feeding-recommendation'),
    # Start Production Cycle for several fisherfolk at once, all or nothing (monitoring/bulk_cycles.py)
    path('aquaculture-cycles/bulk-start/', AquacultureBulkStartView.as_view(), name='aquaculture-bulk-start'),
    path('aquaculture-cycles/<int:pk>/', AquacultureProductionCycleDetailView.as_view(), name='aquaculture-cycle-detail'),
    path('aquaculture-units/<int:pk>/', AquacultureUnitDetailView.as_view(), name='aquaculture-unit-detail'),
    path('aquaculture-units/<int:pk>/pcic-form/', AquacultureUnitPcicFormView.as_view(), name='aquaculture-unit-pcic-form'),
    # One feeding / health log on the ponds and cages of several cycles at once (monitoring/bulk_logs.py)
    path('aquaculture-cycles/bulk-feeding/', AquacultureBulkFeedingView.as_view(), name='aquaculture-bulk-feeding'),
    path('aquaculture-cycles/bulk-health/', AquacultureBulkHealthView.as_view(), name='aquaculture-bulk-health'),
    path('aquaculture-cycles/member-cycles/', MemberCycleListView.as_view(), name='aquaculture-member-cycles'),
    path('aquaculture-cycles/<int:cycle_id>/feeding/', AquacultureFeedingLogListCreateView.as_view(), name='aquaculture-feeding-list'),
    path('aquaculture-cycles/feeding/<int:pk>/', AquacultureFeedingLogDeleteView.as_view(), name='aquaculture-feeding-delete'),
    path('aquaculture-cycles/<int:cycle_id>/health/', AquacultureHealthLogListCreateView.as_view(), name='aquaculture-health-list'),
    path('aquaculture-cycles/health/<int:pk>/', AquacultureHealthLogDeleteView.as_view(), name='aquaculture-health-delete'),
    path('aquaculture-cycles/<int:cycle_id>/inputs/', FisheryInputLogListCreateView.as_view(), name='aquaculture-inputs-list'),
    path('aquaculture-inputs/<int:pk>/', FisheryInputLogDeleteView.as_view(), name='aquaculture-inputs-delete'),
    # Consolidated onto fisheries.FisheriesDisasterReport — URL path kept
    # stable so the frontend didn't need to change its request paths.
    path('fisherfolk-disasters/', GeneralDisasterReportListCreateView.as_view(), name='fisherfolk-disaster-list'),
    path('fisherfolk-disasters/eligibility/', DisasterEligibilityView.as_view(), name='fisherfolk-disaster-eligibility'),
    path('fisherfolk-disasters/<int:pk>/', GeneralDisasterReportDetailView.as_view(), name='fisherfolk-disaster-detail'),
]
