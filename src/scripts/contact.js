/**
 * Interactive Terminal Email CLI
 * - Clean command-driven interface for sending real emails (Web3Forms / Formspree / mailto fallback)
 * - Supports interactive `compose` wizard, `set <field> <value>`, `preview`, `send`,
 *   `contact`, `cv`, `help`, `clear`, and `cancel` (or Ctrl+C)
 * - Preserves live sync with Admin Portal data via getActivePortfolioData()
 */

import { getActivePortfolioData } from "../data/portfolio.js";
import { escapeHtml } from "./theme.js";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DEFAULT_PROMPT = "guest@lakshan.dev:~$";

const WIZARD_STEPS = [
  {
    key: "name",
    prompt: "name >",
    placeholder: "Enter your full name...",
    validate: (v) => (v.length >= 2 ? "" : "Name must be at least 2 characters.")
  },
  {
    key: "email",
    prompt: "email >",
    placeholder: "Enter your email address...",
    validate: (v) => (EMAIL_RE.test(v) ? "" : "Please enter a valid email address.")
  },
  {
    key: "subject",
    prompt: "subject >",
    placeholder: "Enter message subject...",
    validate: (v) => (v.length >= 2 ? "" : "Subject must be at least 2 characters.")
  },
  {
    key: "message",
    prompt: "message >",
    placeholder: "Write your message (min 10 chars)...",
    validate: (v) => (v.length >= 10 ? "" : "Message must be at least 10 characters.")
  }
];

function stripQuotes(str) {
  const s = str.trim();
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
    return s.slice(1, -1).trim();
  }
  return s;
}

