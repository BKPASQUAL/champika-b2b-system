// Smart text search used by product pickers and product lists.
//
// - Any word order, partial words:      "base yaki"      -> "Yaki 13A Plug Base"
// - Spacing / punctuation ignored:      "13 a plugbase"  -> "13A Plug Base"
// - Small typos in plain words:          "yakki plag"     -> "Yaki ... Plug ..."
//   (1 letter for 4-6 letter words, 2 for 7+; never in words with digits, so 13A ≠ 15A)
// - Optional "close matches": one missing word is allowed, ranked lower.
//
// smartScore() returns 0 for no match, otherwise a score in (0, 1] — higher is better.

export interface SmartSearchOptions {
  /** Allow one query word (two for long queries) to have no match. Default false. */
  allowMissing?: boolean;
}

interface Prepared {
  tokens: string[];
  compact: string; // all tokens joined, no spaces
  norm: string; // tokens joined with single spaces
}

const prepCache = new Map<string, Prepared>();

export function normalizeText(s: string): string {
  return (s || "")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9඀-෿]+/g, " ") // keep latin letters, digits, Sinhala
    .trim();
}

function prepare(text: string): Prepared {
  let p = prepCache.get(text);
  if (p) return p;
  const norm = normalizeText(text);
  const tokens = norm ? norm.split(" ") : [];
  p = { tokens, compact: tokens.join(""), norm };
  if (prepCache.size > 20000) prepCache.clear();
  prepCache.set(text, p);
  return p;
}

/** Query words; "13 a" is joined into "13a" so it matches "13A". */
function queryTokens(query: string): string[] {
  const raw = normalizeText(query).split(" ").filter(Boolean);
  const out: string[] = [];
  for (let i = 0; i < raw.length; i++) {
    const t = raw[i];
    const next = raw[i + 1];
    if (next && /^\d+$/.test(t) && /^[a-z]{1,2}$/.test(next)) {
      out.push(t + next);
      i++;
    } else {
      out.push(t);
    }
  }
  return out;
}

const hasDigit = (s: string) => /\d/.test(s);

/** Optimal string alignment distance (Levenshtein + adjacent swap), stops early past max. */
function editDistance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const m = a.length;
  const n = b.length;
  let prev2: number[] = [];
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        v = Math.min(v, prev2[j - 2] + 1);
      }
      cur.push(v);
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > max) return max + 1;
    prev2 = prev;
    prev = cur;
  }
  return prev[n];
}

function wordScore(q: string, p: Prepared): number {
  if (!p.tokens.length) return 0;
  if (p.tokens.includes(q)) return 1;
  if (p.tokens.some((t) => t.startsWith(q))) return 0.9;
  if (q.length >= 2 && p.compact.includes(q)) return 0.75;

  // Typos: plain words of 4+ letters only
  if (q.length < 4 || hasDigit(q)) return 0;
  const max = q.length >= 7 ? 2 : 1;
  let best = max + 1;
  for (const t of p.tokens) {
    if (hasDigit(t) || t.length < 3) continue;
    best = Math.min(best, editDistance(q, t, max));
    // partly typed long word: compare with the same-length start of the token
    if (t.length > q.length) best = Math.min(best, editDistance(q, t.slice(0, q.length), max));
    if (best === 1 && max === 1) break;
  }
  return best <= max ? 0.6 - 0.1 * (best - 1) : 0;
}

/**
 * Score `primary` (e.g. name + SKU) and optional `secondary` (category, supplier, …)
 * against `query`. Secondary matches count, at a lower weight.
 */
export function smartScore(
  query: string,
  primary: string,
  secondary = "",
  opts: SmartSearchOptions = {}
): number {
  const qs = queryTokens(query);
  if (qs.length === 0) return 1;

  const p = prepare(primary);
  const s = secondary ? prepare(secondary) : null;

  let sum = 0;
  let matched = 0;
  for (const q of qs) {
    const ws = Math.max(wordScore(q, p), s ? wordScore(q, s) * 0.7 : 0);
    // Words with digits (16A, 3M, 0114) tell products apart: they must always match
    if (ws === 0 && hasDigit(q)) return 0;
    if (ws > 0) matched++;
    sum += ws;
  }

  const n = qs.length;
  const allowedMissing = opts.allowMissing ? (n <= 1 ? 0 : n <= 4 ? 1 : Math.floor(n * 0.3)) : 0;
  if (matched < n - allowedMissing) return 0;

  let score = sum / n;
  if (matched < n) score *= 0.5; // close match, below full matches

  // Whole query typed as one phrase (spaces ignored), e.g. "plugbase" / "13a plug"
  const qCompact = qs.join("");
  if (qCompact.length >= 3 && p.compact.includes(qCompact)) score = Math.max(score, 0.95);
  // Name starts with the first word typed
  if (p.tokens[0]?.startsWith(qs[0])) score += 0.05;

  return Math.min(1, Math.max(0.01, score));
}

/** Filter + sort a list by smart score (best first). Empty query keeps the list as is. */
export function smartFilter<T>(
  items: T[],
  query: string,
  fields: (item: T) => { primary: string; secondary?: string },
  opts?: SmartSearchOptions
): T[] {
  if (!query.trim()) return items;
  const scored: { item: T; score: number; i: number }[] = [];
  items.forEach((item, i) => {
    const f = fields(item);
    const score = smartScore(query, f.primary, f.secondary, opts);
    if (score > 0) scored.push({ item, score, i });
  });
  scored.sort((a, b) => b.score - a.score || a.i - b.i);
  return scored.map((x) => x.item);
}
