import json

from django.contrib.auth import authenticate, login, logout
from django.contrib.auth.models import User
from django.db import IntegrityError
from django.http import JsonResponse
from django.shortcuts import render
from django.views.decorators.csrf import ensure_csrf_cookie
from django.views.decorators.http import require_GET, require_POST

from .models import Application, Job, Notification, SupportRequest, UserProfile


SEED_JOBS = [
    ("Frontend Developer", "BrightPath Tech", "IT", "Bengaluru", "B.Tech", "Build responsive interfaces for digital recruitment products."),
    ("Backend Django Developer", "CodeBridge Labs", "IT", "Pune", "B.Tech", "Develop secure APIs, database workflows, and recruitment automation modules."),
    ("Full Stack Engineer", "NexTalent Systems", "IT", "Remote", "B.Tech", "Create end-to-end hiring tools using modern frontend and backend technologies."),
    ("HR Recruitment Manager", "PeopleCore Solutions", "Human Resources", "Hyderabad", "MBA", "Manage shortlisting, interviews, candidate communication, and hiring reports."),
    ("Talent Acquisition Specialist", "HireSphere India", "Human Resources", "Delhi", "MBA", "Source candidates, screen profiles, and coordinate recruitment drives."),
    ("Data Analyst", "CareerGrid Analytics", "Analytics", "Remote", "Any Graduate", "Analyze hiring metrics and improve recruitment performance."),
    ("Business Analyst", "VisionWorks Consulting", "Analytics", "Chennai", "MBA", "Study recruitment workflows and prepare process improvement reports."),
    ("Digital Marketing Executive", "LaunchDesk Media", "Marketing", "Mumbai", "BBA", "Promote employer branding campaigns and talent outreach."),
    ("Graphic Designer", "PixelCraft Studio", "Design", "Jaipur", "Diploma", "Design job campaigns, social media creatives, and employer profile visuals."),
    ("Customer Support Associate", "AssistNow Services", "Support", "Kochi", "Any Graduate", "Handle candidate support requests and employer onboarding queries."),
    ("Finance Executive", "LedgerPoint Finance", "Finance", "Ahmedabad", "B.Com", "Manage payroll coordination, invoices, and recruitment expense records."),
    ("Healthcare Recruiter", "MediStaff Connect", "Healthcare", "Lucknow", "Any Graduate", "Recruit nurses, medical assistants, and healthcare operations staff."),
    ("Software Testing Engineer", "QualityNest QA", "IT", "Noida", "B.Tech", "Test web applications, write bug reports, and verify release quality."),
    ("Operations Coordinator", "UrbanFleet Careers", "Operations", "Gurugram", "Any Graduate", "Coordinate hiring operations and document verification workflows."),
    ("AI Prompt Evaluator", "SmartHire AI", "AI", "Remote", "Any Graduate", "Evaluate AI-assisted candidate matching and improve smart recruitment rules."),
]


FEATURES = [
    ("1", "User Registration", "Users can create accounts as job seekers or employers."),
    ("2", "Secure Login", "Authentication system for secure access."),
    ("3", "Resume Upload", "Candidates can upload resumes and certificates."),
    ("4", "Job Posting", "Employers can publish job vacancies."),
    ("5", "Job Search", "Users can search jobs with filters."),
    ("6", "Online Application", "Candidates can apply directly online."),
    ("7", "Application Approval", "Managers can approve or reject applications."),
    ("8", "Recruitment Management", "HR can shortlist and manage candidates."),
    ("9", "Interview Scheduling", "Employers can schedule interviews."),
    ("10", "Application Tracking", "Users can track job application status."),
    ("11", "Notifications", "System sends updates and alerts."),
    ("12", "Admin Panel", "Admin controls website activities."),
    ("13", "Responsive Design", "Website works on mobile and desktop."),
]


