from django.contrib import admin

from .models import Application, CompanyProfile, Job, Notification, SupportRequest, UserProfile


admin.site.register(UserProfile)
admin.site.register(CompanyProfile)
admin.site.register(Job)
admin.site.register(Application)
admin.site.register(Notification)
admin.site.register(SupportRequest)
