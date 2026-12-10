/**
 * Browser-side cache for the B2B system's own API (staff dashboards).
 *
 * Why: every page loads its lists (products, customers, suppliers, settings…)
 * from /api/* again each time it opens. Each call is a billed Vercel function
 * run (CPU time), and staff wait for it. This layer sits under window.fetch,
 * so every existing fetch("/api/...") call benefits without changing pages.
 *
 * Rules
 * - Only same-origin GET requests to /api/* are touched. Shop APIs
 *   (/api/storefront), auth and notification calls pass straight through.
 * - Identical GETs that are in flight at the same moment share one request.
 * - Responses from the "lists" below are reused for a short time (TTL).
 * - ANY save (POST / PUT / PATCH / DELETE to /api/*) clears the whole cache,
 *   in this tab and in the user's other open tabs, so data is fresh after a save.
 * - fetch(url, { cache: "no-store" | "reload" }) always goes to the server.
 * - The cache is memory only: a page reload (F5) starts clean.
 * - After a save, listeners (onApiCacheCleared) are told, so lists already on
 *   screen through hooks/useCachedFetch refresh themselves in the background.
 */

type Entry = { at: number; status: number; statusText: string; headers: [string, string][]; body: ArrayBuffer };

/** How long (ms) a GET response may be reused, by path prefix. First match wins. */
const TTL_RULES: [prefix: string, ms: number][] = [
  // Settings and reference data: rarely change.
  ["/api/settings", 5 * 60_000],
  ["/api/suppliers", 5 * 60_000],
  ["/api/users", 5 * 60_000],
  ["/api/vehicles", 5 * 60_000],
  ["/api/product-families", 5 * 60_000],
  ["/api/invoice-books", 2 * 60_000],
  ["/api/receipt-books", 2 * 60_000],
  // Big lists that change during the day (stock moves with each invoice):
  // short reuse, and any save in this browser clears them at once.
  ["/api/products", 60_000],
  ["/api/customers", 60_000],
  ["/api/inventory", 30_000],
];

/** Never cached or shared (live status / auth / public shop). */
const BYPASS = ["/api/storefront", "/api/auth", "/api/notifications", "/api/cron", "/api/rep-locations"];

const store = new Map<string, Entry>();
const inflight = new Map<string, Promise<Entry>>();
let generation = 0; // bumps on every clear, so a request started before a save is not stored after it

const CHANNEL = "b2b-api-cache";
let channel: BroadcastChannel | null = null;

type ClearListener = () => void;
const clearListeners = new Set<ClearListener>();

/**
 * Be told when cached API data has gone stale (a save finished in this tab or
 * another tab). hooks/useCachedFetch uses this to refresh the lists on screen.
 */
export function onApiCacheCleared(fn: ClearListener): () => void {
  clearListeners.add(fn);
  return () => {
    clearListeners.delete(fn);
  };
}

/**
 * Drop every cached response.
 * broadcast: also clear the user's other open tabs.
 * notify: tell listeners (lists on screen) to refresh. Off for the clear made
 * just before a save starts, so lists refresh once — after the save — not twice.
 */
export function clearApiCache(broadcast = true, notify = true) {
  store.clear();
  inflight.clear();
  generation++;
  if (broadcast) channel?.postMessage("clear");
  if (notify) for (const fn of clearListeners) fn();
}

function ttlFor(path: string): number {
  for (const [prefix, ms] of TTL_RULES) if (path === prefix || path.startsWith(prefix + "/") || path.startsWith(prefix + "?")) return ms;
  return 0;
}

function toResponse(e: Entry): Response {
  // 204/304 etc. must not have a body.
  const body = e.status === 204 || e.status === 304 ? null : e.body.slice(0);
  return new Response(body, { status: e.status, statusText: e.statusText, headers: e.headers });
}

export function installApiCache() {
  if (typeof window === "undefined") return;
  const w = window as Window & { __b2bApiCache?: boolean };
  if (w.__b2bApiCache) return;
  w.__b2bApiCache = true;

  const realFetch = window.fetch.bind(window);
  try {
    channel = new BroadcastChannel(CHANNEL);
    channel.onmessage = () => clearApiCache(false);
  } catch {
    channel = null;
  }

  window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    let url: URL;
    let method: string;
    try {
      const raw = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      url = new URL(raw, window.location.href);
      method = (init?.method || (input instanceof Request ? input.method : "GET")).toUpperCase();
    } catch {
      return realFetch(input, init);
    }

    const path = url.pathname;
    if (url.origin !== window.location.origin || !path.startsWith("/api/") || path.startsWith("/api/storefront")) {
      return realFetch(input, init);
    }

    // A save (also login / logout): clear before (so nothing stale is served
    // meanwhile) and after (to drop anything fetched while the save was running).
    if (method !== "GET" && method !== "HEAD") {
      clearApiCache(false, false);
      try {
        return await realFetch(input, init);
      } finally {
        clearApiCache();
      }
    }
    if (method !== "GET" || input instanceof Request || BYPASS.some((p) => path.startsWith(p))) return realFetch(input, init);

    const key = path + url.search;
    const ttl = ttlFor(path);
    // Not a cached list (invoices, payments, reports, downloads…): untouched, streams as before.
    if (ttl === 0) return realFetch(input, init);
    const forceFresh = init?.cache === "no-store" || init?.cache === "reload" || init?.cache === "no-cache";

    if (!forceFresh && ttl > 0) {
      const hit = store.get(key);
      if (hit && Date.now() - hit.at < ttl) return toResponse(hit);
    }

    // Requests with an abort signal or custom headers run on their own (no sharing),
    // so one caller's abort can't cancel another's data.
    const shareable = !init?.signal && !init?.headers;
    if (shareable && !forceFresh) {
      const running = inflight.get(key);
      if (running) return toResponse(await running);
    }

    const gen = generation;
    const job = (async (): Promise<Entry> => {
      const res = await realFetch(input, init);
      const entry: Entry = {
        at: Date.now(),
        status: res.status,
        statusText: res.statusText,
        headers: [...res.headers.entries()],
        body: await res.arrayBuffer(),
      };
      if (ttl > 0 && res.ok && gen === generation) store.set(key, entry);
      return entry;
    })();

    if (shareable) {
      inflight.set(key, job);
      job.finally(() => {
        if (inflight.get(key) === job) inflight.delete(key);
      }).catch(() => {});
    }
    return toResponse(await job);
  };
}
