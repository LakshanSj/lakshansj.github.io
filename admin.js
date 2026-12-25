/**
 * Portfolio Studio CMS v2.0 Controller (ES Module)
 * Manages the redesigned Clean White & Slate portfolio schema (src/data/portfolio.js):
 * - Salted PBKDF2-HMAC-SHA256 PIN auth + lockout
 * - Light / Dark theme toggle
 * - Profile & Hero, About & Education, Experience, Technical Expertise,
 *   Projects & Case Study + SVG Architecture Diagram Node Editor, Contact & Email
 * - Drag-and-drop project reordering, image upload/compression
 * - Live localStorage preview across index.html & /projects/<slug>/
 * - JSON Import/Export, Download src/data/portfolio.js, 1-Click GitHub REST API Sync
 */

import {
  portfolioData,
  getActivePortfolioData,
  PORTFOLIO_STORAGE_KEY
} from "./src/data/portfolio.js";
import { initThemeToggle, escapeHtml } from "./src/scripts/theme.js";

// =============================================================================
// Global State
// =============================================================================
let currentData = null;
let dragSrcEl = null;
let editingProjectIndex = -1;
let editingProjectTags = [];
let editingDiagramNodes = [];

// =============================================================================
// 1. Authentication (PBKDF2-HMAC-SHA256 + 5-attempt lockout)
// =============================================================================
const AUTH_STORAGE_KEY = "studio_admin_auth";
const LEGACY_STORAGE_KEY = "studio_admin_pin";
const LOCKOUT_STORAGE_KEY = "studio_admin_lockout";
const ATTEMPTS_STORAGE_KEY = "studio_admin_failed_attempts";
const DEFAULT_PIN = "1234";
const PBKDF2_ITERATIONS = 100000;
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 30 * 1000;
let lockoutTimer = null;

function generateSaltHex(length = 16) {
  const bytes = new Uint8Array(length);
  window.crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function hashPinWithSalt(pin, saltHex, iterations = PBKDF2_ITERATIONS) {
  const enc = new TextEncoder();
  const saltMatches = saltHex.match(/.{1,2}/g) || [];
  const saltBuffer = new Uint8Array(saltMatches.map((b) => parseInt(b, 16)));
  const keyMaterial = await window.crypto.subtle.importKey(
    "raw",
    enc.encode(pin),
    { name: "PBKDF2" },
    false,
    ["deriveBits"]
  );
  const derivedBits = await window.crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: saltBuffer, iterations, hash: "SHA-256" },
    keyMaterial,
    256
  );
  return Array.from(new Uint8Array(derivedBits))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function storeSecurePin(pin) {
  const salt = generateSaltHex(16);
  const hash = await hashPinWithSalt(pin, salt, PBKDF2_ITERATIONS);
  const authData = {
    salt,
    hash,
    iterations: PBKDF2_ITERATIONS,
    updatedAt: new Date().toISOString()
  };
  localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(authData));
  localStorage.removeItem(LEGACY_STORAGE_KEY);
  return authData;
}

async function getStoredAuthData() {
  const raw = localStorage.getItem(AUTH_STORAGE_KEY);
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.hash && parsed.salt) return parsed;
    } catch {
      // fall through
    }
  }
  const legacyPin = localStorage.getItem(LEGACY_STORAGE_KEY) || DEFAULT_PIN;
  return storeSecurePin(legacyPin);
}

async function verifyPin(enteredPin) {
  const authData = await getStoredAuthData();
  if (!authData || !authData.hash || !authData.salt) return false;
  const computed = await hashPinWithSalt(
    enteredPin,
    authData.salt,
    authData.iterations || PBKDF2_ITERATIONS
  );
  return computed === authData.hash;
}

function checkLockoutStatus() {
  const lockoutUntil = parseInt(localStorage.getItem(LOCKOUT_STORAGE_KEY) || "0", 10);
  const noticeEl = document.getElementById("auth-lockout-notice");
  const msgEl = document.getElementById("auth-lockout-msg");
  const submitBtn = document.getElementById("auth-submit-btn");
  const pinInput = document.getElementById("admin-pin");

  if (lockoutUntil > Date.now()) {
    const updateMsg = () => {
      const left = Math.ceil((lockoutUntil - Date.now()) / 1000);
      if (left <= 0) {
        clearInterval(lockoutTimer);
        localStorage.removeItem(LOCKOUT_STORAGE_KEY);
        localStorage.removeItem(ATTEMPTS_STORAGE_KEY);
        if (noticeEl) noticeEl.style.display = "none";
        if (submitBtn) submitBtn.disabled = false;
        if (pinInput) {
          pinInput.disabled = false;
          pinInput.focus();
        }
      } else if (msgEl) {
        msgEl.textContent = `Too many failed attempts. Locked for ${left}s.`;
      }
    };
    if (noticeEl) noticeEl.style.display = "flex";
    if (submitBtn) submitBtn.disabled = true;
    if (pinInput) pinInput.disabled = true;
    updateMsg();
    if (lockoutTimer) clearInterval(lockoutTimer);
    lockoutTimer = setInterval(updateMsg, 1000);
    return true;
  }
  if (noticeEl) noticeEl.style.display = "none";
  if (submitBtn) submitBtn.disabled = false;
  if (pinInput) pinInput.disabled = false;
  return false;
}

function recordFailedAttempt() {
  const attempts = parseInt(localStorage.getItem(ATTEMPTS_STORAGE_KEY) || "0", 10) + 1;
  localStorage.setItem(ATTEMPTS_STORAGE_KEY, String(attempts));
  if (attempts >= MAX_FAILED_ATTEMPTS) {
    localStorage.setItem(LOCKOUT_STORAGE_KEY, String(Date.now() + LOCKOUT_DURATION_MS));
    checkLockoutStatus();
    showToast(`Too many failed attempts. Locked for ${LOCKOUT_DURATION_MS / 1000}s.`, "error");
  } else {
    const rem = MAX_FAILED_ATTEMPTS - attempts;
    showToast(`Incorrect PIN. ${rem} attempt${rem === 1 ? "" : "s"} remaining.`, "error");
  }
}

function initPasswordToggles() {
  document.querySelectorAll(".pin-toggle-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = document.getElementById(btn.getAttribute("data-target"));
      if (!target) return;
      target.type = target.type === "password" ? "text" : "password";
    });
  });
}

