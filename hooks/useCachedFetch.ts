"use client";

/**
 * useCachedFetch — stale-while-revalidate data loading for staff pages
 * (same model as SWR / TanStack Query, without the extra dependency).
 *
 * What the user sees
 * - Opening a page that was seen in the last 5 minutes shows its data at once
 *   (no spinner); it is refreshed quietly in the background when older than 15s.
 * - After ANY save (POST/PUT/PATCH/DELETE to /api/*) in this tab or another tab,
 *   every list on screen refreshes itself in the background — no stale rows.
 * - Coming back to the tab / getting the network back refreshes lists older
 *   than a minute, so changes made by other staff show up without F5.
 * - Changing a filter (a new URL) keeps the old rows visible until the new
 *   ones arrive, instead of flashing an empty table.
 *
 * Correctness rules
 * - One request per URL at a time, shared by every component that wants it.
 * - A response that started before a save is never stored after it (generation
 *   check) — it is fetched again so the screen ends with post-save data.
 * - A late response for an old URL never overwrites the current one.
 * - At most MAX_ENTRIES URLs are kept (least recently used dropped first).
 *
 * Works with lib/client-api-cache.ts (the window.fetch layer): that layer
 * tells this one when a save has happened (onApiCacheCleared), and background
 * refreshes here bypass it so they really reach the server.
 */

import React, { useState, useEffect, useCallback, useRef } from "react";
import { onApiCacheCleared } from "@/lib/client-api-cache";

const FRESH_WINDOW_MS = 15_000; // younger than this: reuse, no network
const MAX_CACHE_AGE_MS = 5 * 60_000; // younger than this: show at once, refresh in background
const FOCUS_REVALIDATE_MS = 60_000; // on tab focus / reconnect, refresh lists older than this
const MAX_ENTRIES = 150;

type Entry = { data: unknown; at: number };
type Inflight = { promise: Promise<unknown>; gen: number };

const _cache = new Map<string, Entry>();
const _inflight = new Map<string, Inflight>();
/** url -> mounted hooks showing it; each is called when new data for the url lands. */
const _subscribers = new Map<string, Set<() => void>>();
/** Bumped on every invalidation; responses from an older generation are not stored. */
let _gen = 0;

// ---------------------------------------------------------------------------
// Store
// ---------------------------------------------------------------------------

function notify(url: string) {
  _subscribers.get(url)?.forEach((fn) => fn());
}

function writeEntry(url: string, data: unknown) {
  _cache.delete(url); // re-insert = most recently used
  _cache.set(url, { data, at: Date.now() });
  if (_cache.size > MAX_ENTRIES) {
    for (const key of _cache.keys()) {
      if (_cache.size <= MAX_ENTRIES) break;
      if (!_subscribers.get(key)?.size) _cache.delete(key); // never drop what's on screen
    }
  }
  notify(url);
}

/**
 * Fetch `url` once (shared by all callers) and store the result.
 * bypassHttpCache: skip the window.fetch cache layer and go to the server.
 */
function fetchUrl(url: string, bypassHttpCache: boolean, attempt = 0): Promise<unknown> {
  const running = _inflight.get(url);
  if (running && running.gen === _gen) return running.promise;

  const gen = _gen;
  const promise = fetch(url, { cache: bypassHttpCache ? "no-cache" : "default" })
    .then(async (res) => {
      if (!res.ok) throw new Error(`Request failed with status ${res.status}`);
      return res.json();
    })
    .then((json) => {
      if (gen !== _gen && attempt < 2) {
        // A save happened while this was loading: the data may predate it.
        return fetchUrl(url, true, attempt + 1);
      }
      writeEntry(url, json);
      return json;
    })
    .finally(() => {
      if (_inflight.get(url)?.promise === promise) _inflight.delete(url);
    });

  _inflight.set(url, { promise, gen });
  return promise;
}

