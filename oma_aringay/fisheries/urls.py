from django.urls import path

from .emergency_force_harvest import ForceHarvestCreateView, ForceHarvestDetailView, ForceHarvestEligibleView

from .views import (
    DiseaseTypeDetailView,
    DiseaseTypeListCreateView,
    FeedTypeDetailView,
    FeedTypeListCreateView,
    FeedingGuideCoverageView,
    FeedingGuideDetailView,
    FeedingGuideListCreateView,
    StockingReferenceDetailView,
    StockingReferenceListCreateView,
    FisherfolkListView,
    FisherfolkHarvestComparisonView,
    FisherfolkDetailView,
    FisherfolkDuplicateCheckView,
    FisheriesActivitySuggestionsView,
    FisheriesActivityTypeDetailView,
    FisheriesActivityTypeListCreateView,
    FisheriesBarangaySummaryView,
    FisheriesDisasterReportDocumentView,
    FisheriesDisasterReportListView,
    FisheriesDisasterReportPdfView,
    FisheriesHistoricalTimelineView,
    FisheriesYieldAnalysisView,
    FisheriesYieldAnalysisSummaryView,
    FisheriesForecastOutlookView,
    StockingFormOptionsView,
    FishingTripLogDetailView,
    FishingTripLogListCreateView,
    FishingTripSummaryView,
    PondBulkCreateView,
    PondDetailView,
    PondListCreateView,
    FingerlingSourceDetailView,
    FingerlingSourceListCreateView,
    SpeciesCategoryListCreateView,
    SpeciesCategoryDetailView,
    SpeciesOptionListCreateView,
    SpeciesOptionDetailView,
    SpeciesActivityStageListCreateView,
    SpeciesActivityStageDeleteView,
    StockingFilterOptionsView,
    StockingListView,
    StockingHistoryView,
    StockingDetailView,
    StockingPcicFormView,
    PondPcicFormView,
    StockingActivityLogListCreateView,
    StockingActivityLogDeleteView,
    StockingActivityLogDetailView,
    StockingDisasterReportListCreateView,
    StockingDisasterReportDeleteView,
    StockingHarvestListCreateView,
    StockingHarvestDeleteView,
    StockingHarvestDetailView,
    StockingVarianceDetailsView,
    StockingProductionUnitsView,
    MultiStockDisasterReportCreateView,
    FisheriesDisasterTargetsView, MemberDisasterTargetsView,
    MultiFisherfolkDisasterCreateView,
    TripSpeciesEntryDeleteView,
    TripSpeciesEntryListCreateView,
)