function initAuth() {
  const authScreen = document.getElementById("auth-screen");
  const adminApp = document.getElementById("admin-app");
  const authForm = document.getElementById("auth-form");
  const pinInput = document.getElementById("admin-pin");
  const btnLock = document.getElementById("btn-lock");

  initPasswordToggles();
  checkLockoutStatus();
  getStoredAuthData().catch(() => {});

  const unlocked = sessionStorage.getItem("studio_auth") === "true";
  authScreen.style.display = unlocked ? "none" : "flex";
  adminApp.style.display = unlocked ? "flex" : "none";

  authForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (checkLockoutStatus()) return;
    const entered = pinInput.value.trim();
    if (!entered) return;
    if (await verifyPin(entered)) {
      localStorage.removeItem(ATTEMPTS_STORAGE_KEY);
      localStorage.removeItem(LOCKOUT_STORAGE_KEY);
      if (lockoutTimer) clearInterval(lockoutTimer);
      sessionStorage.setItem("studio_auth", "true");
      authScreen.style.display = "none";
      adminApp.style.display = "flex";
      pinInput.value = "";
      showToast("Portfolio Studio unlocked.", "success");
    } else {
      recordFailedAttempt();
      pinInput.value = "";
      pinInput.focus();
    }
  });

  btnLock?.addEventListener("click", () => {
    sessionStorage.removeItem("studio_auth");
    adminApp.style.display = "none";
    authScreen.style.display = "flex";
    if (pinInput) {
      pinInput.value = "";
      pinInput.type = "password";
    }
    checkLockoutStatus();
    showToast("Session locked.", "info");
  });

  document.getElementById("form-change-pin")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const curr = getVal("current-pin").trim();
    const next = getVal("new-pin").trim();
    const conf = getVal("confirm-pin").trim();

    if (!(await verifyPin(curr))) {
      showToast("Current PIN is incorrect.", "error");
      return;
    }
    if (next.length < 4 || next.length > 12) {
      showToast("New PIN must be between 4 and 12 characters.", "error");
      return;
    }
    if (next !== conf) {
      showToast("New PIN and confirmation do not match.", "error");
      return;
    }
    await storeSecurePin(next);
    e.target.reset();
    showToast("Security PIN updated.", "success");
  });
}

// =============================================================================
// 2. Tabs & Mobile Sidebar
// =============================================================================
const TAB_TITLES = {
  overview: ["Studio Overview", "Manage your redesigned portfolio and case-study pages in real time."],
  hero: ["Profile & Hero", "Edit your name, portrait, headlines, availability badge, focus areas, and CV link."],
  about: ["About & Education", "Update your introduction, highlights, coursework, and academic timeline."],
  experience: ["Work Experience", "Manage roles, companies, periods, and bullet points."],
  skills: ["Technical Expertise", "Organize skill categories and badges."],
  projects: ["Projects & Case Studies", "Reorder projects, edit case-study writeups, and configure SVG architecture diagrams."],
  contact: ["Contact & Email", "Update contact info, social profiles, and delivery service configuration."],
  sync: ["GitHub Sync & Backup", "Commit changes directly to src/data/portfolio.js or download backups."],
  settings: ["Security & PIN", "Update the PBKDF2-protected PIN for Portfolio Studio."]
};

function switchTab(tabId) {
  document.querySelectorAll(".nav-tab-btn").forEach((btn) => {
    btn.classList.toggle("is-active", btn.getAttribute("data-tab") === tabId);
  });
  document.querySelectorAll(".tab-pane").forEach((pane) => {
    pane.classList.toggle("is-active", pane.id === `tab-${tabId}`);
  });
  const meta = TAB_TITLES[tabId];
  if (meta) {
    setText("topbar-title", meta[0]);
    setText("topbar-subtitle", meta[1]);
  }
  closeMobileSidebar();
}

function closeMobileSidebar() {
  document.getElementById("admin-sidebar")?.classList.remove("is-open");
  document.getElementById("admin-sidebar-backdrop")?.classList.remove("is-open");
}

function initTabs() {
  document.querySelectorAll(".nav-tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.getAttribute("data-tab")));
  });
  document.querySelectorAll("[data-jump-tab]").forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.getAttribute("data-jump-tab")));
  });
  document.getElementById("admin-menu-open")?.addEventListener("click", () => {
    document.getElementById("admin-sidebar")?.classList.add("is-open");
    document.getElementById("admin-sidebar-backdrop")?.classList.add("is-open");
  });
  document.getElementById("admin-sidebar-backdrop")?.addEventListener("click", closeMobileSidebar);
}