/** Refresh, in the background, every URL currently on screen (optionally only old ones / matching ones). */
function revalidateMounted(filter?: (url: string, entry: Entry | undefined) => boolean) {
  for (const [url, subs] of _subscribers) {
    if (!subs.size) continue;
    if (filter && !filter(url, _cache.get(url))) continue;
    fetchUrl(url, true).catch(() => {
      /* the screen keeps its current data; the hook shows errors on its own loads */
    });
  }
}

// Saves are detected by the window.fetch layer. Everything is marked stale at
// once (data kept for display, in-flight loads won't be stored); the refresh of
// what's on screen is batched so a burst of saves causes one round of loads.
let _invalidateTimer: ReturnType<typeof setTimeout> | null = null;
function scheduleInvalidateAll() {
  _gen++;
  for (const entry of _cache.values()) entry.at = 0;
  if (_invalidateTimer) clearTimeout(_invalidateTimer);
  _invalidateTimer = setTimeout(() => {
    _invalidateTimer = null;
    revalidateMounted();
  }, 150);
}

let _globalListenersInstalled = false;
function installGlobalListeners() {
  if (_globalListenersInstalled || typeof window === "undefined") return;
  _globalListenersInstalled = true;

  onApiCacheCleared(scheduleInvalidateAll);

  const refreshOld = () => {
    if (document.visibilityState !== "visible") return;
    const now = Date.now();
    revalidateMounted((_url, entry) => !entry || now - entry.at > FOCUS_REVALIDATE_MS);
  };
  document.addEventListener("visibilitychange", refreshOld);
  window.addEventListener("online", refreshOld);
}

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

export function useCachedFetch<T>(
  url: string,
  fallback: T,
  onError?: (err: Error) => void
): {
  data: T;
  loading: boolean;
  error: string | null;
  refetch: () => void;
  setData: React.Dispatch<React.SetStateAction<T>>;
} {
  installGlobalListeners();

  const initial = url ? _cache.get(url) : undefined;
  const initialUsable = !!initial && Date.now() - initial.at < MAX_CACHE_AGE_MS;

  const [data, setDataState] = useState<T>(() => (initialUsable ? (initial!.data as T) : fallback));
  const [loading, setLoading] = useState<boolean>(() => !!url && !initialUsable);
  const [error, setError] = useState<string | null>(null);

  const urlRef = useRef(url);
  urlRef.current = url;
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;
  const dataRef = useRef(data);
  dataRef.current = data;
  const mountedRef = useRef(true);

  const load = useCallback(
    async (force: boolean) => {
      if (!url) {
        setLoading(false);
        return;
      }
      const existing = _cache.get(url);
      const age = existing ? Date.now() - existing.at : Infinity;
      const hasUsable = !!existing && (age < MAX_CACHE_AGE_MS || existing.at === 0);

      if (!force && existing && age < FRESH_WINDOW_MS) {
        setDataState(existing.data as T);
        setLoading(false);
        return;
      }
      if (!hasUsable) setLoading(true); // otherwise keep showing data, refresh quietly
      setError(null);

      try {
        // A forced reload, or a background refresh of data we already have,
        // must reach the server; a first load may use the fetch-layer copy.
        await fetchUrl(url, force || !!existing);
        // New data is delivered through the subscription below.
      } catch (err: unknown) {
        if (!mountedRef.current || urlRef.current !== url) return;
        const e = err instanceof Error ? err : new Error(String(err));
        setError(e.message);
        if (!hasUsable) onErrorRef.current?.(e); // a background refresh failing stays quiet
      } finally {
        if (mountedRef.current && urlRef.current === url) setLoading(false);
      }
    },
    [url]
  );

  // Subscribe to this URL: show cached data at once, take every update, load.
  useEffect(() => {
    mountedRef.current = true;
    if (!url) {
      setLoading(false);
      return;
    }

    const apply = () => {
      if (urlRef.current !== url) return;
      const entry = _cache.get(url);
      if (entry) setDataState(entry.data as T);
    };

    const cached = _cache.get(url);
    if (cached && (Date.now() - cached.at < MAX_CACHE_AGE_MS || cached.at === 0)) {
      setDataState(cached.data as T);
      setLoading(false);
    }

    let subs = _subscribers.get(url);
    if (!subs) _subscribers.set(url, (subs = new Set()));
    subs.add(apply);

    load(false);

    return () => {
      subs!.delete(apply);
      if (!subs!.size) _subscribers.delete(url);
    };
  }, [url, load]);

  useEffect(
    () => () => {
      mountedRef.current = false;
    },
    []
  );

  const refetch = useCallback(() => {
    load(true);
  }, [load]);

  // Local (optimistic) edits are kept in the cache and shown by every
  // component on the same URL.
  const setData: React.Dispatch<React.SetStateAction<T>> = useCallback(
    (action) => {
      const next =
        typeof action === "function" ? (action as (prev: T) => T)(dataRef.current) : action;
      dataRef.current = next;
      setDataState(next);
      if (url) writeEntry(url, next);
    },
    [url]
  );

  // Legacy pattern-based events (invalidateCache / invalidate*Caches below).
  useEffect(() => {
    if (typeof window === "undefined" || !url) return;

    const onInvalidated = (e: Event) => {
      const pattern = (e as CustomEvent<{ pattern?: string }>).detail?.pattern;
      if (!pattern || url.includes(pattern)) load(true);
    };
    const onPayment = () => {
      if (PAYMENT_PATTERNS.some((p) => url.includes(p))) load(true);
    };
    const onFinance = () => {
      if (FINANCE_PATTERNS.some((p) => url.includes(p))) load(true);
    };

    window.addEventListener("b2b:cache-invalidated", onInvalidated);
    window.addEventListener("b2b:payment-mutated", onPayment);
    window.addEventListener("b2b:finance-mutated", onFinance);
    return () => {
      window.removeEventListener("b2b:cache-invalidated", onInvalidated);
      window.removeEventListener("b2b:payment-mutated", onPayment);
      window.removeEventListener("b2b:finance-mutated", onFinance);
    };
  }, [url, load]);

  return { data, loading, error, refetch, setData };
}

