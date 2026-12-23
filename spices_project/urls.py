from django.contrib import admin
from django.urls import path, include

urlpatterns = [
    path('admin/', admin.site.urls),
    path('accounts/', include('allauth.urls')),
    path('', include('spices.urls')),
]

handler400 = 'spices.views.error_400'
handler403 = 'spices.views.error_403'
handler404 = 'spices.views.error_404'
handler500 = 'spices.views.error_500'