// =============================================================================
// 3. Load & Populate All Sections
// =============================================================================
function cloneDeep(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function loadData() {
  currentData = cloneDeep(getActivePortfolioData());
  populateAll();
  updateOverview();
}

function updateOverview() {
  setText("count-projects", (currentData.projects || []).length);
  setText("count-experience", (currentData.experience || []).length);
  setText("count-education", (currentData.education || []).length);
  setText("count-skills", (currentData.skills || []).length);
  const hasLocal = Boolean(localStorage.getItem(PORTFOLIO_STORAGE_KEY));
  setText("stats-storage-state", hasLocal ? "Local Edits Active" : "Bundled Defaults");
}

function populateAll() {
  const p = currentData.profile || {};
  setVal("hero-name", p.name || "");
  setVal("hero-wordmark", p.wordmark || "LJ.");
  setVal("hero-headline", p.headline || "");
  setVal("hero-supporting", p.supportingHeadline || "");
  setVal("hero-description", p.description || "");
  setVal("hero-availability-label", (p.availability && p.availability.label) || "");
  const availCheck = document.getElementById("hero-availability-show");
  if (availCheck) availCheck.checked = Boolean(p.availability && p.availability.show);
  setVal("hero-institution", p.institution || "");
  setVal("hero-country", p.country || "");
  setVal("hero-cv-url", p.cvUrl || "");
  setVal("hero-cv-filename", p.cvFilename || "");
  setVal("hero-portrait-url", p.portrait || "");
  const portraitPreview = document.getElementById("hero-portrait-preview");
  if (portraitPreview) portraitPreview.src = p.portrait || "/assets/image.jpg";

  renderTagsList("hero-focus-manager", "hero-focus-input", (p.focusAreas = p.focusAreas || []));

  // About
  const a = currentData.about || {};
  setVal("about-lead", a.lead || "");
  renderAboutBlocks();
  renderAboutHighlights();
  renderTagsList("coursework-tags-manager", "coursework-tag-input", (a.coursework = a.coursework || []));

  // Education, Experience, Skills, Projects
  renderEducation();
  renderExperience();
  renderSkills();
  renderProjectsList();

  // Contact
  const c = currentData.contact || {};
  setVal("contact-heading", c.heading || "");
  setVal("contact-subheading", c.subheading || "");
  setVal("contact-description", c.description || "");
  setVal("contact-email", c.email || "");
  setVal("contact-phone", c.phone || "");
  setVal("contact-location", c.location || "");
  setVal("contact-github", (p.socials && p.socials.github) || "");
  setVal("contact-linkedin", (p.socials && p.socials.linkedin) || "");

  const es = c.emailService || {};
  setVal("contact-provider", es.provider || "web3forms");
  setVal("contact-recipient", es.recipientEmail || c.email || "");
  setVal("contact-access-key", es.accessKey || "");

  // Saved GitHub sync config
  try {
    const gh = JSON.parse(localStorage.getItem("studio_gh_config") || "{}");
    if (gh.token) setVal("gh-token", gh.token);
    if (gh.repo) setVal("gh-repo", gh.repo);
    if (gh.branch) setVal("gh-branch", gh.branch);
    if (gh.msg) setVal("gh-commit-msg", gh.msg);
  } catch {
    // ignore
  }
}

// --- Reusable Tags Component ---
function renderTagsList(containerId, inputId, arr) {
  const container = document.getElementById(containerId);
  const input = document.getElementById(inputId);
  if (!container || !input) return;

  container.querySelectorAll(".tag-badge").forEach((b) => b.remove());
  arr.forEach((tag, idx) => {
    const badge = document.createElement("span");
    badge.className = "tag-badge";
    badge.innerHTML = `${escapeHtml(tag)} <button type="button" class="tag-remove" aria-label="Remove ${escapeHtml(tag)}">&times;</button>`;
    badge.querySelector(".tag-remove").addEventListener("click", () => {
      arr.splice(idx, 1);
      renderTagsList(containerId, inputId, arr);
    });
    container.insertBefore(badge, input);
  });

  input.onkeydown = (e) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      const val = input.value.trim().replace(/^,|,$/g, "");
      if (val && !arr.includes(val)) {
        arr.push(val);
        input.value = "";
        renderTagsList(containerId, inputId, arr);
      }
    }
  };
}

// --- About Blocks ---
function renderAboutBlocks() {
  const wrap = document.getElementById("about-blocks-manager");
  if (!wrap) return;
  const blocks = (currentData.about.blocks = currentData.about.blocks || []);
  wrap.innerHTML = blocks
    .map(
      (b, idx) => `
      <div class="dynamic-item-card">
        <div class="form-grid">
          <div class="form-group full-width">
            <label class="form-label">Block Title</label>
            <input type="text" class="form-control ab-title" data-idx="${idx}" value="${escapeHtml(b.title)}">
          </div>
          <div class="form-group full-width">
            <label class="form-label">Body Text</label>
            <textarea class="form-control ab-body" data-idx="${idx}" rows="2">${escapeHtml(b.body)}</textarea>
          </div>
        </div>
      </div>`
    )
    .join("");
  wrap.querySelectorAll(".ab-title").forEach((el) =>
    el.addEventListener("input", () => {
      blocks[Number(el.dataset.idx)].title = el.value;
    })
  );
  wrap.querySelectorAll(".ab-body").forEach((el) =>
    el.addEventListener("input", () => {
      blocks[Number(el.dataset.idx)].body = el.value;
    })
  );
}

// --- About Highlights ---
function renderAboutHighlights() {
  const wrap = document.getElementById("about-highlights-manager");
  if (!wrap) return;
  const items = (currentData.about.highlights = currentData.about.highlights || []);
  wrap.innerHTML = items
    .map(
      (h, idx) => `
      <div class="dynamic-item-card">
        <div class="form-group" style="margin-bottom: 0.65rem;">
          <label class="form-label">Value</label>
          <input type="text" class="form-control hl-val" data-idx="${idx}" value="${escapeHtml(h.value)}">
        </div>
        <div class="form-group">
          <label class="form-label">Label</label>
          <input type="text" class="form-control hl-label" data-idx="${idx}" value="${escapeHtml(h.label)}">
        </div>
        <div class="dynamic-item-actions">
          <button type="button" class="btn btn-danger btn-sm hl-del" data-idx="${idx}">Delete</button>
        </div>
      </div>`
    )
    .join("");
  wrap.querySelectorAll(".hl-val").forEach((el) =>
    el.addEventListener("input", () => {
      items[Number(el.dataset.idx)].value = el.value;
    })
  );
  wrap.querySelectorAll(".hl-label").forEach((el) =>
    el.addEventListener("input", () => {
      items[Number(el.dataset.idx)].label = el.value;
    })
  );
  wrap.querySelectorAll(".hl-del").forEach((btn) =>
    btn.addEventListener("click", () => {
      items.splice(Number(btn.dataset.idx), 1);
      renderAboutHighlights();
    })
  );
}

// --- Education ---
function renderEducation() {
  const wrap = document.getElementById("education-items-manager");
  if (!wrap) return;
  const list = (currentData.education = currentData.education || []);
  wrap.innerHTML = list
    .map(
      (edu, idx) => `
      <div class="dynamic-item-card">
        <div class="form-grid">
          <div class="form-group">
            <label class="form-label">Degree / Qualification</label>
            <input type="text" class="form-control edu-deg" data-idx="${idx}" value="${escapeHtml(edu.degree)}">
          </div>
          <div class="form-group">
            <label class="form-label">Institution</label>
            <input type="text" class="form-control edu-inst" data-idx="${idx}" value="${escapeHtml(edu.institution)}">
          </div>
          <div class="form-group">
            <label class="form-label">Period</label>
            <input type="text" class="form-control edu-per" data-idx="${idx}" value="${escapeHtml(edu.period)}">
          </div>
          <div class="form-group">
            <label class="form-label">Badge (e.g. GPA: 3.70 or 3As)</label>
            <input type="text" class="form-control edu-badge" data-idx="${idx}" value="${escapeHtml(edu.badge || "")}">
          </div>
          <div class="form-group full-width">
            <label class="form-label">Notes (optional)</label>
            <textarea class="form-control edu-notes" data-idx="${idx}" rows="2">${escapeHtml(edu.notes || "")}</textarea>
          </div>
        </div>
        <div class="dynamic-item-actions">
          <button type="button" class="btn btn-danger btn-sm edu-del" data-idx="${idx}">Delete Entry</button>
        </div>
      </div>`
    )
    .join("");
  wrap.querySelectorAll(".edu-deg").forEach((el) =>
    el.addEventListener("input", () => (list[Number(el.dataset.idx)].degree = el.value))
  );
  wrap.querySelectorAll(".edu-inst").forEach((el) =>
    el.addEventListener("input", () => (list[Number(el.dataset.idx)].institution = el.value))
  );
  wrap.querySelectorAll(".edu-per").forEach((el) =>
    el.addEventListener("input", () => (list[Number(el.dataset.idx)].period = el.value))
  );
  wrap.querySelectorAll(".edu-badge").forEach((el) =>
    el.addEventListener("input", () => (list[Number(el.dataset.idx)].badge = el.value))
  );
  wrap.querySelectorAll(".edu-notes").forEach((el) =>
    el.addEventListener("input", () => (list[Number(el.dataset.idx)].notes = el.value))
  );
  wrap.querySelectorAll(".edu-del").forEach((btn) =>
    btn.addEventListener("click", () => {
      list.splice(Number(btn.dataset.idx), 1);
      renderEducation();
      updateOverview();
    })
  );
}

