/**
 * Project Case Study Page Entry Script
 * Reads data-project-slug on <main> and hydrates verified architecture diagrams,
 * live public GitHub metadata, and prev/next navigation.
 */

import { getProjectBySlug, portfolioData } from "../data/portfolio.js";
import {
  escapeHtml,
  initHeaderScroll,
  initMobileMenu,
  initScrollReveal,
  initThemeToggle
} from "./theme.js";
import { renderArchitectureDiagram } from "./diagrams.js";
import { fetchRepoMetadata, formatShortDate } from "./github.js";

function renderCaseStudy(slug) {
  const project = getProjectBySlug(slug);
  if (!project) return;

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
  if (paginationEl) {
    const list = portfolioData.projects;
    const idx = list.findIndex((p) => p.slug === project.slug);
    const prev = list[(idx - 1 + list.length) % list.length];
    const next = list[(idx + 1) % list.length];

    paginationEl.innerHTML = `
      <a href="${escapeHtml(prev.caseStudyUrl)}" class="pagination-card">
        <span class="pagination-label">&larr; Previous Project</span>
        <span class="pagination-title">${escapeHtml(prev.shortTitle)}</span>
      </a>
      <a href="${escapeHtml(next.caseStudyUrl)}" class="pagination-card pagination-card--next">
        <span class="pagination-label">Next Project &rarr;</span>
        <span class="pagination-title">${escapeHtml(next.shortTitle)}</span>
      </a>
    `;
  }
}

document.addEventListener("DOMContentLoaded", () => {
  initThemeToggle();
  initHeaderScroll();
  initMobileMenu();
  initScrollReveal();

  const main = document.querySelector("main[data-project-slug]");
  if (main) {
    renderCaseStudy(main.getAttribute("data-project-slug"));
  }
});