def seed_jobs():
    for title, company, category, location, qualification, description in SEED_JOBS:
        Job.objects.get_or_create(
            title=title,
            company=company,
            defaults={
                "category": category,
                "location": location,
                "qualification": qualification,
                "description": description,
                "status": "Approved",
            },
        )


def role_for(user):
    if not user.is_authenticated:
        return ""
    profile, _ = UserProfile.objects.get_or_create(user=user, defaults={"role": "Job Seeker"})
    return profile.role


def require_role(request, roles):
    return request.user.is_authenticated and role_for(request.user) in roles


def job_data(job):
    return {
        "id": job.id,
        "title": job.title,
        "company": job.company,
        "category": job.category,
        "location": job.location,
        "qualification": job.qualification,
        "description": job.description,
        "status": job.status,
    }


def application_data(application):
    profile = getattr(application.candidate, "profile", None)
    return {
        "id": application.id,
        "jobId": application.job_id,
        "jobTitle": application.job.title,
        "company": application.job.company,
        "candidate": application.candidate.get_full_name() or application.candidate.username,
        "email": application.candidate.email,
        "resume": profile.resume.name.split("/")[-1] if profile and profile.resume else "Resume pending",
        "resumeUrl": profile.resume.url if profile and profile.resume else "",
        "status": application.status,
        "interview": application.interview_at,
    }


def notify(message, user=None):
    Notification.objects.create(message=message, user=user)


@ensure_csrf_cookie
def index(request):
    seed_jobs()
    return render(request, "portal/index.html")


@require_GET
def bootstrap(request):
    seed_jobs()
    user = None
    profile = {}
    if request.user.is_authenticated:
        user_profile, _ = UserProfile.objects.get_or_create(user=request.user, defaults={"role": "Job Seeker"})
        user = {
            "name": request.user.get_full_name() or request.user.username,
            "email": request.user.email,
            "role": user_profile.role,
        }
        profile = {
            "name": request.user.get_full_name() or request.user.username,
            "qualification": user_profile.qualification,
            "location": user_profile.preferred_location,
            "resumeName": user_profile.resume.name.split("/")[-1] if user_profile.resume else "",
            "resumeUrl": user_profile.resume.url if user_profile.resume else "",
        }
    data = {
        "user": user,
        "profile": profile,
        "jobs": [job_data(job) for job in Job.objects.all()],
        "applications": [application_data(item) for item in Application.objects.select_related("job", "candidate", "candidate__profile")],
        "notifications": [
            {"message": item.message, "time": item.created_at.strftime("%d %b %Y, %I:%M %p")}
            for item in Notification.objects.filter(user__in=[request.user, None] if request.user.is_authenticated else [None])[:10]
        ],
        "features": FEATURES,
        "userCount": User.objects.count(),
    }
    return JsonResponse(data)


@require_POST
def register_user(request):
    payload = json.loads(request.body)
    name = payload.get("name", "").strip()
    email = payload.get("email", "").strip().lower()
    password = payload.get("password", "")
    role = payload.get("role", "Job Seeker")
    if not name or not email or len(password) < 6:
        return JsonResponse({"error": "Enter name, email, and a password of at least 6 characters."}, status=400)
    if role not in dict(UserProfile.ROLE_CHOICES):
        return JsonResponse({"error": "Invalid role selected."}, status=400)
    try:
        user = User.objects.create_user(username=email, email=email, password=password, first_name=name)
        UserProfile.objects.create(user=user, role=role)
    except IntegrityError:
        return JsonResponse({"error": "This email is already registered."}, status=400)
    login(request, user)
    notify(f"{role} account created successfully.", user)
    return JsonResponse({"ok": True})


@require_POST
def login_user(request):
    payload = json.loads(request.body)
    email = payload.get("email", "").strip().lower()
    password = payload.get("password", "")
    role = payload.get("role", "Job Seeker")
    user = authenticate(request, username=email, password=password)
    if user is None or role_for(user) != role:
        return JsonResponse({"error": "Login failed. Check role, email, and password."}, status=400)
    login(request, user)
    notify(f"{user.get_full_name() or user.username} logged in as {role}.", user)
    return JsonResponse({"ok": True})