// --- Experience ---
function renderExperience() {
  const wrap = document.getElementById("experience-items-manager");
  if (!wrap) return;
  const list = (currentData.experience = currentData.experience || []);
  wrap.innerHTML = list
    .map(
      (exp, idx) => `
      <div class="dynamic-item-card">
        <div class="form-grid">
          <div class="form-group">
            <label class="form-label">Role Title</label>
            <input type="text" class="form-control exp-title" data-idx="${idx}" value="${escapeHtml(exp.title)}">
          </div>
          <div class="form-group">
            <label class="form-label">Role Focus (optional)</label>
            <input type="text" class="form-control exp-role" data-idx="${idx}" value="${escapeHtml(exp.roleDetail || "")}">
          </div>
          <div class="form-group">
            <label class="form-label">Company</label>
            <input type="text" class="form-control exp-comp" data-idx="${idx}" value="${escapeHtml(exp.company)}">
          </div>
          <div class="form-group">
            <label class="form-label">Company URL (optional)</label>
            <input type="url" class="form-control exp-url" data-idx="${idx}" value="${escapeHtml(exp.companyUrl || "")}">
          </div>
          <div class="form-group full-width">
            <label class="form-label">Period</label>
            <input type="text" class="form-control exp-per" data-idx="${idx}" value="${escapeHtml(exp.period)}">
          </div>
          <div class="form-group full-width">
            <label class="form-label">Bullet Points <span class="form-label-hint">One per line</span></label>
            <textarea class="form-control exp-det" data-idx="${idx}" rows="3">${(exp.details || []).map(escapeHtml).join("\n")}</textarea>
          </div>
        </div>
        <div class="dynamic-item-actions">
          <button type="button" class="btn btn-danger btn-sm exp-del" data-idx="${idx}">Delete Experience</button>
        </div>
      </div>`
    )
    .join("");
  wrap.querySelectorAll(".exp-title").forEach((el) =>
    el.addEventListener("input", () => (list[Number(el.dataset.idx)].title = el.value))
  );
  wrap.querySelectorAll(".exp-role").forEach((el) =>
    el.addEventListener("input", () => (list[Number(el.dataset.idx)].roleDetail = el.value))
  );
  wrap.querySelectorAll(".exp-comp").forEach((el) =>
    el.addEventListener("input", () => (list[Number(el.dataset.idx)].company = el.value))
  );
  wrap.querySelectorAll(".exp-url").forEach((el) =>
    el.addEventListener("input", () => (list[Number(el.dataset.idx)].companyUrl = el.value))
  );
  wrap.querySelectorAll(".exp-per").forEach((el) =>
    el.addEventListener("input", () => (list[Number(el.dataset.idx)].period = el.value))
  );
  wrap.querySelectorAll(".exp-det").forEach((el) =>
    el.addEventListener("input", () => {
      list[Number(el.dataset.idx)].details = el.value
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean);
    })
  );
  wrap.querySelectorAll(".exp-del").forEach((btn) =>
    btn.addEventListener("click", () => {
      list.splice(Number(btn.dataset.idx), 1);
      renderExperience();
      updateOverview();
    })
  );
}

// --- Skills ---
function renderSkills() {
  const wrap = document.getElementById("skills-categories-manager");
  if (!wrap) return;
  const list = (currentData.skills = currentData.skills || []);
  wrap.innerHTML = list
    .map(
      (cat, idx) => `
      <div class="dynamic-item-card">
        <div class="form-group" style="margin-bottom: 0.85rem;">
          <label class="form-label">Category Name</label>
          <input type="text" class="form-control sk-cat" data-idx="${idx}" value="${escapeHtml(cat.category)}">
        </div>
        <div class="form-group">
          <label class="form-label">Skills <span class="form-label-hint">Press Enter to add</span></label>
          <div class="tags-manager" id="sk-tags-${idx}">
            <input type="text" id="sk-input-${idx}" class="tag-input" placeholder="Add skill...">
          </div>
        </div>
        <div class="dynamic-item-actions">
          <button type="button" class="btn btn-danger btn-sm sk-del" data-idx="${idx}">Delete Category</button>
        </div>
      </div>`
    )
    .join("");
  list.forEach((cat, idx) => {
    cat.items = cat.items || [];
    renderTagsList(`sk-tags-${idx}`, `sk-input-${idx}`, cat.items);
  });
  wrap.querySelectorAll(".sk-cat").forEach((el) =>
    el.addEventListener("input", () => (list[Number(el.dataset.idx)].category = el.value))
  );
  wrap.querySelectorAll(".sk-del").forEach((btn) =>
    btn.addEventListener("click", () => {
      list.splice(Number(btn.dataset.idx), 1);
      renderSkills();
      updateOverview();
    })
  );
}