export function initContactForm(contactConfig) {
  const output = document.getElementById("terminal-output");
  const form = document.getElementById("terminal-form");
  const input = document.getElementById("terminal-input");
  const promptEl = document.getElementById("terminal-prompt");
  const bodyEl = document.getElementById("terminal-body");
  const statusBadge = document.querySelector("[data-terminal-status]");
  const honeypot = document.getElementById("terminal-hp");

  if (!output || !form || !input || !promptEl) return;

  const prefersReducedMotion =
    window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const sleep = (ms) =>
    prefersReducedMotion ? Promise.resolve() : new Promise((r) => setTimeout(r, ms));

  const getRuntimeData = () => {
    const active = getActivePortfolioData();
    return {
      profile: active.profile || {},
      contact: contactConfig || active.contact || {}
    };
  };

  const getDeliveryInfo = () => {
    const { contact } = getRuntimeData();
    const es = contact.emailService || {};
    return {
      provider: es.provider || "web3forms",
      accessKey: (es.accessKey || "").trim(),
      recipientEmail: es.recipientEmail || contact.email || "lakshanj.24@cse.mrt.ac.lk"
    };
  };

  const draft = { name: "", email: "", subject: "", message: "" };
  const history = [];
  let historyIdx = -1;
  let wizardIdx = -1; // -1 idle, 0..3 fields, 4 confirm send [y/n]
  let isSending = false;

  const setBadge = (text, stateClass = "") => {
    if (!statusBadge) return;
    statusBadge.textContent = text;
    statusBadge.className = `terminal-status-badge${stateClass ? ` ${stateClass}` : ""}`;
  };

  const setPrompt = (text, placeholder) => {
    promptEl.textContent = text;
    if (placeholder !== undefined) input.placeholder = placeholder;
  };

  const scrollBottom = () => {
    output.scrollTop = output.scrollHeight;
  };

  const print = (text, variant = "", isHtml = false) => {
    const line = document.createElement("div");
    line.className = `term-line${variant ? ` term-line--${variant}` : ""}`;
    if (isHtml) line.innerHTML = text;
    else line.textContent = text;
    output.appendChild(line);
    scrollBottom();
  };

  const echoCommand = (promptText, rawCmd) => {
    const html = `<span class="term-prompt-echo">${escapeHtml(promptText)}</span>${escapeHtml(rawCmd)}`;
    print(html, "cmd", true);
  };

  const resetWizard = () => {
    wizardIdx = -1;
    setPrompt(DEFAULT_PROMPT, "Type 'compose' or 'help'...");
  };

  const printKvRows = (rows, narrow = false) => {
    rows.forEach(([key, valHtml]) => {
      const row = document.createElement("div");
      row.className = `term-kv-row${narrow ? " term-kv-row--narrow" : ""}`;
      row.innerHTML = `<span class="term-kv-key">${escapeHtml(key)}</span><span class="term-kv-val">${valHtml}</span>`;
      output.appendChild(row);
    });
    scrollBottom();
  };

  const printWelcome = () => {
    const { profile, contact } = getRuntimeData();
    const targetEmail = contact.email || "lakshanj.24@cse.mrt.ac.lk";
    print(`${profile.name || "Lakshan Jayawardana"} — Interactive Mail CLI`, "accent");
    print(`Direct inbox: ${targetEmail}`, "muted");
    print("Type 'compose' to send an email, or 'help' for all commands.", "muted");
  };

  const printHelp = () => {
    print("Available commands:", "accent");
    printKvRows([
      ["compose", escapeHtml("Step-by-step email wizard (alias: mail)")],
      ["set <k> <v>", escapeHtml("Set name, email, subject, or message")],
      ["preview", escapeHtml("Review your draft (alias: draft)")],
      ["send", escapeHtml("Validate and dispatch the draft")],
      ["contact", escapeHtml("Email, phone, location & socials")],
      ["cv", escapeHtml("Download Lakshan's CV PDF")],
      ["cancel", escapeHtml("Exit active compose wizard")],
      ["clear", escapeHtml("Clear terminal output")]
    ]);
  };

  const printDraft = () => {
    const box = document.createElement("div");
    box.className = "term-draft-box";
    const rows = [
      ["name", draft.name || "(not set)"],
      ["email", draft.email || "(not set)"],
      ["subject", draft.subject || "(not set)"],
      ["message", draft.message || "(not set)"]
    ];
    box.innerHTML = rows
      .map(
        ([k, v]) =>
          `<div class="term-kv-row term-kv-row--narrow"><span class="term-kv-key">${escapeHtml(k)}</span><span class="term-kv-val">${escapeHtml(v)}</span></div>`
      )
      .join("");
    output.appendChild(box);
    scrollBottom();
  };

  const printContactInfo = () => {
    const { profile, contact } = getRuntimeData();
    const socials = profile.socials || {};
    const rows = [];
    if (contact.email) {
      rows.push([
        "email",
        `<a href="mailto:${escapeHtml(contact.email)}">${escapeHtml(contact.email)}</a>`
      ]);
    }
    if (contact.phone) {
      rows.push([
        "phone",
        `<a href="tel:${escapeHtml(contact.phone.replace(/[^0-9+]/g, ""))}">${escapeHtml(contact.phone)}</a>`
      ]);
    }
    if (contact.location) {
      rows.push(["location", escapeHtml(contact.location)]);
    }
    if (socials.github) {
      rows.push([
        "github",
        `<a href="${escapeHtml(socials.github)}" target="_blank" rel="noopener noreferrer">${escapeHtml(socials.github)}</a>`
      ]);
    }
    if (socials.linkedin) {
      rows.push([
        "linkedin",
        `<a href="${escapeHtml(socials.linkedin)}" target="_blank" rel="noopener noreferrer">${escapeHtml(socials.linkedin)}</a>`
      ]);
    }
    print("Contact Directory:", "accent");
    printKvRows(rows, true);
  };

  const triggerCvDownload = () => {
    const { profile } = getRuntimeData();
    const cvUrl = profile.cvUrl || "/assets/CV_Lakshan_Jayawardana.pdf";
    const cvFilename = profile.cvFilename || "CV_Lakshan_Jayawardana.pdf";
    const a = document.createElement("a");
    a.href = cvUrl;
    a.download = cvFilename;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    document.body.appendChild(a);
    a.click();
    a.remove();
    print(
      `[OK] Downloading <a href="${escapeHtml(cvUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(cvFilename)}</a>`,
      "success",
      true
    );
  };

  const validateAllDraft = () => {
    for (const step of WIZARD_STEPS) {
      const val = (draft[step.key] || "").trim();
      const err = step.validate(val);
      if (err) {
        print(`[ERROR] ${step.key}: ${err}`, "error");
        return false;
      }
    }
    return true;
  };

  const dispatchDraft = async () => {
    if (honeypot && honeypot.value.trim() !== "") return;
    if (!validateAllDraft()) {
      print("Use 'set <field> <value>' or 'compose' to fix missing/invalid fields.", "muted");
      resetWizard();
      return;
    }

    const { provider, accessKey, recipientEmail } = getDeliveryInfo();
    const mailtoHref = `mailto:${encodeURIComponent(recipientEmail)}?subject=${encodeURIComponent(
      draft.subject
    )}&body=${encodeURIComponent(
      `Hi Lakshan,\n\n${draft.message}\n\nFrom: ${draft.name} (${draft.email})`
    )}`;

    isSending = true;
    input.disabled = true;
    setBadge("sending", "is-busy");

    print("compiling message payload...", "muted");
    await sleep(260);
    print(`./send_message --to="${recipientEmail}"`, "accent");
    await sleep(260);

    if (provider === "mailto" || !accessKey) {
      print(
        `[INFO] Direct API delivery is not configured here. <a href="${mailtoHref}">Open in your email app</a> to send to ${escapeHtml(
          recipientEmail
        )}.`,
        "warning",
        true
      );
      setBadge("ready");
      isSending = false;
      input.disabled = false;
      resetWizard();
      input.focus();
      return;
    }

    print(`dispatching via ${provider}...`, "muted");

    try {
      let response;
      let data = {};

      if (provider === "formspree") {
        const endpoint = accessKey.startsWith("http")
          ? accessKey
          : `https://formspree.io/f/${accessKey}`;
        response = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({
            name: draft.name,
            email: draft.email,
            subject: draft.subject,
            message: draft.message,
            _replyto: draft.email
          })
        });
        data = await response.json().catch(() => ({}));
        if (response.ok) data.success = true;
      } else {
        response = await fetch("https://api.web3forms.com/submit", {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({
            access_key: accessKey,
            name: draft.name,
            email: draft.email,
            subject: draft.subject,
            message: draft.message,
            from_name: `${draft.name} (Terminal Mail CLI)`,
            replyto: draft.email,
            botcheck: ""
          })
        });
        data = await response.json().catch(() => ({}));
      }

      if (response.ok && data.success) {
        print(`[OK] Message delivered to ${recipientEmail}.`, "success");
        print(`Thank you, ${draft.name}! I'll reply to ${draft.email}.`, "muted");
        draft.name = "";
        draft.email = "";
        draft.subject = "";
        draft.message = "";
        setBadge("sent", "is-ok");
        setTimeout(() => setBadge("ready"), 4000);
      } else {
        const reason = data.message || data.error || "Delivery service returned an error.";
        print(
          `[ERROR] ${escapeHtml(reason)} <a href="${mailtoHref}">Send via email app instead</a>.`,
          "error",
          true
        );
        setBadge("error", "is-err");
      }
    } catch {
      print(
        `[ERROR] Network error reaching mail service. <a href="${mailtoHref}">Send via email app instead</a>.`,
        "error",
        true
      );
      setBadge("error", "is-err");
    } finally {
      isSending = false;
      input.disabled = false;
      resetWizard();
      input.focus();
    }
  };

  const startWizard = () => {
    wizardIdx = 0;
    print("Starting email compose wizard (type 'cancel' anytime to abort).", "accent");
    setPrompt(WIZARD_STEPS[0].prompt, WIZARD_STEPS[0].placeholder);
  };

  const handleWizardInput = async (raw) => {
    const val = raw.trim();
    const activePrompt = wizardIdx < WIZARD_STEPS.length ? WIZARD_STEPS[wizardIdx].prompt : "send [y/n] >";
    echoCommand(activePrompt, raw);

    if (val.toLowerCase() === "cancel" || val.toLowerCase() === "exit") {
      print("Compose cancelled.", "muted");
      resetWizard();
      return;
    }

    if (wizardIdx < WIZARD_STEPS.length) {
      const step = WIZARD_STEPS[wizardIdx];
      const err = step.validate(val);
      if (err) {
        print(`[ERROR] ${err}`, "error");
        return;
      }
      draft[step.key] = val;
      wizardIdx += 1;

      if (wizardIdx < WIZARD_STEPS.length) {
        const next = WIZARD_STEPS[wizardIdx];
        setPrompt(next.prompt, next.placeholder);
      } else {
        print("Draft ready — review before sending:", "accent");
        printDraft();
        print("Send this email now? Type 'y' to send or 'n' to cancel.", "muted");
        setPrompt("send [y/n] >", "y or n");
      }
      return;
    }

    // Confirmation step
    const answer = val.toLowerCase();
    if (answer === "y" || answer === "yes") {
      await dispatchDraft();
    } else if (answer === "n" || answer === "no") {
      print("Send cancelled. Your draft is preserved — type 'preview' or 'send' anytime.", "warning");
      resetWizard();
    } else {
      print("Please type 'y' to send, 'n' to keep as draft, or 'cancel'.", "muted");
    }
  };

  const runCommand = async (rawInput) => {
    if (isSending) return;
    const raw = rawInput.trim();
    if (!raw) return;

    history.push(raw);
    historyIdx = history.length;

    if (wizardIdx >= 0) {
      await handleWizardInput(raw);
      return;
    }

    echoCommand(DEFAULT_PROMPT, raw);

    const spaceIdx = raw.indexOf(" ");
    const cmd = (spaceIdx === -1 ? raw : raw.slice(0, spaceIdx)).toLowerCase();
    const rest = spaceIdx === -1 ? "" : raw.slice(spaceIdx + 1).trim();

    switch (cmd) {
      case "help":
      case "?":
        printHelp();
        break;
      case "compose":
      case "mail":
        startWizard();
        break;
      case "set": {
        const sp = rest.indexOf(" ");
        if (sp === -1) {
          print("Usage: set <name|email|subject|message> <value>", "muted");
          break;
        }
        const field = rest.slice(0, sp).toLowerCase();
        const value = stripQuotes(rest.slice(sp + 1));
        const step = WIZARD_STEPS.find((s) => s.key === field);
        if (!step) {
          print(`Unknown field '${field}'. Use name, email, subject, or message.`, "error");
          break;
        }
        const err = step.validate(value);
        if (err) {
          print(`[ERROR] ${err}`, "error");
          break;
        }
        draft[field] = value;
        print(`[OK] Set ${field} = "${value}"`, "success");
        break;
      }
      case "preview":
      case "draft":
        printDraft();
        break;
      case "send":
        await dispatchDraft();
        break;
      case "contact":
      case "whoami":
        printContactInfo();
        break;
      case "cv":
        triggerCvDownload();
        break;
      case "clear":
      case "cls":
        output.innerHTML = "";
        printWelcome();
        setBadge("ready");
        break;
      case "cancel":
        print("No active compose session.", "muted");
        break;
      default:
        print(`Command not found: '${cmd}'. Type 'help' for available commands.`, "error");
        break;
    }
  };

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const value = input.value;
    input.value = "";
    await runCommand(value);
  });

  input.addEventListener("keydown", (e) => {
    if (e.key === "ArrowUp") {
      if (history.length && historyIdx > 0) {
        e.preventDefault();
        historyIdx -= 1;
        input.value = history[historyIdx];
      }
    } else if (e.key === "ArrowDown") {
      if (history.length && historyIdx < history.length - 1) {
        e.preventDefault();
        historyIdx += 1;
        input.value = history[historyIdx];
      } else if (historyIdx >= history.length - 1) {
        historyIdx = history.length;
        input.value = "";
      }
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "c" && wizardIdx >= 0) {
      e.preventDefault();
      print("^C — Compose cancelled.", "muted");
      input.value = "";
      resetWizard();
    }
  });

  // Focus input when clicking inside terminal body (without breaking text selection/links)
  bodyEl?.addEventListener("click", (e) => {
    if (e.target.closest("a") || e.target.closest("button")) return;
    if (window.getSelection && window.getSelection().toString()) return;
    input.focus();
  });

  // Quick-command chips
  document.querySelectorAll("[data-term-cmd]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const cmd = btn.getAttribute("data-term-cmd");
      if (!cmd || isSending) return;
      input.value = "";
      if (cmd === "clear") {
        output.innerHTML = "";
        resetWizard();
        printWelcome();
        setBadge("ready");
        input.focus();
        return;
      }
      if (wizardIdx >= 0 && cmd === "compose") {
        print("Already composing — type 'cancel' to restart.", "muted");
        input.focus();
        return;
      }
      if (wizardIdx >= 0) {
        resetWizard();
      }
      await runCommand(cmd);
      input.focus();
    });
  });

  // Initial welcome message
  printWelcome();
}