urlpatterns = [
    # ── Fisherfolk ──────────────────────────────────────────────────────────
    path('fisherfolk/harvest-comparison/', FisherfolkHarvestComparisonView.as_view(), name='fisherfolk-harvest-comparison'),
    path('fisherfolk/', FisherfolkListView.as_view(), name='fisherfolk-list'),
    path('fisherfolk/check-duplicate/', FisherfolkDuplicateCheckView.as_view(), name='fisherfolk-check-duplicate'),
    path('fisherfolk/<int:id>/', FisherfolkDetailView.as_view(), name='fisherfolk-detail'),

    # ── Ponds (Batch 3; bulk-create added Batch D) ──────────────────────────────
    path('fisherfolk/<int:fisherfolk_id>/ponds/', PondListCreateView.as_view(), name='fisherfolk-ponds-list-create'),
    path('fisherfolk/<int:fisherfolk_id>/ponds/bulk/', PondBulkCreateView.as_view(), name='fisherfolk-ponds-bulk-create'),
    path('ponds/<int:pk>/', PondDetailView.as_view(), name='pond-detail'),
    path('ponds/<int:pk>/pcic-form/', PondPcicFormView.as_view(), name='pond-pcic-form'),

    # ── Species categories ──────────────────────────────────────────────────
    path('fingerling-sources/', FingerlingSourceListCreateView.as_view(), name='fingerling-source-list'),
    path('fingerling-sources/<int:pk>/', FingerlingSourceDetailView.as_view(), name='fingerling-source-detail'),
    path('species-categories/', SpeciesCategoryListCreateView.as_view(), name='species-category-list'),
    path('species-categories/<int:pk>/', SpeciesCategoryDetailView.as_view(), name='species-category-detail'),
    path('activity-types/', FisheriesActivityTypeListCreateView.as_view(), name='fisheries-activity-types'),
    path('activity-types/<int:pk>/', FisheriesActivityTypeDetailView.as_view(), name='fisheries-activity-type-detail'),

    # ── Species options & stages ────────────────────────────────────────────
    path('species/', SpeciesOptionListCreateView.as_view(), name='species-list'),
    path('species/<int:pk>/', SpeciesOptionDetailView.as_view(), name='species-detail'),
    path('species/<int:species_id>/stages/', SpeciesActivityStageListCreateView.as_view(), name='species-stages'),
    path('species/stages/<int:pk>/', SpeciesActivityStageDeleteView.as_view(), name='species-stage-delete'),

    # ── Feed types (Batch 4) ─────────────────────────────────────────────────
    path('feed-types/', FeedTypeListCreateView.as_view(), name='feed-type-list'),
    path('feed-types/<int:pk>/', FeedTypeDetailView.as_view(), name='feed-type-detail'),

    # ── Stocking references and feeding guides (the stocking check and the Feeding Log recommendation) ───────
    path('stocking-references/', StockingReferenceListCreateView.as_view(), name='stocking-reference-list'),
    path('stocking-references/<int:pk>/', StockingReferenceDetailView.as_view(), name='stocking-reference-detail'),
    path('feeding-guides/', FeedingGuideListCreateView.as_view(), name='feeding-guide-list'),
    path('feeding-guides/coverage/', FeedingGuideCoverageView.as_view(), name='feeding-guide-coverage'),
    path('feeding-guides/<int:pk>/', FeedingGuideDetailView.as_view(), name='feeding-guide-detail'),

    # ── Disease reference data (Batch 4) ────────────────────────────────────
    path('disease-types/', DiseaseTypeListCreateView.as_view(), name='disease-type-list'),
    path('disease-types/<int:pk>/', DiseaseTypeDetailView.as_view(), name='disease-type-detail'),

    # ── Stocking records ────────────────────────────────────────────────────
    path('stocking/form-options/', StockingFormOptionsView.as_view(), name='stocking-form-options'),
    path('stocking/', StockingListView.as_view(), name='stocking-list'),
    path('stocking/filter-options/', StockingFilterOptionsView.as_view(), name='stocking-filter-options'),
    path('stocking/history/', StockingHistoryView.as_view(), name='stocking-history'),
    path('stocking/<int:pk>/', StockingDetailView.as_view(), name='stocking-detail'),
    path('stocking/<int:pk>/pcic-form/', StockingPcicFormView.as_view(), name='stocking-pcic-form'),

    # ── Nested stocking sub-resources ───────────────────────────────────────
    path('stocking/<int:stocking_id>/logs/', StockingActivityLogListCreateView.as_view(), name='stocking-logs'),
    path('stocking/logs/<int:pk>/', StockingActivityLogDeleteView.as_view(), name='stocking-log-delete'),
    path('stocking/logs/<int:id>/detail/', StockingActivityLogDetailView.as_view(), name='stocking-log-detail'),
    path('stocking/<int:stocking_id>/disasters/', StockingDisasterReportListCreateView.as_view(), name='stocking-disasters'),
    path('disasters/<int:pk>/', StockingDisasterReportDeleteView.as_view(), name='fisheries-disaster-delete'),
    path('disaster-reports/', FisheriesDisasterReportListView.as_view(), name='fisheries-disaster-report-list'),
    path('disaster-reports/stocks/', MultiStockDisasterReportCreateView.as_view(), name='fisheries-disaster-report-stocks-create'),
    path('disaster-reports/multi/', MultiFisherfolkDisasterCreateView.as_view(), name='fisheries-disaster-report-multi-create'),
    path('disaster-reports/targets/', FisheriesDisasterTargetsView.as_view(), name='fisheries-disaster-targets'),
    path('disaster-reports/member-targets/', MemberDisasterTargetsView.as_view(), name='fisheries-disaster-member-targets'),
    path('disaster-reports/<int:pk>/', FisheriesDisasterReportDocumentView.as_view(), name='fisheries-disaster-report-detail'),
    path('disaster-reports/<int:pk>/pdf/', FisheriesDisasterReportPdfView.as_view(), name='fisheries-disaster-report-pdf'),
    path('stocking/<int:stocking_id>/harvests/', StockingHarvestListCreateView.as_view(), name='stocking-harvests'),
    path('stocking/harvests/<int:pk>/', StockingHarvestDeleteView.as_view(), name='stocking-harvest-delete'),
    path('stocking/harvests/<int:id>/detail/', StockingHarvestDetailView.as_view(), name='stocking-harvest-detail'),
    path('stocking/<int:stocking_id>/suggestions/', FisheriesActivitySuggestionsView.as_view(), name='stocking-suggestions'),
    path('stocking/<int:pk>/variance-details/', StockingVarianceDetailsView.as_view(), name='stocking-variance-details'),
    path('stocking/<int:pk>/production-units/', StockingProductionUnitsView.as_view(), name='stocking-production-units'),

    # ── Emergency Force Harvest (Aquaculture Monitoring ⋮ menu) - separate from the Health Log Force Harvest ──
    path('force-harvest/eligible/', ForceHarvestEligibleView.as_view(), name='force-harvest-eligible'),
    path('force-harvest/', ForceHarvestCreateView.as_view(), name='force-harvest-create'),
    path('force-harvest/<int:pk>/', ForceHarvestDetailView.as_view(), name='force-harvest-detail'),

    # ── Legacy Capture Fishing / Assistance (relocated from monitoring) ──────
    path('fishing-trips/', FishingTripLogListCreateView.as_view(), name='fishing-trip-list-create'),
    path('fishing-trips/summary/', FishingTripSummaryView.as_view(), name='fishing-trip-summary'),
    path('fishing-trips/history/', FisheriesHistoricalTimelineView.as_view(), name='fishing-trip-history'),
    path('fishing-trips/barangay-summary/', FisheriesBarangaySummaryView.as_view(), name='fishing-trip-barangay-summary'),
    path('fishing-trips/<int:pk>/', FishingTripLogDetailView.as_view(), name='fishing-trip-detail'),
    path('fishing-trips/<int:trip_id>/species/', TripSpeciesEntryListCreateView.as_view(), name='trip-species-list-create'),
    path('fishing-trips/species/<int:pk>/', TripSpeciesEntryDeleteView.as_view(), name='trip-species-delete'),
    # fisheries-assistance/ retired (Batch 6) — absorbed into
    # /interventions/fisherfolk-beneficiaries/adhoc/ (FisheriesAssistanceRecord -> FisherfolkBeneficiaryRecord).

    # ── Yield Analysis (descriptive, mirrors production/yield-analysis) ──────
    path('forecast-outlook/', FisheriesForecastOutlookView.as_view(), name='fisheries-forecast-outlook'),
    path('yield-analysis/', FisheriesYieldAnalysisView.as_view(), name='fisheries-yield-analysis'),
    path('yield-analysis/summary/', FisheriesYieldAnalysisSummaryView.as_view(), name='fisheries-yield-analysis-summary'),
]
