from django.contrib import admin

from .models import Factory, Rating, Scan

admin.site.register(Factory)
admin.site.register(Rating)
admin.site.register(Scan)
