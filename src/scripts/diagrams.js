/**
 * Theme-Aware Responsive SVG Architecture Diagrams
 * Renders verified horizontal flow (desktop) and vertical flow (mobile)
 * using CSS variables so both light and dark themes remain legible.
 */

import { escapeHtml } from "./theme.js";

function nodeColors(kind) {
  switch (kind) {
    case "core":
      return { fill: "var(--diag-core-bg)", stroke: "var(--diag-core-border)" };
    case "service":
      return { fill: "var(--diag-service-bg)", stroke: "var(--diag-service-border)" };
    case "data":
      return { fill: "var(--diag-data-bg)", stroke: "var(--diag-data-border)" };
    case "client":
      return { fill: "var(--diag-client-bg)", stroke: "var(--diag-client-border)" };
    default:
      return { fill: "var(--diag-source-bg)", stroke: "var(--diag-source-border)" };
  }
}

function buildHorizontalSvg(diagram) {
  const nodes = diagram.nodes || [];
  const count = nodes.length;
  if (!count) return "";

  const nodeW = 216;
  const nodeH = 92;
  const gap = 34;
  const padX = 20;
  const padY = 24;
  const totalW = padX * 2 + count * nodeW + (count - 1) * gap;
  const totalH = padY * 2 + nodeH;
  const markerId = `arrow-h-${escapeHtml(diagram.id)}`;

  const shapes = nodes
    .map((node, i) => {
      const x = padX + i * (nodeW + gap);
      const y = padY;
      const cx = x + nodeW / 2;
      const colors = nodeColors(node.kind);

      const arrow =
        i < count - 1
          ? `<line x1="${x + nodeW + 3}" y1="${y + nodeH / 2}" x2="${x + nodeW + gap - 5}" y2="${y + nodeH / 2}" stroke="var(--diag-arrow)" stroke-width="1.75" marker-end="url(#${markerId})" />`
          : "";

      return `
        <g>
          <rect x="${x}" y="${y}" width="${nodeW}" height="${nodeH}" rx="10" fill="${colors.fill}" stroke="${colors.stroke}" stroke-width="1.5" />
          <text x="${cx}" y="${y + 38}" text-anchor="middle" font-family="Source Sans 3, system-ui, sans-serif" font-size="13.2" font-weight="600" fill="var(--text-primary)">${escapeHtml(node.label)}</text>
          <text x="${cx}" y="${y + 60}" text-anchor="middle" font-family="JetBrains Mono, ui-monospace, monospace" font-size="9.6" fill="var(--text-muted)">${escapeHtml(node.sub)}</text>
        </g>
        ${arrow}
      `;
    })
    .join("");

  return `
    <svg class="diagram-svg diagram-svg--desktop" viewBox="0 0 ${totalW} ${totalH}" role="img" aria-labelledby="${markerId}-title ${markerId}-desc" xmlns="http://www.w3.org/2000/svg">
      <title id="${markerId}-title">${escapeHtml(diagram.title)}</title>
      <desc id="${markerId}-desc">${escapeHtml(diagram.description)}</desc>
      <defs>
        <marker id="${markerId}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
          <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="var(--diag-arrow)" />
        </marker>
      </defs>
      ${shapes}
    </svg>
  `;
}

function buildVerticalSvg(diagram) {
  const nodes = diagram.nodes || [];
  const count = nodes.length;
  if (!count) return "";

  const nodeW = 320;
  const nodeH = 78;
  const gap = 32;
  const padX = 16;
  const padY = 16;
  const totalW = padX * 2 + nodeW;
  const totalH = padY * 2 + count * nodeH + (count - 1) * gap;
  const markerId = `arrow-v-${escapeHtml(diagram.id)}`;

  const shapes = nodes
    .map((node, i) => {
      const x = padX;
      const y = padY + i * (nodeH + gap);
      const cx = x + nodeW / 2;
      const colors = nodeColors(node.kind);

      const arrow =
        i < count - 1
          ? `<line x1="${cx}" y1="${y + nodeH + 3}" x2="${cx}" y2="${y + nodeH + gap - 5}" stroke="var(--diag-arrow)" stroke-width="1.75" marker-end="url(#${markerId})" />`
          : "";

      return `
        <g>
          <rect x="${x}" y="${y}" width="${nodeW}" height="${nodeH}" rx="10" fill="${colors.fill}" stroke="${colors.stroke}" stroke-width="1.5" />
          <text x="${cx}" y="${y + 33}" text-anchor="middle" font-family="Source Sans 3, system-ui, sans-serif" font-size="14" font-weight="600" fill="var(--text-primary)">${escapeHtml(node.label)}</text>
          <text x="${cx}" y="${y + 55}" text-anchor="middle" font-family="JetBrains Mono, ui-monospace, monospace" font-size="10.5" fill="var(--text-muted)">${escapeHtml(node.sub)}</text>
        </g>
        ${arrow}
      `;
    })
    .join("");

  return `
    <svg class="diagram-svg diagram-svg--mobile" viewBox="0 0 ${totalW} ${totalH}" role="img" aria-labelledby="${markerId}-title ${markerId}-desc" xmlns="http://www.w3.org/2000/svg">
      <title id="${markerId}-title">${escapeHtml(diagram.title)}</title>
      <desc id="${markerId}-desc">${escapeHtml(diagram.description)}</desc>
      <defs>
        <marker id="${markerId}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto">
          <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="var(--diag-arrow)" />
        </marker>
      </defs>
      ${shapes}
    </svg>
  `;
}

