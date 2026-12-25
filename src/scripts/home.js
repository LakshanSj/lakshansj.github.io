/**
 * Homepage Entry Script
 * Hydrates live changes from Portfolio Studio CMS (localStorage) over static HTML,
 * and wires navigation, scrollspy, project filtering, GitHub metadata hydration,
 * theme toggle, mobile drawer, scroll reveal, and contact form.
 */

import { getActivePortfolioData } from "../data/portfolio.js";
import {
  escapeHtml,
  initAdminShortcut,
  initHeaderScroll,
  initMobileMenu,
  initScrollReveal,
  initThemeToggle
} from "./theme.js";
import { fetchRepoMetadata, formatShortDate } from "./github.js";
import { initContactForm } from "./contact.js";

const GITHUB_ICON = `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.1.79-.25.79-.56 0-.27-.01-1.18-.02-2.14-3.2.69-3.87-1.36-3.87-1.36-.52-1.33-1.28-1.69-1.28-1.69-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.76 2.7 1.25 3.36.96.1-.75.4-1.25.73-1.54-2.55-.29-5.24-1.28-5.24-5.68 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.04 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.78 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.58.23 2.75.11 3.04.74.81 1.19 1.83 1.19 3.09 0 4.41-2.69 5.39-5.26 5.67.41.35.78 1.05.78 2.12 0 1.53-.01 2.76-.01 3.14 0 .31.21.67.8.56A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z"/></svg>`;
const ARROW_UP_RIGHT = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="7" y1="17" x2="17" y2="7"></line><polyline points="7 7 17 7 17 17"></polyline></svg>`;

function setText(selector, value) {
  if (value === undefined || value === null) return;
  document.querySelectorAll(selector).forEach((el) => {
    el.textContent = value;
  });
}

function hydrateHomepage(data) {
  if (!data) return;

  // Profile & Hero
  const p = data.profile || {};
  if (p.wordmark) {
    const clean = p.wordmark.endsWith(".") ? p.wordmark.slice(0, -1) : p.wordmark;
    const dot = p.wordmark.endsWith(".") ? "." : "";
    document.querySelectorAll(".wordmark").forEach((el) => {
      el.innerHTML = `${escapeHtml(clean)}<span class="wordmark-dot">${escapeHtml(dot)}</span>`;
    });
  }
  setText("[data-hero-name]", p.name);
  setText("[data-hero-headline]", p.headline);
  setText("[data-hero-supporting]", p.supportingHeadline);
  setText("[data-hero-description]", p.description);

  const badge = document.querySelector("[data-availability-badge]");
  if (badge) {
    const avail = p.availability || {};
    if (!avail.show || !avail.label) {
      badge.style.display = "none";
    } else {
      badge.style.display = "";
      setText("[data-availability-label]", avail.label);
    }
  }

  const focusContainer = document.querySelector("[data-hero-tags]");
  if (focusContainer && Array.isArray(p.focusAreas)) {
    focusContainer.innerHTML = p.focusAreas
      .map((tag, i) => `<span class="tag${i === 0 ? " tag-accent" : ""}">${escapeHtml(tag)}</span>`)
      .join("");
  }

  if (p.institution || p.country) {
    const parts = [p.institution, p.country].filter(Boolean).join(" · ");
    setText("[data-hero-inst]", parts);
  }

  document.querySelectorAll("[data-cv-link]").forEach((el) => {
    if (p.cvUrl) el.setAttribute("href", p.cvUrl);
    if (p.cvFilename) el.setAttribute("download", p.cvFilename);
  });

  const portrait = document.querySelector("[data-hero-portrait]");
  if (portrait && p.portrait) {
    portrait.setAttribute("src", p.portrait);
    if (p.portraitAlt) portrait.setAttribute("alt", p.portraitAlt);
  }

  if (p.socials) {
    document.querySelectorAll("[data-social-github]").forEach((el) => {
      if (p.socials.github) el.setAttribute("href", p.socials.github);
    });
    document.querySelectorAll("[data-social-linkedin]").forEach((el) => {
      if (p.socials.linkedin) el.setAttribute("href", p.socials.linkedin);
    });
  }

  // About
  const a = data.about || {};
  setText("[data-about-lead]", a.lead);

  const blocksEl = document.querySelector("[data-about-blocks]");
  if (blocksEl && Array.isArray(a.blocks)) {
    blocksEl.innerHTML = a.blocks
      .map(
        (b) => `
        <article class="card about-block">
          <h3 class="about-block-title">${escapeHtml(b.title)}</h3>
          <p>${escapeHtml(b.body)}</p>
        </article>`
      )
      .join("");
  }

  const highlightsEl = document.querySelector("[data-about-highlights]");
  if (highlightsEl && Array.isArray(a.highlights)) {
    highlightsEl.innerHTML = a.highlights
      .map(
        (h) => `
        <div class="highlight-card">
          <span class="highlight-value">${escapeHtml(h.value)}</span>
          <span class="highlight-label">${escapeHtml(h.label)}</span>
        </div>`
      )
      .join("");
  }

  const courseworkEl = document.querySelector("[data-about-coursework]");
  if (courseworkEl && Array.isArray(a.coursework)) {
    courseworkEl.innerHTML = a.coursework
      .map((c) => `<span class="tag">${escapeHtml(c)}</span>`)
      .join("");
  }

  // Skills
  const skillsEl = document.querySelector("[data-skills-grid]");
  if (skillsEl && Array.isArray(data.skills)) {
    skillsEl.innerHTML = data.skills
      .map(
        (group) => `
        <article class="card card-hover">
          <h3 class="skill-card-title">${escapeHtml(group.category)}</h3>
          <div class="tags-list">
            ${(group.items || []).map((item) => `<span class="tag">${escapeHtml(item)}</span>`).join("")}
          </div>
        </article>`
      )
      .join("");
  }

  // Experience
  const expEl = document.querySelector("[data-experience-timeline]");
  if (expEl && Array.isArray(data.experience)) {
    expEl.innerHTML = data.experience
      .map(
        (exp) => `
        <article class="timeline-item">
          <span class="timeline-marker" aria-hidden="true"></span>
          <div class="card card-hover">
            <div class="timeline-card-header">
              <div>
                <h3 class="timeline-role">${escapeHtml(exp.title)}${
                  exp.roleDetail
                    ? ` <span class="timeline-role-detail">&mdash; ${escapeHtml(exp.roleDetail)}</span>`
                    : ""
                }</h3>
                <p class="timeline-org">${
                  exp.companyUrl
                    ? `<a href="${escapeHtml(exp.companyUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(exp.company)}</a>`
                    : escapeHtml(exp.company)
                }</p>
              </div>
              <div class="timeline-meta">
                <span class="timeline-period">${escapeHtml(exp.period)}</span>
              </div>
            </div>
            ${
              Array.isArray(exp.details) && exp.details.length
                ? `<ul class="timeline-list">${exp.details.map((d) => `<li>${escapeHtml(d)}</li>`).join("")}</ul>`
                : ""
            }
          </div>
        </article>`
      )
      .join("");
  }

  // Education
  const eduEl = document.querySelector("[data-education-timeline]");
  if (eduEl && Array.isArray(data.education)) {
    eduEl.innerHTML = data.education
      .map(
        (edu) => `
        <article class="timeline-item">
          <span class="timeline-marker" aria-hidden="true"></span>
          <div class="card card-hover">
            <div class="timeline-card-header">
              <div>
                <h3 class="timeline-role">${escapeHtml(edu.degree)}</h3>
                <p class="timeline-org">${escapeHtml(edu.institution)}</p>
              </div>
              <div class="timeline-meta">
                ${
                  edu.badge
                    ? `<span class="tag${edu.badge.toUpperCase().includes("GPA") ? " tag-accent" : ""}">${escapeHtml(edu.badge)}</span>`
                    : ""
                }
                <span class="timeline-period">${escapeHtml(edu.period)}</span>
              </div>
            </div>
            ${edu.notes ? `<p>${escapeHtml(edu.notes)}</p>` : ""}
          </div>
        </article>`
      )
      .join("");
  }

  // Project Filter Buttons
  const filterBar = document.querySelector("[data-project-filters]");
  if (filterBar && Array.isArray(data.projectCategories)) {
    filterBar.innerHTML = data.projectCategories
      .map(
        (cat, idx) =>
          `<button type="button" class="filter-btn${idx === 0 ? " is-active" : ""}" data-filter="${escapeHtml(
            cat.key
          )}" aria-pressed="${idx === 0 ? "true" : "false"}">${escapeHtml(cat.label)}</button>`
      )
      .join("");
  }

  // Projects Grid
  const projectsGrid = document.querySelector("[data-projects-grid]");
  if (projectsGrid && Array.isArray(data.projects)) {
    projectsGrid.innerHTML = data.projects
      .map((proj, idx) => {
        const num = proj.number || String(idx + 1).padStart(2, "0");
        const caseUrl = proj.caseStudyUrl || `/projects/${proj.slug}/`;
        const repoLabel = proj.githubRepo || "";
        return `
        <article class="project-card" data-project-card data-category="${escapeHtml(proj.category || "all")}">
          <a href="${escapeHtml(caseUrl)}" class="project-card-media" aria-label="View ${escapeHtml(proj.title)} case study">
            ${
              proj.image
                ? `<img src="${escapeHtml(proj.image)}" alt="${escapeHtml(proj.imageAlt || proj.title)}" width="800" height="400" loading="lazy" decoding="async">`
                : `<div style="display:flex;align-items:center;justify-content:center;height:100%;font-family:var(--font-mono);color:var(--text-muted);">${escapeHtml(proj.shortTitle || proj.title)}</div>`
            }
          </a>
          <div class="project-card-body">
            <div class="project-card-meta">
              <span><span class="project-card-num">${escapeHtml(num)}</span> &middot; ${escapeHtml(proj.categoryLabel || "")}</span>
              <span>${escapeHtml(proj.year || "")}</span>
            </div>
            <h3 class="project-card-title">
              <a href="${escapeHtml(caseUrl)}">${escapeHtml(proj.title)}</a>
            </h3>
            <p class="project-card-summary">${escapeHtml(proj.summary || "")}</p>
            <div class="tags-list">
              ${(proj.tags || []).slice(0, 5).map((t) => `<span class="tag">${escapeHtml(t)}</span>`).join("")}
            </div>
            <div class="project-gh-meta"${repoLabel ? ` data-gh-repo="${escapeHtml(repoLabel)}"` : ""}>
              ${repoLabel ? `<span>GitHub: ${escapeHtml(repoLabel)}</span>` : ""}
            </div>
            <div class="project-card-footer">
              <a href="${escapeHtml(caseUrl)}" class="project-link-arrow">
                View Case Study
                ${ARROW_UP_RIGHT}
              </a>
              ${
                proj.githubUrl
                  ? `<a href="${escapeHtml(proj.githubUrl)}" class="project-source-link" target="_blank" rel="noopener noreferrer">${GITHUB_ICON} Source</a>`
                  : proj.liveUrl
                    ? `<a href="${escapeHtml(proj.liveUrl)}" class="project-source-link" target="_blank" rel="noopener noreferrer">Live Demo</a>`
                    : ""
              }
            </div>
          </div>
        </article>`;
      })
      .join("");
  }

  // Contact
  const c = data.contact || {};
  setText("[data-contact-heading]", c.heading);
  setText("[data-contact-subheading]", c.subheading);
  setText("[data-contact-description]", c.description);
  setText("[data-contact-location]", c.location);

  const emailLink = document.querySelector("[data-contact-email]");
  if (emailLink && c.email) {
    emailLink.setAttribute("href", `mailto:${c.email}`);
    emailLink.textContent = c.email;
  }

  const phoneLink = document.querySelector("[data-contact-phone]");
  if (phoneLink && c.phone) {
    phoneLink.setAttribute("href", `tel:${c.phone.replace(/[^0-9+]/g, "")}`);
    phoneLink.textContent = c.phone;
  }
}

