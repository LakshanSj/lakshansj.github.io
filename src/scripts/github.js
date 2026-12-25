/**
 * Public GitHub Repository Metadata Integration
 * - Uses public unauthenticated GitHub REST API (no tokens/secrets in frontend)
 * - Caches responses in localStorage for 30 minutes
 * - Handles rate limits, timeouts, and offline fallback gracefully
 */

const CACHE_PREFIX = "gh-repo-cache-v1:";
const CACHE_TTL_MS = 30 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 5000;

function readCache(repo) {
  try {
    const raw = localStorage.getItem(CACHE_PREFIX + repo.toLowerCase());
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.savedAt !== "number") return null;
    if (Date.now() - parsed.savedAt > CACHE_TTL_MS) return null;
    return parsed.data;
  } catch {
    return null;
  }
}

function writeCache(repo, data) {
  try {
    localStorage.setItem(
      CACHE_PREFIX + repo.toLowerCase(),
      JSON.stringify({ savedAt: Date.now(), data })
    );
  } catch {
    // Ignore quota or storage restriction errors
  }
}

export async function fetchRepoMetadata(repoFullName) {
  if (!repoFullName || !/^[\w.-]+\/[\w.-]+$/.test(repoFullName)) {
    return { ok: false, reason: "invalid-repo" };
  }

  const cached = readCache(repoFullName);
  if (cached) {
    return { ok: true, data: cached, fromCache: true };
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(`https://api.github.com/repos/${repoFullName}`, {
      headers: { Accept: "application/vnd.github+json" },
      signal: controller.signal
    });

    if (response.status === 403 || response.headers.get("X-RateLimit-Remaining") === "0") {
      return { ok: false, reason: "rate-limited" };
    }

    if (!response.ok) {
      return { ok: false, reason: `http-${response.status}` };
    }

    const json = await response.json();
    const data = {
      name: json.full_name || repoFullName,
      description: json.description || "",
      language: json.language || "",
      stars: typeof json.stargazers_count === "number" ? json.stargazers_count : 0,
      forks: typeof json.forks_count === "number" ? json.forks_count : 0,
      updatedAt: json.pushed_at || json.updated_at || "",
      htmlUrl: json.html_url || `https://github.com/${repoFullName}`
    };

    writeCache(repoFullName, data);
    return { ok: true, data, fromCache: false };
  } catch (err) {
    return {
      ok: false,
      reason: err && err.name === "AbortError" ? "timeout" : "network-error"
    };
  } finally {
    clearTimeout(timeoutId);
  }
}

export function formatShortDate(isoDate) {
  if (!isoDate) return "";
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short"
  });
}