// ---------------------------------------------------------------------------
// Manual invalidation (kept for existing callers). Saves through /api already
// refresh everything on screen; these force it for a specific area.
// ---------------------------------------------------------------------------

const PAYMENT_PATTERNS = [
  "/api/payments",
  "/api/invoices",
  "/api/orders",
  "/api/admin/calendar",
  "/api/finance/cheques",
  "/api/cheques",
  "/api/customers",
  "/api/targets",
];

const FINANCE_PATTERNS = ["/api/finance", "/api/bank-statements", "/api/salaries", "/api/expenses"];

function dropMatching(patterns: string[]) {
  _gen++;
  for (const key of [..._cache.keys()]) {
    if (patterns.some((p) => key.includes(p))) {
      if (_subscribers.get(key)?.size) _cache.get(key)!.at = 0; // keep showing it until fresh data lands
      else _cache.delete(key);
    }
  }
}

/**
 * Manually removes cache entries matching `pattern` (all when omitted).
 * Broadcasts an event so any currently mounted components refresh.
 */
export function invalidateCache(pattern?: string): void {
  if (pattern) dropMatching([pattern]);
  else {
    _gen++;
    for (const [key, entry] of [..._cache.entries()]) {
      if (_subscribers.get(key)?.size) entry.at = 0;
      else _cache.delete(key);
    }
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("b2b:cache-invalidated", { detail: { pattern } }));
  }
}

/** Invalidates all payment & invoice related caches. */
export function invalidatePaymentCaches(): void {
  dropMatching(PAYMENT_PATTERNS);
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("b2b:payment-mutated"));
}

/** Invalidates all finance & banking related caches. */
export function invalidateFinanceCaches(): void {
  dropMatching(FINANCE_PATTERNS);
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("b2b:finance-mutated"));
}