function initScrollSpy() {
  const sections = Array.from(document.querySelectorAll("main section[id]"));
  const navLinks = Array.from(document.querySelectorAll("[data-nav-link]"));
  if (!sections.length || !navLinks.length) return;

  const updateActive = () => {
    const pos = window.scrollY + 140;
    let current = sections[0].id;

    for (const section of sections) {
      if (pos >= section.offsetTop) {
        current = section.id;
      }
    }

    navLinks.forEach((link) => {
      const target = link.getAttribute("href");
      const active = target === `#${current}`;
      link.classList.toggle("is-active", active);
      if (active) {
        link.setAttribute("aria-current", "true");
      } else {
        link.removeAttribute("aria-current");
      }
    });
  };

  updateActive();
  window.addEventListener("scroll", updateActive, { passive: true });
}

function initProjectFilters() {
  const buttons = Array.from(document.querySelectorAll("[data-filter]"));
  const cards = Array.from(document.querySelectorAll("[data-project-card]"));
  if (!buttons.length || !cards.length) return;

  buttons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const filter = btn.getAttribute("data-filter");
      buttons.forEach((b) => {
        const isActive = b === btn;
        b.classList.toggle("is-active", isActive);
        b.setAttribute("aria-pressed", String(isActive));
      });

      cards.forEach((card) => {
        const category = card.getAttribute("data-category");
        const visible = filter === "all" || category === filter;
        card.classList.toggle("is-hidden", !visible);
      });
    });
  });
}