// --- Projects List (Drag & Drop) ---
function renderProjectsList() {
  const wrap = document.getElementById("projects-manager-list");
  if (!wrap) return;
  const list = (currentData.projects = currentData.projects || []);
  wrap.innerHTML = "";

  list.forEach((proj, idx) => {
    const row = document.createElement("div");
    row.className = "project-item-row";
    row.draggable = true;
    row.dataset.slug = proj.slug || `proj-${idx}`;

    row.innerHTML = `
      <span class="project-drag-handle" title="Drag to reorder" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="currentColor"><circle cx="9" cy="6" r="1.5"/><circle cx="15" cy="6" r="1.5"/><circle cx="9" cy="12" r="1.5"/><circle cx="15" cy="12" r="1.5"/><circle cx="9" cy="18" r="1.5"/><circle cx="15" cy="18" r="1.5"/></svg>
      </span>
      <div class="project-row-thumb">
        ${proj.image ? `<img src="${escapeHtml(proj.image)}" alt="${escapeHtml(proj.title)}">` : "No img"}
      </div>
      <div class="project-row-info">
        <div class="project-row-title">
          <span>${escapeHtml(proj.title)}</span>
          <span class="project-row-cat-badge">${escapeHtml(proj.category || "web")}</span>
          <span style="font-family:var(--font-mono);font-size:0.74rem;color:var(--text-muted);">${escapeHtml(proj.year || "")}</span>
        </div>
        <p class="project-row-desc">${escapeHtml(proj.summary || "")}</p>
      </div>
      <div class="project-row-actions">
        ${proj.caseStudyUrl ? `<a href="${escapeHtml(proj.caseStudyUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-sm">View &nearr;</a>` : ""}
        <button type="button" class="btn btn-secondary btn-sm btn-edit-proj">Edit</button>
        <button type="button" class="btn btn-danger btn-sm btn-del-proj">Drop</button>
      </div>
    `;

    row.addEventListener("dragstart", (e) => {
      dragSrcEl = row;
      row.classList.add("dragging");
      e.dataTransfer.effectAllowed = "move";
    });
    row.addEventListener("dragover", (e) => {
      e.preventDefault();
      const target = e.target.closest(".project-item-row");
      if (target && target !== dragSrcEl) {
        const rect = target.getBoundingClientRect();
        const after = (e.clientY - rect.top) / rect.height > 0.5;
        wrap.insertBefore(dragSrcEl, after ? target.nextSibling : target);
      }
    });
    row.addEventListener("dragend", () => {
      row.classList.remove("dragging");
      const reordered = [];
      wrap.querySelectorAll(".project-item-row").forEach((el) => {
        const found = list.find((p) => (p.slug || "") === el.dataset.slug);
        if (found) reordered.push(found);
      });
      if (reordered.length === list.length) {
        reordered.forEach((p, i) => {
          p.number = String(i + 1).padStart(2, "0");
        });
        currentData.projects = reordered;
        renderProjectsList();
        showToast("Project order updated. Click Save Changes to persist.", "info");
      }
    });

    row.querySelector(".btn-edit-proj").addEventListener("click", () => openProjectModal(idx));
    row.querySelector(".btn-del-proj").addEventListener("click", () => {
      if (confirm(`Remove project "${proj.title}" from the portfolio?`)) {
        list.splice(idx, 1);
        list.forEach((p, i) => (p.number = String(i + 1).padStart(2, "0")));
        renderProjectsList();
        updateOverview();
        showToast(`Removed "${proj.title}".`, "info");
      }
    });

    wrap.appendChild(row);
  });
}

// =============================================================================
// 4. Project & Case Study + Diagram Modal
// =============================================================================
function openProjectModal(index) {
  editingProjectIndex = index;
  const modal = document.getElementById("modal-project");
  const isNew = index < 0;
  const proj = isNew
    ? {
        slug: `project-${Date.now()}`,
        number: String((currentData.projects || []).length + 1).padStart(2, "0"),
        title: "",
        shortTitle: "",
        category: "web",
        categoryLabel: "",
        year: String(new Date().getFullYear()),
        teamContext: "",
        image: "",
        imageAlt: "",
        summary: "",
        tags: [],
        githubUrl: "",
        githubRepo: "",
        liveUrl: "",
        caseStudyUrl: "",
        overview: "",
        problem: "",
        objectives: [],
        implementation: [],
        contributionNote: "",
        diagram: { id: "", title: "", description: "", note: "", nodes: [] }
      }
    : currentData.projects[index];

  setText("modal-project-title", isNew ? "Add New Project" : `Edit: ${proj.shortTitle || proj.title}`);
  setVal("proj-title", proj.title || "");
  setVal("proj-short-title", proj.shortTitle || "");
  setVal("proj-slug", proj.slug || "");
  setVal("proj-category", proj.category || "web");
  setVal("proj-category-label", proj.categoryLabel || "");
  setVal("proj-year", proj.year || "");
  setVal("proj-team", proj.teamContext || "");
  setVal("proj-img-url", proj.image || "");
  setVal("proj-img-alt", proj.imageAlt || "");
  setVal("proj-summary", proj.summary || "");
  setVal("proj-gh-repo", proj.githubRepo || "");
  setVal("proj-gh-url", proj.githubUrl || "");
  setVal("proj-live-url", proj.liveUrl || "");

  setVal("proj-overview", proj.overview || "");
  setVal("proj-problem", proj.problem || "");
  setVal("proj-objectives", (proj.objectives || []).join("\n"));
  setVal("proj-implementation", (proj.implementation || []).join("\n"));
  setVal("proj-contribution", proj.contributionNote || "");

  const diag = proj.diagram || {};
  setVal("proj-diag-title", diag.title || "");
  setVal("proj-diag-note", diag.note || "");

  editingProjectTags = [...(proj.tags || [])];
  renderTagsList("proj-tags-manager", "proj-tag-input", editingProjectTags);

  editingDiagramNodes = cloneDeep(diag.nodes || []);
  renderDiagramNodesEditor();

  updateProjPreview(proj.image);

  modal.classList.add("is-open");
  modal.setAttribute("aria-hidden", "false");
  document.body.style.overflow = "hidden";
}

function closeProjectModal() {
  const modal = document.getElementById("modal-project");
  modal.classList.remove("is-open");
  modal.setAttribute("aria-hidden", "true");
  document.body.style.overflow = "";
}

function updateProjPreview(url) {
  const box = document.getElementById("proj-img-preview-box");
  if (!box) return;
  if (url) {
    box.innerHTML = `<img src="${escapeHtml(url)}" alt="Banner preview">`;
  } else {
    box.textContent = "No image";
  }
}