@require_POST
def logout_user(request):
    logout(request)
    return JsonResponse({"ok": True})


@require_POST
def profile(request):
    if not require_role(request, ["Job Seeker", "Employer", "Admin"]):
        return JsonResponse({"error": "Please login before saving a profile."}, status=403)
    profile_obj, _ = UserProfile.objects.get_or_create(user=request.user, defaults={"role": "Job Seeker"})
    request.user.first_name = request.POST.get("name", "").strip() or request.user.first_name
    request.user.save(update_fields=["first_name"])
    profile_obj.qualification = request.POST.get("qualification", "").strip()
    profile_obj.preferred_location = request.POST.get("location", "").strip()
    if request.FILES.get("resume"):
        profile_obj.resume = request.FILES["resume"]
    profile_obj.save()
    notify("Profile updated successfully.", request.user)
    return JsonResponse({"ok": True})


@require_POST
def jobs(request):
    if not require_role(request, ["Employer", "Admin"]):
        return JsonResponse({"error": "Only employers or admins can post jobs."}, status=403)
    payload = json.loads(request.body)
    job = Job.objects.create(
        title=payload.get("title", "").strip(),
        company=payload.get("company", "").strip(),
        category=payload.get("category", "").strip(),
        location=payload.get("location", "").strip(),
        qualification=payload.get("qualification", "").strip(),
        description=payload.get("description", "").strip(),
        posted_by=request.user,
        status="Pending",
    )
    notify(f"New job pending admin approval: {job.title}.")
    return JsonResponse({"ok": True, "job": job_data(job)})


@require_POST
def apply_job(request, job_id):
    if not require_role(request, ["Job Seeker"]):
        return JsonResponse({"error": "Only job seekers can apply for jobs."}, status=403)
    job = Job.objects.get(id=job_id)
    application, created = Application.objects.get_or_create(job=job, candidate=request.user)
    if not created:
        return JsonResponse({"error": "You already applied for this job."}, status=400)
    notify(f"Application submitted for {job.title}.", request.user)
    notify(f"New application received for {job.title}.")
    return JsonResponse({"ok": True, "application": application_data(application)})


@require_POST
def update_application_status(request, application_id):
    if not require_role(request, ["Employer", "Admin"]):
        return JsonResponse({"error": "Only employers or admins can manage applications."}, status=403)
    payload = json.loads(request.body)
    status = payload.get("status", "Pending")
    interview = payload.get("interview", "")
    if status not in dict(Application.STATUS_CHOICES):
        return JsonResponse({"error": "Invalid application status."}, status=400)
    application = Application.objects.select_related("job", "candidate").get(id=application_id)
    application.status = status
    if interview:
        application.interview_at = interview
        application.status = "Interview"
    application.save()
    notify(f"Your application for {application.job.title} is now {application.status}.", application.candidate)
    return JsonResponse({"ok": True, "application": application_data(application)})


@require_POST
def update_job_approval(request, job_id):
    if not require_role(request, ["Admin"]):
        return JsonResponse({"error": "Only admins can approve jobs."}, status=403)
    payload = json.loads(request.body)
    status = payload.get("status", "Pending")
    if status not in dict(Job.STATUS_CHOICES):
        return JsonResponse({"error": "Invalid job status."}, status=400)
    job = Job.objects.get(id=job_id)
    job.status = status
    job.save()
    notify(f"Admin marked {job.title} as {status}.")
    return JsonResponse({"ok": True, "job": job_data(job)})


@require_POST
def support(request):
    payload = json.loads(request.body)
    item = SupportRequest.objects.create(
        name=payload.get("name", "").strip(),
        email=payload.get("email", "").strip(),
        message=payload.get("message", "").strip(),
    )
    notify(f"Support request received from {item.name}.")
    return JsonResponse({"ok": True})
