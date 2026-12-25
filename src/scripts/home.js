/**
 * Homepage Entry Script
 * Wires navigation, scrollspy, project filtering, GitHub metadata hydration,
 * theme toggle, mobile drawer, scroll reveal, and contact form.
 */

import { portfolioData } from "../data/portfolio.js";
import {
  escapeHtml,
  initHeaderScroll,
  initMobileMenu,
  initScrollReveal,
  initThemeToggle
} from "./theme.js";
import { fetchRepoMetadata, formatShortDate } from "./github.js";
import { initContactForm } from "./contact.js";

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

function initAvailabilityBadge() {
  const badge = document.querySelector("[data-availability-badge]");
  if (!badge) return;
  const { show, label } = portfolioData.profile.availability || {};
  if (!show || !label) {
    badge.style.display = "none";
  } else {
    const labelEl = badge.querySelector("[data-availability-label]");
    if (labelEl) labelEl.textContent = label;
  }
}

document.addEventListener("DOMContentLoaded", () => {
  initThemeToggle();
  initHeaderScroll();
  initMobileMenu();
  initScrollSpy();
  initProjectFilters();
  initScrollReveal();
  initAvailabilityBadge();
  initContactForm(portfolioData.contact);
  hydrateGitHubMeta();
});
