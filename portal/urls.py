from django.urls import path

from . import views


urlpatterns = [
    path("", views.index, name="index"),
    path("api/bootstrap/", views.bootstrap, name="bootstrap"),
    path("api/register/", views.register_user, name="register_user"),
    path("api/login/", views.login_user, name="login_user"),
    path("api/logout/", views.logout_user, name="logout_user"),
    path("api/profile/", views.profile, name="profile"),
    path("api/jobs/", views.jobs, name="jobs"),
    path("api/jobs/<int:job_id>/apply/", views.apply_job, name="apply_job"),
    path("api/applications/<int:application_id>/status/", views.update_application_status, name="update_application_status"),
    path("api/jobs/<int:job_id>/approval/", views.update_job_approval, name="update_job_approval"),
    path("api/support/", views.support, name="support"),
]
