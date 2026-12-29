from django.urls import path

from .views import (
    BarangayCropSummaryReport,
    CropHistoricalReport,
    DamageReportsExport,
    FarmVisitReport,
    FarmerCropHistoryReport,
    FarmerMasterlistReport,
    FarmerProfileReport,
    FisheriesCatchSummaryReport,
    FisheriesProductionReport,
    FisheriesYieldAnalysisReport,
    FisherfolkMasterlistReport,
    FisherfolkProfileReport,
    HarvestProductionReport,
    HarvestedCropReport,
    PlantingRecordsReport,
    SeasonalCatchReport,
    SeasonalVarianceReport,
    YieldAnalysisReport,
)
from .accounts_report import RegisteredAccountsReport
from .all_crops import AllCropsReport
from .aquaculture_records import AquacultureRecordsReport
from .disasters import CropDisasterReportsReport, FisheriesDisasterReportsReport
from .org_assistance import OrganizationAssistanceReport
from .registered import RegisteredRecordsReport
from .signatories import SignatoryDetail, SignatoryList
from .spec_pdf import SpecPdfView
from .harvest_record_pdf import HarvestRecordPdfView


urlpatterns = [
    path('signatories/', SignatoryList.as_view(), name='report-signatories'),
    path('signatories/<int:pk>/', SignatoryDetail.as_view(), name='report-signatory-detail'),
    path('organization-assistance/', OrganizationAssistanceReport.as_view(), name='report-organization-assistance'),
    path('aquaculture-records/', AquacultureRecordsReport.as_view(), name='report-aquaculture-records'),
    path('all-crops/', AllCropsReport.as_view(), name='report-all-crops'),
    path('accounts/', RegisteredAccountsReport.as_view(), name='report-registered-accounts'),
    path('registered/', RegisteredRecordsReport.as_view(), name='report-registered'),
    path('spec-pdf/', SpecPdfView.as_view(), name='report-spec-pdf'),
    path('harvest-record/', HarvestRecordPdfView.as_view(), name='report-harvest-record'),
    path('disasters/fisheries/', FisheriesDisasterReportsReport.as_view(), name='report-disasters-fisheries'),
    path('disasters/crops/', CropDisasterReportsReport.as_view(), name='report-disasters-crops'),
    path('farmers/masterlist/', FarmerMasterlistReport.as_view(), name='report-farmer-masterlist'),
    path('farmers/<int:farmer_id>/profile/', FarmerProfileReport.as_view(), name='report-farmer-profile'),
    path('fisheries/<int:fisherfolk_id>/profile/', FisherfolkProfileReport.as_view(), name='report-fisherfolk-profile'),
    path('production/', HarvestProductionReport.as_view(), name='report-harvest-production'),
    path('production/planting/', PlantingRecordsReport.as_view(), name='report-planting-records'),
    path('production/damage/', DamageReportsExport.as_view(), name='report-damage-reports'),
    path('production/barangay-crop-summary/', BarangayCropSummaryReport.as_view(), name='report-barangay-crop-summary'),
    path('production/crop-history/', CropHistoricalReport.as_view(), name='report-crop-history'),
    path('farmer-crop-history/', FarmerCropHistoryReport.as_view(), name='report-farmer-crop-history'),
    path('yield-analysis/', YieldAnalysisReport.as_view(), name='report-yield-analysis'),
    path('fisheries-yield-analysis/', FisheriesYieldAnalysisReport.as_view(), name='report-fisheries-yield-analysis'),
    path(
        'fisheries/masterlist/',
        FisherfolkMasterlistReport.as_view(),
        name='report-fisherfolk-masterlist',
    ),
    path('monitoring/seasonal-variance/', SeasonalVarianceReport.as_view(), name='report-seasonal-variance'),
    path('monitoring/farm-visits/', FarmVisitReport.as_view(), name='report-farm-visits'),
    path('monitoring/seasonal-catch/', SeasonalCatchReport.as_view(), name='report-seasonal-catch'),
    path('monitoring/catch-summary/', FisheriesCatchSummaryReport.as_view(), name='report-catch-summary'),
    path('production/harvested-crop/', HarvestedCropReport.as_view(), name='report-harvested-crop'),
    path('fisheries/production/', FisheriesProductionReport.as_view(), name='report-fisheries-production'),
]
