/**
 * Project Case Study Page Entry Script
 * Reads data-project-slug on <main>, hydrates live edits from Portfolio Studio CMS,
 * renders verified architecture diagrams, live public GitHub metadata, and prev/next navigation.
 */

import { getActivePortfolioData, getActiveProjectBySlug } from "../data/portfolio.js";
import {
  escapeHtml,
  initAdminShortcut,
  initHeaderScroll,
  initMobileMenu,
  initScrollReveal,
  initThemeToggle
} from "./theme.js";
import { renderArchitectureDiagram } from "./diagrams.js";
import { fetchRepoMetadata, formatShortDate } from "./github.js";

function setText(selector, value) {
  if (value === undefined || value === null) return;
  document.querySelectorAll(selector).forEach((el) => {
    el.textContent = value;
  });
}

function hydrateCaseStudy(project, allProjects) {
  if (!project) return;

  // Title, Breadcrumb & Summary
  document.title = `${project.title} — Case Study | Lakshan Jayawardana`;
  setText("[data-case-breadcrumb]", project.shortTitle || project.title);
  setText("[data-case-title]", project.title);
  setText("[data-case-summary]", project.summary);

  const metaRow = document.querySelector("[data-case-hero-meta]");
  if (metaRow) {
    const badges = [];
    if (project.categoryLabel) {
      badges.push(
        `<span class="tag tag-accent">${escapeHtml(project.number || "01")} &middot; ${escapeHtml(
          project.categoryLabel
        )}</span>`
      );
    }
    if (project.year) badges.push(`<span class="tag">${escapeHtml(project.year)}</span>`);
    if (project.teamContext) badges.push(`<span class="tag">${escapeHtml(project.teamContext)}</span>`);
    metaRow.innerHTML = badges.join("");
  }

  const ghHeroBtn = document.querySelector("[data-case-github-btn]");
  if (ghHeroBtn) {
    if (project.githubUrl) {
      ghHeroBtn.setAttribute("href", project.githubUrl);
      ghHeroBtn.style.display = "";
    } else {
      ghHeroBtn.style.display = "none";
    }
  }

  const liveBtn = document.querySelector("[data-case-live-btn]");
  if (liveBtn) {
    if (project.liveUrl) {
      liveBtn.setAttribute("href", project.liveUrl);
      liveBtn.style.display = "";
    } else {
      liveBtn.style.display = "none";
    }
  }

  const bannerImg = document.querySelector("[data-case-banner-img]");
  if (bannerImg && project.image) {
    bannerImg.setAttribute("src", project.image);
    bannerImg.setAttribute("alt", project.imageAlt || project.title);
  }

  // Case Study Body Sections (hide empty optional sections)
  const overviewEl = document.querySelector("[data-case-overview]");
  if (overviewEl && project.overview) overviewEl.textContent = project.overview;

  const problemEl = document.querySelector("[data-case-problem]");
  if (problemEl) {
    const section = problemEl.closest(".case-section");
    if (project.problem) {
      problemEl.textContent = project.problem;
      if (section) section.style.display = "";
    } else if (section) {
      section.style.display = "none";
    }
  }

  const objectivesEl = document.querySelector("[data-case-objectives]");
  if (objectivesEl) {
    const section = objectivesEl.closest(".case-section");
    if (Array.isArray(project.objectives) && project.objectives.length) {
      objectivesEl.innerHTML = project.objectives.map((o) => `<li>${escapeHtml(o)}</li>`).join("");
      if (section) section.style.display = "";
    } else if (section) {
      section.style.display = "none";
    }
  }

  const implEl = document.querySelector("[data-case-implementation]");
  if (implEl) {
    const section = implEl.closest(".case-section");
    if (Array.isArray(project.implementation) && project.implementation.length) {
      implEl.innerHTML = project.implementation
        .map((item) => `<li>${escapeHtml(item)}</li>`)
        .join("");
      if (section) section.style.display = "";
    } else if (section) {
      section.style.display = "none";
    }
  }

  const contribEl = document.querySelector("[data-case-contribution]");
  if (contribEl) {
    const section = contribEl.closest(".case-section");
    if (project.contributionNote) {
      contribEl.textContent = project.contributionNote;
      if (section) section.style.display = "";
    } else if (section) {
      section.style.display = "none";
    }
  }

  // Sidebar metadata
  setText("[data-case-meta-category]", project.categoryLabel || "");
  setText("[data-case-meta-year]", project.year || "");
  setText("[data-case-meta-context]", project.teamContext || "");

  const stackEl = document.querySelector("[data-case-meta-tags]");
  if (stackEl && Array.isArray(project.tags)) {
    stackEl.innerHTML = project.tags.map((t) => `<span class="tag">${escapeHtml(t)}</span>`).join("");
  }

  // Render verified Architecture Diagram
  const diagramContainer = document.getElementById("architecture-diagram");
  if (diagramContainer && project.diagram) {
    renderArchitectureDiagram(diagramContainer, project.diagram);
  }

  // Hydrate live GitHub metadata sidebar card with graceful fallback
  const ghCard = document.getElementById("github-meta-card");
  if (ghCard && project.githubRepo) {
    fetchRepoMetadata(project.githubRepo).then((result) => {
      if (!result.ok) {
        const note =
          result.reason === "rate-limited"
            ? "GitHub API rate limit reached. Showing local project info."
            : "Live GitHub metadata unavailable right now.";
        ghCard.innerHTML = `
          <div class="meta-row">
            <span class="meta-label">Repository</span>
            <a class="meta-value" href="${escapeHtml(project.githubUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(project.githubRepo)}</a>
          </div>
          <p class="gh-status-note">${escapeHtml(note)}</p>
        `;
        return;
      }

      const { name, description, language, stars, forks, updatedAt, htmlUrl } = result.data;
      const updated = formatShortDate(updatedAt);
      const displayName = name || project.githubRepo;
      ghCard.innerHTML = `
        <div class="meta-row">
          <span class="meta-label">Repository</span>
          <a class="meta-value" href="${escapeHtml(htmlUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(displayName)}</a>
        </div>
        ${
          language
            ? `<div class="meta-row"><span class="meta-label">Primary Language</span><span class="meta-value">${escapeHtml(language)}</span></div>`
            : ""
        }
        <div class="meta-row">
          <span class="meta-label">Stars / Forks</span>
          <span class="meta-value">${stars} stars &middot; ${forks} forks</span>
        </div>
        ${
          updated
            ? `<div class="meta-row"><span class="meta-label">Last Updated</span><span class="meta-value">${escapeHtml(updated)}</span></div>`
            : ""
        }
        ${
          description
            ? `<p class="gh-status-note">${escapeHtml(description)}</p>`
            : ""
        }
      `;
    });
  }

  // Render Previous / Next project links
  const paginationEl = document.getElementById("case-pagination");
  if (paginationEl && Array.isArray(allProjects) && allProjects.length > 1) {
    const idx = allProjects.findIndex((p) => p.slug === project.slug);
    if (idx !== -1) {
      const prev = allProjects[(idx - 1 + allProjects.length) % allProjects.length];
      const next = allProjects[(idx + 1) % allProjects.length];
      paginationEl.innerHTML = `
        <a href="${escapeHtml(prev.caseStudyUrl || `/projects/${prev.slug}/`)}" class="pagination-card">
          <span class="pagination-label">&larr; Previous Project</span>
          <span class="pagination-title">${escapeHtml(prev.shortTitle || prev.title)}</span>
        </a>
        <a href="${escapeHtml(next.caseStudyUrl || `/projects/${next.slug}/`)}" class="pagination-card pagination-card--next">
          <span class="pagination-label">Next Project &rarr;</span>
          <span class="pagination-title">${escapeHtml(next.shortTitle || next.title)}</span>
        </a>
      `;
    }
  }
}

document.addEventListener("DOMContentLoaded", () => {
  initThemeToggle();
  initHeaderScroll();
  initMobileMenu();
  initScrollReveal();
  initAdminShortcut();

  const main = document.querySelector("main[data-project-slug]");
  if (main) {
    const slug = main.getAttribute("data-project-slug");
    const activeData = getActivePortfolioData();
    const project = getActiveProjectBySlug(slug);
    hydrateCaseStudy(project, activeData.projects);
  }
});
