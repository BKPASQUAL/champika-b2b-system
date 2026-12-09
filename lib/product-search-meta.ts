// Extra searchable text for products (category, sub-category, supplier, brand, family),
// so every product picker can match on them even though most pickers only pass name + SKU.
// Loaded once per browser session from /api/products?fields=search, looked up by SKU
// (found in the picker's text) or by exact product name.

let bySku: Map<string, string> | null = null;
let byName: Map<string, string> | null = null;
let loading: Promise<void> | null = null;
let loadedAt = 0;
const REFRESH_MS = 15 * 60_000;

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");

export function ensureProductSearchMeta(): void {
  if (typeof window === "undefined") return;
  // Staff screens only — the public shop has its own search.
  if (!window.location.pathname.startsWith("/dashboard")) return;
  if (loading) return;
  if (bySku && Date.now() - loadedAt < REFRESH_MS) return;

  loading = fetch("/api/products?fields=search")
    .then((r) => (r.ok ? r.json() : []))
    .then((rows: [string, string, string][]) => {
      if (!Array.isArray(rows)) return;
      const s = new Map<string, string>();
      const n = new Map<string, string>();
      for (const [sku, name, extra] of rows) {
        if (!extra) continue;
        if (sku) s.set(sku.toLowerCase(), extra);
        if (name) n.set(norm(name), extra);
      }
      bySku = s;
      byName = n;
      loadedAt = Date.now();
    })
    .catch(() => {})
    .finally(() => {
      loading = null;
    });
}

const SKU_RE = /\b[a-z]{1,4}-\d{2,6}\b/gi;

/** Extra text for a picker item, or null when the item is not a known product. */
export function getProductSearchMeta(value: string): string | null {
  if (!bySku || !value) return null;
  const skus = value.match(SKU_RE);
  if (skus) {
    for (const sku of skus) {
      const hit = bySku.get(sku.toLowerCase());
      if (hit) return hit;
    }
  }
  return byName?.get(norm(value)) ?? null;
}
