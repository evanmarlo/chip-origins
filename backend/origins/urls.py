from django.urls import path

from . import views

urlpatterns = [
    path('scans/', views.ScanView.as_view()),
    path('factories/', views.FactoryListView.as_view()),
    path('ratings/', views.RatingCreateView.as_view()),
    path('ratings/<str:plant_code>/', views.RatingDetailView.as_view()),
    path('auth/register/', views.RegisterView.as_view()),
    path('auth/login/', views.LoginView.as_view()),
]
