/**
 * Contact Form Validation & Delivery Integration
 * - Inline field validation
 * - Hidden honeypot spam protection
 * - Real Web3Forms POST submission with honest success/error states
 * - Direct mailto fallback if unconfigured or request fails
 */

import { escapeHtml } from "./theme.js";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function initContactForm(contactConfig) {
  const form = document.getElementById("contact-form");
  const statusEl = document.getElementById("form-status");
  const submitBtn = document.getElementById("contact-submit");
  if (!form || !statusEl || !submitBtn) return;

  const emailService = (contactConfig && contactConfig.emailService) || {};
  const recipientEmail =
    emailService.recipientEmail ||
    (contactConfig && contactConfig.email) ||
    "lakshanj.24@cse.mrt.ac.lk";
  const accessKey = (emailService.accessKey || "").trim();
  const provider = emailService.provider || "web3forms";

  const fields = {
    name: document.getElementById("contact-name"),
    email: document.getElementById("contact-email-input"),
    subject: document.getElementById("contact-subject"),
    message: document.getElementById("contact-message")
  };

  const errors = {
    name: document.getElementById("error-name"),
    email: document.getElementById("error-email"),
    subject: document.getElementById("error-subject"),
    message: document.getElementById("error-message")
  };

  const honeypot = document.getElementById("contact-website");

  const setStatus = (type, html) => {
    statusEl.className = `form-status is-visible is-${type}`;
    statusEl.innerHTML = html;
  };

  const validateField = (key) => {
    const input = fields[key];
    const errorEl = errors[key];
    if (!input) return true;

    const val = input.value.trim();
    let msg = "";

    if (key === "name") {
      if (!val) msg = "Please enter your name.";
      else if (val.length < 2) msg = "Name must be at least 2 characters.";
    } else if (key === "email") {
      if (!val) msg = "Please enter your email address.";
      else if (!EMAIL_RE.test(val)) msg = "Please enter a valid email address.";
    } else if (key === "subject") {
      if (!val) msg = "Please enter a subject.";
      else if (val.length < 2) msg = "Subject must be at least 2 characters.";
    } else if (key === "message") {
      if (!val) msg = "Please enter your message.";
      else if (val.length < 10) msg = "Message must be at least 10 characters.";
    }

    input.classList.toggle("is-invalid", Boolean(msg));
    input.setAttribute("aria-invalid", String(Boolean(msg)));
    if (errorEl) errorEl.textContent = msg;
    return !msg;
  };

  Object.keys(fields).forEach((key) => {
    const input = fields[key];
    if (!input) return;
    input.addEventListener("input", () => {
      if (input.classList.contains("is-invalid")) {
        validateField(key);
      }
    });
    input.addEventListener("blur", () => {
      if (input.value.trim().length > 0) {
        validateField(key);
      }
    });
  });

  const originalBtnHtml = submitBtn.innerHTML;

  form.addEventListener("submit", async (e) => {
    e.preventDefault();

    // Spam honeypot check
    if (honeypot && honeypot.value.trim() !== "") {
      return;
    }

    let firstInvalid = null;
    let allValid = true;
    Object.keys(fields).forEach((key) => {
      const ok = validateField(key);
      if (!ok) {
        allValid = false;
        if (!firstInvalid) firstInvalid = fields[key];
      }
    });

    if (!allValid) {
      if (firstInvalid) firstInvalid.focus();
      setStatus("error", "Please fix the highlighted fields before sending.");
      return;
    }

    const payload = {
      name: fields.name.value.trim(),
      email: fields.email.value.trim(),
      subject: fields.subject.value.trim(),
      message: fields.message.value.trim()
    };

    const mailtoHref = `mailto:${encodeURIComponent(recipientEmail)}?subject=${encodeURIComponent(
      payload.subject
    )}&body=${encodeURIComponent(
      `Hi Lakshan,\n\n${payload.message}\n\nFrom: ${payload.name} (${payload.email})`
    )}`;

    if (provider === "mailto" || !accessKey) {
      setStatus(
        "info",
        `Direct email submission is not configured in this environment. <a href="${mailtoHref}">Click here to send via your email client</a> to ${escapeHtml(
          recipientEmail
        )}.`
      );
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = "Sending...";
    statusEl.className = "form-status";
    statusEl.textContent = "";

    try {
      let response;
      let data = {};

      if (provider === "formspree") {
        const endpoint = accessKey.startsWith("http")
          ? accessKey
          : `https://formspree.io/f/${accessKey}`;
        response = await fetch(endpoint, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json"
          },
          body: JSON.stringify({
            name: payload.name,
            email: payload.email,
            subject: payload.subject,
            message: payload.message,
            _replyto: payload.email
          })
        });
        data = await response.json().catch(() => ({}));
        if (response.ok) data.success = true;
      } else {
        response = await fetch("https://api.web3forms.com/submit", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json"
          },
          body: JSON.stringify({
            access_key: accessKey,
            name: payload.name,
            email: payload.email,
            subject: payload.subject,
            message: payload.message,
            from_name: `${payload.name} (Portfolio Contact)`,
            replyto: payload.email,
            botcheck: ""
          })
        });
        data = await response.json().catch(() => ({}));
      }

      if (response.ok && data.success) {
        setStatus(
          "success",
          `Thank you, ${escapeHtml(
            payload.name
          )}. Your message has been delivered to ${escapeHtml(recipientEmail)}.`
        );
        form.reset();
        Object.values(fields).forEach((input) => {
          if (input) {
            input.classList.remove("is-invalid");
            input.removeAttribute("aria-invalid");
          }
        });
      } else {
        const reason = data.message || data.error
          ? escapeHtml(data.message || data.error)
          : "The delivery service returned an error.";
        setStatus(
          "error",
          `${reason} You can also <a href="${mailtoHref}">send this message via email</a> directly.`
        );
      }
    } catch {
      setStatus(
        "error",
        `Could not reach the message service. Please <a href="${mailtoHref}">send this message via your email client</a> to ${escapeHtml(
          recipientEmail
        )}.`
      );
    } finally {
      submitBtn.disabled = false;
      submitBtn.innerHTML = originalBtnHtml;
    }
  });
}
