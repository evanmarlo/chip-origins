from django.urls import path

from . import views

urlpatterns = [
    path('lookup/', views.LookupView.as_view()),
    path('factories/', views.FactoryListView.as_view()),
    path('ratings/', views.RatingCreateView.as_view()),
    path('me/scans/', views.MyScansView.as_view()),
    path('auth/register/', views.RegisterView.as_view()),
    path('auth/login/', views.LoginView.as_view()),
]
