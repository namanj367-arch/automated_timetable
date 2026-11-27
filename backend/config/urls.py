"""
URL configuration for config project.

The `urlpatterns` list routes URLs to views. For more information please see:
    https://docs.djangoproject.com/en/6.1/topics/http/urls/
Examples:
Function views
    1. Add an import:  from my_app import views
    2. Add a URL to urlpatterns:  path('', views.home, name='home')
Class-based views
    1. Add an import:  from other_app.views import Home
    2. Add a URL to urlpatterns:  path('', Home.as_view(), name='home')
Including another URLconf
    1. Import the include() function: from django.urls import include, path
    2. Add a URL to urlpatterns:  path('blog/', include('blog.urls'))
"""
from django.contrib import admin
from django.http import JsonResponse
from django.urls import include, path


from master.auth_views import LoginAPIView, LogoutAPIView, MeAPIView


def health_check(_request):
    return JsonResponse({'status': 'ok', 'service': 'university-timetable-backend'})


urlpatterns = [
    path('admin/', admin.site.urls),
    path('api/health/', health_check, name='health-check'),
    path('api/auth/login/', LoginAPIView.as_view(), name='auth-login'),
    path('api/auth/logout/', LogoutAPIView.as_view(), name='auth-logout'),
    path('api/auth/me/', MeAPIView.as_view(), name='auth-me'),
    path('api/master/', include('master.urls')),
    path('api/integrations/', include('integrations.urls')),
    path('api/timetable/', include('timetable.urls')),
]