function renderDiagramNodesEditor() {
  const wrap = document.getElementById("proj-diagram-nodes-list");
  if (!wrap) return;
  if (!editingDiagramNodes.length) {
    wrap.innerHTML = `<p style="font-size:0.86rem;color:var(--text-muted);">No architecture nodes yet. Click "+ Add Node" to build the diagram.</p>`;
    return;
  }
  wrap.innerHTML = editingDiagramNodes
    .map(
      (n, idx) => `
      <div class="diagram-node-row">
        <input type="text" class="form-control dn-label" data-idx="${idx}" placeholder="Node Label" value="${escapeHtml(n.label || "")}">
        <input type="text" class="form-control dn-sub" data-idx="${idx}" placeholder="Subtitle" value="${escapeHtml(n.sub || "")}">
        <select class="form-control dn-kind" data-idx="${idx}">
          ${["source", "core", "service", "data", "client"]
            .map((k) => `<option value="${k}"${n.kind === k ? " selected" : ""}>${k}</option>`)
            .join("")}
        </select>
        <button type="button" class="btn btn-danger btn-sm dn-del" data-idx="${idx}" aria-label="Remove node">&times;</button>
      </div>`
    )
    .join("");
  wrap.querySelectorAll(".dn-label").forEach((el) =>
    el.addEventListener("input", () => (editingDiagramNodes[Number(el.dataset.idx)].label = el.value))
  );
  wrap.querySelectorAll(".dn-sub").forEach((el) =>
    el.addEventListener("input", () => (editingDiagramNodes[Number(el.dataset.idx)].sub = el.value))
  );
  wrap.querySelectorAll(".dn-kind").forEach((el) =>
    el.addEventListener("change", () => (editingDiagramNodes[Number(el.dataset.idx)].kind = el.value))
  );
  wrap.querySelectorAll(".dn-del").forEach((btn) =>
    btn.addEventListener("click", () => {
      editingDiagramNodes.splice(Number(btn.dataset.idx), 1);
      renderDiagramNodesEditor();
    })
  );
}

function saveProjectFromModal() {
  const title = getVal("proj-title").trim();
  const summary = getVal("proj-summary").trim();
  if (!title || !summary) {
    showToast("Project Title and Card Summary are required.", "error");
    return;
  }

  const slug =
    getVal("proj-slug")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, "-")
      .replace(/^-|-$/g, "") || `project-${Date.now()}`;

  const existing = editingProjectIndex >= 0 ? currentData.projects[editingProjectIndex] : null;
  const payload = {
    slug,
    number: existing ? existing.number : String(currentData.projects.length + 1).padStart(2, "0"),
    title,
    shortTitle: getVal("proj-short-title").trim() || title,
    category: getVal("proj-category"),
    categoryLabel: getVal("proj-category-label").trim(),
    year: getVal("proj-year").trim(),
    teamContext: getVal("proj-team").trim(),
    image: getVal("proj-img-url").trim(),
    imageAlt: getVal("proj-img-alt").trim() || title,
    summary,
    tags: [...editingProjectTags],
    githubRepo: getVal("proj-gh-repo").trim(),
    githubUrl: getVal("proj-gh-url").trim(),
    liveUrl: getVal("proj-live-url").trim(),
    caseStudyUrl: (existing && existing.caseStudyUrl) || `/projects/${slug}/`,
    overview: getVal("proj-overview").trim(),
    problem: getVal("proj-problem").trim(),
    objectives: getVal("proj-objectives")
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean),
    implementation: getVal("proj-implementation")
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean),
    contributionNote: getVal("proj-contribution").trim(),
    diagram: {
      id: slug,
      title: getVal("proj-diag-title").trim() || `${title} Architecture`,
      description: `${title} system architecture diagram.`,
      note: getVal("proj-diag-note").trim(),
      nodes: editingDiagramNodes.filter((n) => n.label && n.label.trim())
    }
  };

  if (editingProjectIndex >= 0) {
    currentData.projects[editingProjectIndex] = payload;
    showToast(`Updated "${title}". Click Save Changes to persist.`, "success");
  } else {
    currentData.projects.push(payload);
    currentData.projects.forEach((p, i) => (p.number = String(i + 1).padStart(2, "0")));
    showToast(`Added "${title}". Click Save Changes to persist.`, "success");
  }

  closeProjectModal();
  renderProjectsList();
  updateOverview();
}

// =============================================================================
// 5. Image Compression Utility
// =============================================================================
function compressImage(file, maxW, maxH, cb) {
  const reader = new FileReader();
  reader.onload = (ev) => {
    const img = new Image();
    img.onload = () => {
      let { width, height } = img;
      if (width > maxW) {
        height = Math.round((height * maxW) / width);
        width = maxW;
      }
      if (height > maxH) {
        width = Math.round((width * maxH) / height);
        height = maxH;
      }
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      canvas.getContext("2d").drawImage(img, 0, 0, width, height);
      cb(canvas.toDataURL("image/jpeg", 0.85));
    };
    img.src = ev.target.result;
  };
  reader.readAsDataURL(file);
}

// =============================================================================
// 6. Save, Export, Import, Code Generation & GitHub Sync
// =============================================================================
function collectFormFieldsIntoState() {
  currentData.profile = currentData.profile || {};
  currentData.profile.name = getVal("hero-name").trim();
  currentData.profile.wordmark = getVal("hero-wordmark").trim() || "LJ.";
  currentData.profile.headline = getVal("hero-headline").trim();
  currentData.profile.supportingHeadline = getVal("hero-supporting").trim();
  currentData.profile.description = getVal("hero-description").trim();
  currentData.profile.availability = {
    show: Boolean(document.getElementById("hero-availability-show")?.checked),
    label: getVal("hero-availability-label").trim()
  };
  currentData.profile.institution = getVal("hero-institution").trim();
  currentData.profile.country = getVal("hero-country").trim();
  currentData.profile.cvUrl = getVal("hero-cv-url").trim();
  currentData.profile.cvFilename = getVal("hero-cv-filename").trim();
  currentData.profile.portrait = getVal("hero-portrait-url").trim();
  currentData.profile.socials = {
    github: getVal("contact-github").trim(),
    linkedin: getVal("contact-linkedin").trim()
  };

  currentData.about = currentData.about || {};
  currentData.about.lead = getVal("about-lead").trim();

  currentData.contact = currentData.contact || {};
  currentData.contact.heading = getVal("contact-heading").trim();
  currentData.contact.subheading = getVal("contact-subheading").trim();
  currentData.contact.description = getVal("contact-description").trim();
  currentData.contact.email = getVal("contact-email").trim();
  currentData.contact.phone = getVal("contact-phone").trim();
  currentData.contact.location = getVal("contact-location").trim();
  currentData.contact.emailService = {
    provider: getVal("contact-provider") || "web3forms",
    recipientEmail: getVal("contact-recipient").trim() || getVal("contact-email").trim(),
    accessKey: getVal("contact-access-key").trim()
  };
}

