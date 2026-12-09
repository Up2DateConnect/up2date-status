/**
 * Public status page for Up2Date Connect.
 *
 * Reads the monitor summary that Upptime writes into the up2date-status repo.
 * Visitors never see GitHub, incidents, or developer tooling — only clear status.
 */

const DATA_URLS = [
  // Same-origin copy published with the site (preferred).
  "./data/summary.json",
  // Live fallback from the public monitor repo.
  "https://raw.githubusercontent.com/Up2DateConnect/up2date-status/main/history/summary.json",
];

/**
 * Only these appear on the public page.
 * API, database, storage, background jobs, and backups stay monitored
 * in the background — they are not listed for visitors.
 */
const PUBLIC_SLUGS = ["clinic-app", "help-docs", "website"];

/**
 * Quiet checks that decide whether "Clinic app" is really usable.
 * If any of these are down, Clinic app shows Trouble — without naming them.
 * Backups stay internal-only and do not flip the clinic app line.
 */
const CLINIC_APP_DEPENDENCIES = [
  "clinic-app",
  "api",
  "database",
  "storage",
  "background-jobs",
];

/** Friendly blurbs for people who are not engineers. */
const DESCRIPTIONS = {
  "clinic-app": "The clinic portal used by staff and clients.",
  "help-docs": "Help center and product guides.",
  website: "The Up2Date Connect marketing website.",
};

const REFRESH_MS = 60_000;

function statusLabel(status) {
  return status === "up" ? "Operational" : "Trouble";
}

function isUp(service) {
  return service && service.status === "up";
}

function clinicAppStatus(bySlug) {
  const allOk = CLINIC_APP_DEPENDENCIES.every((slug) => isUp(bySlug.get(slug)));
  const base = bySlug.get("clinic-app");
  if (!base) return null;
  return {
    ...base,
    name: "Clinic app",
    slug: "clinic-app",
    status: allOk ? "up" : "down",
  };
}

function publicServices(all) {
  const bySlug = new Map(all.map((s) => [s.slug, s]));
  const rows = [];
  const clinic = clinicAppStatus(bySlug);
  if (clinic) rows.push(clinic);
  for (const slug of ["help-docs", "website"]) {
    const row = bySlug.get(slug);
    if (row) rows.push(row);
  }
  return rows;
}

function overallState(services) {
  const down = services.filter((s) => s.status !== "up");
  if (down.length === 0) {
    return {
      kind: "ok",
      title: "All systems operational",
      detail: "The clinic app, website, and help docs are responding normally.",
    };
  }
  if (down.length === services.length) {
    return {
      kind: "down",
      title: "Services unavailable",
      detail: "We are looking into it. Please try again shortly.",
    };
  }
  const names = down.map((s) => s.name).join(", ");
  return {
    kind: "partial",
    title: "Some services need attention",
    detail: `Currently affected: ${names}.`,
  };
}

async function loadSummary() {
  let lastError;
  for (const url of DATA_URLS) {
    try {
      const res = await fetch(`${url}?t=${Date.now()}`, { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status} from ${url}`);
      const data = await res.json();
      if (!Array.isArray(data)) throw new Error("Unexpected data shape");
      return data;
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError || new Error("Could not load status data");
}

function renderOverall(services) {
  const root = document.getElementById("overall");
  const state = overallState(services);
  root.innerHTML = `
    <div class="overall__card is-${state.kind}">
      <span class="overall__pulse" aria-hidden="true"></span>
      <div class="overall__copy">
        <h2>${state.title}</h2>
        <p>${state.detail}</p>
      </div>
    </div>
  `;
}

function renderServices(services) {
  const list = document.getElementById("service-list");
  list.innerHTML = services
    .map((service, index) => {
      const slug = service.slug || "";
      const desc = DESCRIPTIONS[slug] || "Platform service";
      const up = service.status === "up";
      return `
        <li class="service" style="animation-delay: ${index * 40}ms">
          <div>
            <p class="service__name">${escapeHtml(service.name)}</p>
            <p class="service__desc">${escapeHtml(desc)}</p>
          </div>
          <span class="badge ${up ? "is-up" : "is-down"}">${statusLabel(service.status)}</span>
        </li>
      `;
    })
    .join("");
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function setUpdated(ok) {
  const el = document.getElementById("updated");
  if (!ok) {
    el.textContent = "Could not refresh";
    return;
  }
  const now = new Date();
  el.textContent = `Updated ${now.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  })}`;
}

async function refresh() {
  try {
    const all = await loadSummary();
    const services = publicServices(all);
    renderOverall(services);
    renderServices(services);
    setUpdated(true);
  } catch (err) {
    console.error(err);
    const root = document.getElementById("overall");
    root.innerHTML = `
      <div class="error-box" role="alert">
        We could not load the latest status right now. Please try again in a minute.
      </div>
    `;
    setUpdated(false);
  }
}

refresh();
setInterval(refresh, REFRESH_MS);