export function renderArchitectureDiagram(container, diagram) {
  if (!container || !diagram) return;

  const horizontalSvg = buildHorizontalSvg(diagram);
  const verticalSvg = buildVerticalSvg(diagram);

  container.innerHTML = `
    <div class="diagram-frame">
      <div class="diagram-toolbar">
        <span class="diagram-title-label">${escapeHtml(diagram.title)}</span>
        <button type="button" class="btn btn-secondary btn-sm" data-diagram-expand aria-haspopup="dialog">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <polyline points="15 3 21 3 21 9"></polyline>
            <polyline points="9 21 3 21 3 15"></polyline>
            <line x1="21" y1="3" x2="14" y2="10"></line>
            <line x1="3" y1="21" x2="10" y2="14"></line>
          </svg>
          Expand Diagram
        </button>
      </div>
      <div class="diagram-canvas">
        ${horizontalSvg}
        ${verticalSvg}
      </div>
      ${diagram.note ? `<p class="diagram-caption">${escapeHtml(diagram.note)}</p>` : ""}
    </div>
  `;

  const expandBtn = container.querySelector("[data-diagram-expand]");
  if (expandBtn) {
    expandBtn.addEventListener("click", () => openDiagramModal(diagram, expandBtn));
  }
}

let lastDiagramTrigger = null;

function openDiagramModal(diagram, triggerEl) {
  lastDiagramTrigger = triggerEl || null;
  let backdrop = document.getElementById("diagram-modal");
  if (!backdrop) {
    backdrop = document.createElement("div");
    backdrop.id = "diagram-modal";
    backdrop.className = "modal-backdrop";
    backdrop.setAttribute("role", "dialog");
    backdrop.setAttribute("aria-modal", "true");
    backdrop.setAttribute("aria-labelledby", "diagram-modal-title");
    backdrop.setAttribute("aria-hidden", "true");
    backdrop.hidden = true;
    backdrop.innerHTML = `
      <div class="modal-dialog">
        <div class="modal-header">
          <h3 id="diagram-modal-title" style="font-size: 1.35rem;"></h3>
          <button type="button" class="icon-btn" data-modal-close aria-label="Close expanded diagram">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <line x1="18" y1="6" x2="6" y2="18"></line>
              <line x1="6" y1="6" x2="18" y2="18"></line>
            </svg>
          </button>
        </div>
        <div class="modal-body">
          <div data-modal-diagram></div>
          <p class="gh-status-note" data-modal-note style="margin-top: 1rem;"></p>
        </div>
      </div>
    `;
    document.body.appendChild(backdrop);

    const closeModal = () => {
      backdrop.classList.remove("is-open");
      backdrop.setAttribute("aria-hidden", "true");
      backdrop.hidden = true;
      document.body.style.overflow = "";
      if (lastDiagramTrigger && typeof lastDiagramTrigger.focus === "function") {
        lastDiagramTrigger.focus();
      }
    };

    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) closeModal();
    });
    backdrop.querySelector("[data-modal-close]").addEventListener("click", closeModal);
    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && backdrop.classList.contains("is-open")) {
        closeModal();
      }
    });
  }

  const titleEl = backdrop.querySelector("#diagram-modal-title");
  const bodyEl = backdrop.querySelector("[data-modal-diagram]");
  const noteEl = backdrop.querySelector("[data-modal-note]");

  titleEl.textContent = diagram.title;
  // Always show horizontal SVG in modal for zoomable inspection
  bodyEl.innerHTML = buildHorizontalSvg({
    ...diagram,
    id: `${diagram.id}-modal`
  }).replace("diagram-svg--desktop", "");
  noteEl.textContent = diagram.note || "";

  backdrop.hidden = false;
  backdrop.setAttribute("aria-hidden", "false");
  backdrop.classList.add("is-open");
  document.body.style.overflow = "hidden";
  backdrop.querySelector("[data-modal-close]").focus();
}