async function hydrateGitHubMeta() {
  const containers = Array.from(document.querySelectorAll("[data-gh-repo]"));
  if (!containers.length) return;

  await Promise.all(
    containers.map(async (el) => {
      const repo = el.getAttribute("data-gh-repo");
      if (!repo) return;
      const result = await fetchRepoMetadata(repo);
      if (!result.ok) {
        el.innerHTML = `<span>GitHub: ${escapeHtml(repo)}</span>`;
        return;
      }
      const { language, stars, updatedAt } = result.data;
      const parts = [];
      if (language) parts.push(`<span>${escapeHtml(language)}</span>`);
      parts.push(`<span>&#9733; ${stars}</span>`);
      const formatted = formatShortDate(updatedAt);
      if (formatted) parts.push(`<span>Updated ${escapeHtml(formatted)}</span>`);
      el.innerHTML = parts.join('<span aria-hidden="true">&middot;</span>');
    })
  );
}

document.addEventListener("DOMContentLoaded", () => {
  const activeData = getActivePortfolioData();
  hydrateHomepage(activeData);

  initThemeToggle();
  initHeaderScroll();
  initMobileMenu();
  initScrollSpy();
  initProjectFilters();
  initScrollReveal();
  initAdminShortcut();
  initContactForm(activeData.contact);
  hydrateGitHubMeta();
});
