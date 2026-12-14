from django.urls import path
from rest_framework_simplejwt.views import TokenRefreshView

from .citizen_accounts import CitizenAccountListView, CooperativeAccountListView, MyBarangaysView
from .password_reset import ForgotPasswordView, ResetLinkCheckView, ResetPasswordView
from .views import (
    ChangePasswordView,
    FocalAssignmentsView,
    LoginView,
    LogoutView,
    MeView,
    RegenerateCitizenPasswordView,
    RegenerateStaffPasswordView,
    ResendVerificationView,
    SetCitizenPasswordView,
    UserCreateView,
    UserListView,
    UserReactivateView,
    UserUpdateView,
    VerifyEmailView,
)


urlpatterns = [
    path('login/', LoginView.as_view(), name='accounts-login'),
    path('token/refresh/', TokenRefreshView.as_view(), name='accounts-token-refresh'),
    path('logout/', LogoutView.as_view(), name='accounts-logout'),
    path('me/', MeView.as_view(), name='accounts-me'),
    path('change-password/', ChangePasswordView.as_view(), name='accounts-change-password'),
    path('verify-email/', VerifyEmailView.as_view(), name='accounts-verify-email'),
    path('forgot-password/', ForgotPasswordView.as_view(), name='accounts-forgot-password'),
    path('reset-password/', ResetPasswordView.as_view(), name='accounts-reset-password'),
    path('reset-password/check/', ResetLinkCheckView.as_view(), name='accounts-reset-password-check'),
    path('resend-verification/', ResendVerificationView.as_view(), name='accounts-resend-verification'),
    path('users/', UserListView.as_view(), name='accounts-users'),
    path('focal-assignments/', FocalAssignmentsView.as_view(), name='accounts-focal-assignments'),
    path('citizen-accounts/', CitizenAccountListView.as_view(), name='accounts-citizen-accounts'),
    path('my-barangays/', MyBarangaysView.as_view(), name='accounts-my-barangays'),
    path('cooperative-accounts/', CooperativeAccountListView.as_view(), name='accounts-cooperative-accounts'),
    path('users/create/', UserCreateView.as_view(), name='accounts-users-create'),
    path('users/<int:id>/', UserUpdateView.as_view(), name='accounts-users-update'),
    path('users/<int:id>/reactivate/', UserReactivateView.as_view(), name='accounts-users-reactivate'),
    path('users/<int:id>/regenerate-password/', RegenerateStaffPasswordView.as_view(), name='accounts-users-regenerate-password'),
    path('users/<int:id>/set-citizen-password/', SetCitizenPasswordView.as_view(), name='accounts-users-set-citizen-password'),
    path('users/<int:id>/regenerate-citizen-password/', RegenerateCitizenPasswordView.as_view(), name='accounts-users-regenerate-citizen-password'),
]