function generatePortfolioModuleCode(data) {
  return `/**
 * Centralized Portfolio Data Module
 * Generated via Portfolio Studio CMS v2.0 on ${new Date().toISOString()}
 */

export const portfolioData = ${JSON.stringify(data, null, 2)};

export const PORTFOLIO_STORAGE_KEY = "${PORTFOLIO_STORAGE_KEY}";

export function getProjectBySlug(slug) {
  return portfolioData.projects.find((p) => p.slug === slug) || null;
}

export function getActivePortfolioData() {
  try {
    const raw = localStorage.getItem(PORTFOLIO_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        return {
          ...portfolioData,
          ...parsed,
          profile: {
            ...portfolioData.profile,
            ...(parsed.profile || {}),
            availability: {
              ...portfolioData.profile.availability,
              ...((parsed.profile && parsed.profile.availability) || {})
            },
            socials: {
              ...portfolioData.profile.socials,
              ...((parsed.profile && parsed.profile.socials) || {})
            }
          },
          about: {
            ...portfolioData.about,
            ...(parsed.about || {})
          },
          contact: {
            ...portfolioData.contact,
            ...(parsed.contact || {}),
            emailService: {
              ...portfolioData.contact.emailService,
              ...((parsed.contact && parsed.contact.emailService) || {})
            }
          },
          skills: Array.isArray(parsed.skills) ? parsed.skills : portfolioData.skills,
          experience: Array.isArray(parsed.experience) ? parsed.experience : portfolioData.experience,
          education: Array.isArray(parsed.education) ? parsed.education : portfolioData.education,
          projectCategories: Array.isArray(parsed.projectCategories)
            ? parsed.projectCategories
            : portfolioData.projectCategories,
          projects: Array.isArray(parsed.projects) ? parsed.projects : portfolioData.projects
        };
      }
    }
  } catch {
    // Fallback silently to bundled defaults
  }
  return portfolioData;
}

export function getActiveProjectBySlug(slug) {
  const data = getActivePortfolioData();
  return data.projects.find((p) => p.slug === slug) || null;
}
`;
}

async function syncToGitHub() {
  const token = getVal("gh-token").trim();
  const repo = getVal("gh-repo").trim();
  const branch = getVal("gh-branch").trim() || "main";
  const msg = getVal("gh-commit-msg").trim() || "Update portfolio content via Portfolio Studio CMS";
  const statusEl = document.getElementById("gh-sync-status");
  const btn = document.getElementById("btn-github-sync");

  if (!token) return showToast("Please enter a GitHub Personal Access Token.", "error");
  if (!repo || !repo.includes("/")) return showToast("Repository must be in owner/repo format.", "error");

  localStorage.setItem("studio_gh_config", JSON.stringify({ token, repo, branch, msg }));
  collectFormFieldsIntoState();
  localStorage.setItem(PORTFOLIO_STORAGE_KEY, JSON.stringify(currentData));
  updateOverview();

  const targetFile = "src/data/portfolio.js";
  btn.disabled = true;
  btn.textContent = "Syncing...";
  if (statusEl) {
    statusEl.className = "inline-status";
    statusEl.textContent = `Fetching current SHA for ${targetFile}...`;
  }

  try {
    const code = generatePortfolioModuleCode(currentData);
    const bytes = new TextEncoder().encode(code);
    let binary = "";
    bytes.forEach((b) => (binary += String.fromCharCode(b)));
    const encoded = btoa(binary);

    const getRes = await fetch(
      `https://api.github.com/repos/${repo}/contents/${targetFile}?ref=${encodeURIComponent(branch)}`,
      { headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json" } }
    );
    let sha = null;
    if (getRes.ok) {
      const json = await getRes.json();
      sha = json.sha;
    }

    const body = { message: msg, content: encoded, branch };
    if (sha) body.sha = sha;

    const putRes = await fetch(`https://api.github.com/repos/${repo}/contents/${targetFile}`, {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github+json",
        "Content-Type": "application/json"
      },
      body: JSON.stringify(body)
    });

    if (!putRes.ok) {
      const err = await putRes.json().catch(() => ({}));
      throw new Error(err.message || `HTTP ${putRes.status}`);
    }

    showToast("Committed src/data/portfolio.js to GitHub!", "success");
    if (statusEl) {
      statusEl.className = "inline-status ok";
      statusEl.textContent = "Commit successful — GitHub Pages will rebuild shortly.";
    }
  } catch (err) {
    showToast(`GitHub sync failed: ${err.message}`, "error");
    if (statusEl) {
      statusEl.className = "inline-status err";
      statusEl.textContent = `Sync failed: ${err.message}`;
    }
  } finally {
    btn.disabled = false;
    btn.textContent = "Commit & Sync src/data/portfolio.js";
  }
}

