let state = {
  user: null,
  profile: {},
  jobs: [],
  applications: [],
  notifications: [],
  features: [],
  userCount: 0
};

let authMode = "login";

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];

function csrfToken() {
  return document.cookie
    .split("; ")
    .find((row) => row.startsWith("csrftoken="))
    ?.split("=")[1];
}

async function api(url, options = {}) {
  const response = await fetch(url, {
    credentials: "same-origin",
    headers: {
      "X-CSRFToken": csrfToken() || "",
      ...(options.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
      ...(options.headers || {})
    },
    ...options
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || "Request failed.");
  }
  return data;
}

async function loadData() {
  state = await api("/api/bootstrap/");
  renderAll();
}

function notify(message) {
  state.notifications = [{ message, time: new Date().toLocaleString() }, ...state.notifications].slice(0, 10);
  renderNotifications();
}

function renderNotifications() {
  $("#notifications").innerHTML = state.notifications.length
    ? state.notifications.map((item) => `<div class="notice"><strong>${item.time}</strong><br>${item.message}</div>`).join("")
    : `<div class="notice">No alerts yet. Updates will appear here.</div>`;
}

function uniqueOptions(key) {
  return [...new Set(state.jobs.map((job) => job[key]).filter(Boolean))].sort();
}

function populateFilters() {
  [
    ["categoryFilter", "category", "All categories"],
    ["locationFilter", "location", "All locations"],
    ["qualificationFilter", "qualification", "All qualifications"]
  ].forEach(([id, key, label]) => {
    const selected = $(`#${id}`).value;
    $(`#${id}`).innerHTML = `<option value="">${label}</option>` + uniqueOptions(key).map((value) => `<option value="${value}">${value}</option>`).join("");
    $(`#${id}`).value = selected;
  });
}

function filteredJobs() {
  const query = $("#searchInput").value.trim().toLowerCase();
  const category = $("#categoryFilter").value;
  const location = $("#locationFilter").value;
  const qualification = $("#qualificationFilter").value;
  return state.jobs.filter((job) => {
    const matchesQuery = [job.title, job.company, job.description, job.category].join(" ").toLowerCase().includes(query);
    return matchesQuery
      && (!category || job.category === category)
      && (!location || job.location === location)
      && (!qualification || job.qualification === qualification);
  });
}

function renderJobs() {
  const jobs = filteredJobs();
  $("#jobList").innerHTML = jobs.length
    ? jobs.map((job) => `
      <article class="job-card">
        <div class="job-card-head">
          <div><h3>${job.title}</h3><p>${job.company}</p></div>
          <span class="status ${job.status.toLowerCase()}">${job.status}</span>
        </div>
        <p>${job.description}</p>
        <div class="pill-row">
          <span class="pill">${job.category}</span>
          <span class="pill">${job.location}</span>
          <span class="pill">${job.qualification}</span>
        </div>
        <button class="btn btn-primary" type="button" data-apply="${job.id}">Apply Online</button>
      </article>
    `).join("")
    : `<div class="list-item">No jobs match the selected filters.</div>`;
}

function renderApplications() {
  $("#applicationList").innerHTML = state.applications.length
    ? state.applications.map((app) => `
      <div class="list-item">
        <h4>${app.jobTitle} <span class="status ${app.status.toLowerCase()}">${app.status}</span></h4>
        <p>${app.company} | Applied by ${app.candidate}</p>
        <p>Resume: ${app.resumeUrl ? `<a href="${app.resumeUrl}" download>${app.resume}</a>` : app.resume}</p>
        <p>Interview: ${app.interview || "Not scheduled"}</p>
      </div>
    `).join("")
    : `<div class="list-item">No applications yet. Apply from the job listings to start tracking.</div>`;
}

function renderManager() {
  $("#managerList").innerHTML = state.applications.length
    ? state.applications.map((app) => `
      <div class="list-item">
        <h4>${app.candidate} for ${app.jobTitle}</h4>
        <p>Status: <span class="status ${app.status.toLowerCase()}">${app.status}</span> | Resume: ${app.resumeUrl ? `<a href="${app.resumeUrl}" download>${app.resume}</a>` : app.resume}</p>
        <div class="item-actions">
          <button class="btn btn-small btn-ghost" type="button" data-status="${app.id}" data-next="Shortlisted">Shortlist</button>
          <button class="btn btn-small btn-primary" type="button" data-status="${app.id}" data-next="Approved">Approve</button>
          <button class="btn btn-small btn-secondary" type="button" data-status="${app.id}" data-next="Rejected">Reject</button>
          <button class="btn btn-small btn-ghost" type="button" data-interview="${app.id}">Schedule Interview</button>
        </div>
      </div>
    `).join("")
    : `<div class="list-item">No candidate applications yet.</div>`;
}

function renderAdmin() {
  const pending = state.jobs.filter((job) => job.status === "Pending").length + state.applications.filter((app) => app.status === "Pending").length;
  $("#adminUsers").textContent = state.userCount;
  $("#adminJobs").textContent = state.jobs.length;
  $("#adminPending").textContent = pending;
  $("#adminList").innerHTML = state.jobs.map((job) => `
    <div class="list-item">
      <h4>${job.title} at ${job.company} <span class="status ${job.status.toLowerCase()}">${job.status}</span></h4>
      <p>${job.category} | ${job.location} | ${job.qualification}</p>
      <div class="item-actions">
        <button class="btn btn-small btn-primary" type="button" data-job-approval="${job.id}" data-next="Approved">Approve Job</button>
        <button class="btn btn-small btn-secondary" type="button" data-job-approval="${job.id}" data-next="Rejected">Reject Job</button>
      </div>
    </div>
  `).join("");
}

function renderStats() {
  const approved = state.applications.filter((app) => app.status === "Approved").length;
  const interviews = state.applications.filter((app) => app.interview).length;
  $("#statJobs").textContent = state.jobs.length;
  $("#statCompanies").textContent = new Set(state.jobs.map((job) => job.company)).size;
  $("#statApplications").textContent = state.applications.length;
  $("#heroShortlisted").textContent = state.applications.filter((app) => app.status === "Shortlisted").length;
  $("#heroInterviews").textContent = interviews;
  $("#heroApprovals").textContent = approved;
}

function renderSession() {
  $("#sessionChip").textContent = state.user ? `${state.user.name} | ${state.user.role}` : "Guest";
  $("#logoutBtn").style.display = state.user ? "inline-flex" : "none";
}

function renderProfile() {
  $("#profileName").value = state.profile.name || "";
  $("#profileQualification").value = state.profile.qualification || "";
  $("#profileLocation").value = state.profile.location || "";
  const resumeButton = $("#downloadResumeBtn");
  if (state.profile.resumeUrl) {
    resumeButton.href = state.profile.resumeUrl;
    resumeButton.textContent = `Download ${state.profile.resumeName}`;
  } else {
    resumeButton.href = "#";
    resumeButton.textContent = "Download Resume";
  }
}

function renderFeatureTable() {
  $("#featureTable").innerHTML = state.features.map(([step, feature, description]) => `
    <tr><td>${step}</td><td><strong>${feature}</strong></td><td>${description}</td></tr>
  `).join("");
}

function renderAll() {
  populateFilters();
  renderJobs();
  renderApplications();
  renderManager();
  renderAdmin();
  renderNotifications();
  renderStats();
  renderSession();
  renderProfile();
  renderFeatureTable();
}

function openAuth(mode) {
  authMode = mode;
  $("#authTitle").textContent = mode === "login" ? "Secure Login" : "User Registration";
  $("[data-auth-mode='login']").classList.toggle("active", mode === "login");
  $("[data-auth-mode='register']").classList.toggle("active", mode === "register");
  $("#authName").closest("label").style.display = mode === "register" ? "grid" : "none";
  if (!$("#authDialog").open) {
    $("#authDialog").showModal();
  }
}

async function handleAuth() {
  const payload = {
    role: $("#authRole").value,
    name: $("#authName").value.trim(),
    email: $("#authEmail").value.trim().toLowerCase(),
    password: $("#authPassword").value
  };
  try {
    await api(authMode === "login" ? "/api/login/" : "/api/register/", {
      method: "POST",
      body: JSON.stringify(payload)
    });
    $("#authDialog").close();
    notify(authMode === "login" ? "Logged in successfully." : "Account created successfully.");
    await loadData();
  } catch (error) {
    notify(error.message);
  }
}

async function applyForJob(jobId) {
  try {
    await api(`/api/jobs/${jobId}/apply/`, { method: "POST", body: JSON.stringify({}) });
    notify("Application submitted successfully.");
    await loadData();
  } catch (error) {
    if (!state.user) openAuth("login");
    notify(error.message);
  }
}

async function saveProfile() {
  const formData = new FormData();
  formData.append("name", $("#profileName").value.trim());
  formData.append("qualification", $("#profileQualification").value.trim());
  formData.append("location", $("#profileLocation").value.trim());
  if ($("#resumeInput").files[0]) {
    formData.append("resume", $("#resumeInput").files[0]);
  }
  try {
    await api("/api/profile/", { method: "POST", body: formData });
    notify("Profile saved successfully.");
    await loadData();
  } catch (error) {
    notify(error.message);
  }
}

document.addEventListener("click", async (event) => {
  const target = event.target;
  if (target.matches("[data-open-auth]")) openAuth(target.dataset.openAuth);
  if (target.matches("[data-auth-mode]")) openAuth(target.dataset.authMode);
  if (target.matches("[data-apply]")) applyForJob(Number(target.dataset.apply));
  if (target.matches("[data-status]")) {
    try {
      await api(`/api/applications/${target.dataset.status}/status/`, {
        method: "POST",
        body: JSON.stringify({ status: target.dataset.next })
      });
      notify(`Application marked as ${target.dataset.next}.`);
      await loadData();
    } catch (error) {
      notify(error.message);
    }
  }
  if (target.matches("[data-interview]")) {
    const date = prompt("Enter interview date and time", "2026-06-01 10:30 AM");
    if (date) {
      try {
        await api(`/api/applications/${target.dataset.interview}/status/`, {
          method: "POST",
          body: JSON.stringify({ status: "Interview", interview: date })
        });
        notify(`Interview scheduled for ${date}.`);
        await loadData();
      } catch (error) {
        notify(error.message);
      }
    }
  }
  if (target.matches("[data-job-approval]")) {
    try {
      await api(`/api/jobs/${target.dataset.jobApproval}/approval/`, {
        method: "POST",
        body: JSON.stringify({ status: target.dataset.next })
      });
      notify(`Job ${target.dataset.next.toLowerCase()} by admin.`);
      await loadData();
    } catch (error) {
      notify(error.message);
    }
  }
});

$(".menu-toggle").addEventListener("click", () => {
  const links = $(".nav-links");
  const isOpen = links.classList.toggle("open");
  $(".menu-toggle").setAttribute("aria-expanded", String(isOpen));
});

$$(".nav-links a").forEach((link) => link.addEventListener("click", () => $(".nav-links").classList.remove("open")));
$$(".filter-bar input, .filter-bar select").forEach((control) => control.addEventListener("input", renderJobs));
$("#authSubmit").addEventListener("click", handleAuth);
$("#saveProfileBtn").addEventListener("click", saveProfile);
$("#downloadResumeBtn").addEventListener("click", (event) => {
  if (!state.profile.resumeUrl) {
    event.preventDefault();
    notify("Upload a resume before downloading it.");
  }
});
$("#clearNotifications").addEventListener("click", loadData);
$("#logoutBtn").addEventListener("click", async () => {
  await api("/api/logout/", { method: "POST", body: JSON.stringify({}) });
  notify("Logged out successfully.");
  await loadData();
});

$("#jobForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const payload = {
    title: $("#jobTitle").value.trim(),
    company: $("#jobCompany").value.trim(),
    category: $("#jobCategory").value.trim(),
    location: $("#jobLocation").value.trim(),
    qualification: $("#jobQualification").value.trim(),
    description: $("#jobDescription").value.trim()
  };
  try {
    await api("/api/jobs/", { method: "POST", body: JSON.stringify(payload) });
    event.target.reset();
    notify("Job posted and sent to admin for approval.");
    await loadData();
  } catch (error) {
    notify(error.message);
  }
});

$("#supportForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  try {
    await api("/api/support/", {
      method: "POST",
      body: JSON.stringify({
        name: $("#supportName").value,
        email: $("#supportEmail").value,
        message: $("#supportMessage").value
      })
    });
    notify("Support request submitted.");
    event.target.reset();
    await loadData();
  } catch (error) {
    notify(error.message);
  }
});

$$(".tab[data-tab]").forEach((tab) => {
  tab.addEventListener("click", () => {
    $$(".tab[data-tab]").forEach((item) => item.classList.toggle("active", item.dataset.tab === tab.dataset.tab));
    $$(".dashboard").forEach((panel) => panel.classList.remove("active"));
    $(`#${tab.dataset.tab}Panel`).classList.add("active");
  });
});

loadData().catch((error) => notify(error.message));