function initActions() {
  // Portrait upload & live preview
  document.getElementById("hero-portrait-url")?.addEventListener("input", (e) => {
    const img = document.getElementById("hero-portrait-preview");
    if (img) img.src = e.target.value.trim() || "/assets/image.jpg";
  });
  document.getElementById("hero-portrait-file")?.addEventListener("change", (e) => {
    const file = e.target.files[0];
    if (!file) return;
    compressImage(file, 780, 975, (dataUrl) => {
      setVal("hero-portrait-url", dataUrl);
      const img = document.getElementById("hero-portrait-preview");
      if (img) img.src = dataUrl;
      showToast("Portrait updated. Click Save Changes to persist.", "success");
    });
  });

  // Dynamic Add Buttons
  document.getElementById("btn-add-highlight")?.addEventListener("click", () => {
    currentData.about.highlights.push({ value: "0", label: "New Stat" });
    renderAboutHighlights();
  });
  document.getElementById("btn-add-education")?.addEventListener("click", () => {
    currentData.education.push({
      id: `edu-${Date.now()}`,
      degree: "New Qualification",
      institution: "Institution Name",
      period: "2026",
      badge: "",
      notes: ""
    });
    renderEducation();
    updateOverview();
  });
  document.getElementById("btn-add-experience")?.addEventListener("click", () => {
    currentData.experience.push({
      id: `exp-${Date.now()}`,
      title: "New Role",
      roleDetail: "",
      company: "Company Name",
      companyUrl: "",
      period: "2026",
      details: ["Key responsibility or achievement."]
    });
    renderExperience();
    updateOverview();
  });
  document.getElementById("btn-add-skill-cat")?.addEventListener("click", () => {
    currentData.skills.push({
      id: `skill-${Date.now()}`,
      category: "New Category",
      items: []
    });
    renderSkills();
    updateOverview();
  });
  document.getElementById("btn-add-project")?.addEventListener("click", () => openProjectModal(-1));

  // Project Modal Events
  document.getElementById("btn-close-project-modal")?.addEventListener("click", closeProjectModal);
  document.getElementById("btn-cancel-project-modal")?.addEventListener("click", closeProjectModal);
  document.getElementById("btn-save-project")?.addEventListener("click", saveProjectFromModal);
  document.getElementById("btn-add-diagram-node")?.addEventListener("click", () => {
    editingDiagramNodes.push({ label: "New Layer", sub: "Component detail", kind: "service" });
    renderDiagramNodesEditor();
  });
  document.getElementById("proj-img-url")?.addEventListener("input", (e) => updateProjPreview(e.target.value.trim()));
  document.getElementById("proj-img-file")?.addEventListener("change", (e) => {
    const file = e.target.files[0];
    if (!file) return;
    compressImage(file, 960, 480, (dataUrl) => {
      setVal("proj-img-url", dataUrl);
      updateProjPreview(dataUrl);
      showToast("Banner image loaded and compressed.", "success");
    });
  });

  // Close project modal on Escape or backdrop click
  document.getElementById("modal-project")?.addEventListener("click", (e) => {
    if (e.target.id === "modal-project") closeProjectModal();
  });
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && document.getElementById("modal-project")?.classList.contains("is-open")) {
      closeProjectModal();
    }
  });

  // Save All
  document.getElementById("btn-save-all")?.addEventListener("click", () => {
    collectFormFieldsIntoState();
    try {
      localStorage.setItem(PORTFOLIO_STORAGE_KEY, JSON.stringify(currentData));
      updateOverview();
      showToast("Changes saved locally! Reload the portfolio to preview.", "success");
    } catch (err) {
      showToast(`Failed to save (storage quota?): ${err.message}`, "error");
    }
  });

  // Export JSON
  document.getElementById("btn-export-json")?.addEventListener("click", () => {
    collectFormFieldsIntoState();
    downloadFile(JSON.stringify(currentData, null, 2), "portfolio-data.json", "application/json");
    showToast("Exported portfolio-data.json.", "success");
  });

  // Import JSON
  document.getElementById("input-import-json")?.addEventListener("change", (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const parsed = JSON.parse(ev.target.result);
        if (!parsed.profile || !Array.isArray(parsed.projects)) {
          showToast("Invalid v2 portfolio JSON format.", "error");
          return;
        }
        currentData = parsed;
        localStorage.setItem(PORTFOLIO_STORAGE_KEY, JSON.stringify(currentData));
        populateAll();
        updateOverview();
        showToast("Imported portfolio JSON successfully!", "success");
      } catch {
        showToast("Failed to parse JSON file.", "error");
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  });

  // Download portfolio.js
  document.getElementById("btn-download-portfoliojs")?.addEventListener("click", () => {
    collectFormFieldsIntoState();
    downloadFile(generatePortfolioModuleCode(currentData), "portfolio.js", "text/javascript");
    showToast("Downloaded portfolio.js (place in src/data/portfolio.js).", "success");
  });

  // Reset Defaults
  document.getElementById("btn-reset-defaults")?.addEventListener("click", () => {
    if (confirm("Clear all local edits and revert to the bundled default portfolio data?")) {
      localStorage.removeItem(PORTFOLIO_STORAGE_KEY);
      currentData = cloneDeep(portfolioData);
      populateAll();
      updateOverview();
      showToast("Reset to bundled defaults.", "info");
    }
  });

  // GitHub Sync
  document.getElementById("btn-github-sync")?.addEventListener("click", syncToGitHub);

  // Test Email Dispatch
  document.getElementById("btn-test-email")?.addEventListener("click", async () => {
    const provider = getVal("contact-provider");
    const key = getVal("contact-access-key").trim();
    const recipient = getVal("contact-recipient").trim() || getVal("contact-email").trim();
    const status = document.getElementById("test-email-status");
    if (provider === "mailto") {
      if (status) {
        status.className = "inline-status";
        status.textContent = "Mailto fallback active (no API test needed).";
      }
      return;
    }
    if (!key) {
      showToast("Enter an Access Key / Form ID first.", "error");
      return;
    }
    if (status) {
      status.className = "inline-status";
      status.textContent = "Sending test message...";
    }
    try {
      let res;
      let ok = false;
      if (provider === "formspree") {
        const endpoint = key.startsWith("http") ? key : `https://formspree.io/f/${key}`;
        res = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({
            name: "Portfolio Studio Test",
            email: recipient,
            subject: "Portfolio Studio v2 Email Test",
            message: "Test message from your Portfolio Studio Admin Portal."
          })
        });
        ok = res.ok;
      } else {
        res = await fetch("https://api.web3forms.com/submit", {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({
            access_key: key,
            name: "Portfolio Studio Test",
            email: recipient,
            subject: "Portfolio Studio v2 Email Test",
            message: "Test message from your Portfolio Studio Admin Portal.",
            from_name: "Portfolio Studio v2"
          })
        });
        const data = await res.json().catch(() => ({}));
        ok = res.ok && Boolean(data.success);
      }
      if (ok) {
        showToast("Test email delivered! Check your inbox.", "success");
        if (status) {
          status.className = "inline-status ok";
          status.textContent = "Delivered!";
        }
      } else {
        showToast("Test dispatch failed. Check your key.", "error");
        if (status) {
          status.className = "inline-status err";
          status.textContent = "Failed";
        }
      }
    } catch {
      showToast("Network error during email test.", "error");
      if (status) {
        status.className = "inline-status err";
        status.textContent = "Network error";
      }
    }
  });
}

// =============================================================================
// 7. Helpers
// =============================================================================
function getVal(id) {
  const el = document.getElementById(id);
  return el ? el.value : "";
}
function setVal(id, v) {
  const el = document.getElementById(id);
  if (el) el.value = v;
}
function setText(id, v) {
  const el = document.getElementById(id);
  if (el) el.textContent = String(v);
}
function downloadFile(content, filename, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
function showToast(msg, type = "info") {
  const container = document.getElementById("toast-container");
  if (!container) return;
  const t = document.createElement("div");
  t.className = `toast ${type}`;
  t.textContent = msg;
  container.appendChild(t);
  setTimeout(() => t.remove(), 3500);
}

// Boot
document.addEventListener("DOMContentLoaded", () => {
  initThemeToggle();
  initAuth();
  initTabs();
  loadData();
  initActions();
});
