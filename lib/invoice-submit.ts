"use client";
// Browser-side "Save bill" call with duplicate protection (server side: lib/invoice-duplicates.ts).
//
// - Every bill gets a save ID (clientRequestId). Pressing Save again for the SAME bill (same
//   customer, items, amount) re-uses that ID, even after a page reload, so the server returns
//   the bill it already made instead of making a second one.
// - Connection errors are retried automatically with the same ID (safe now).
// - If the server finds the same bill made a few minutes ago (other page / other user), the
//   user is asked before a second bill is created.
//
// Returns a normal fetch Response, so pages keep their `res.ok` / `res.json()` code.

const STORE_KEY = "bill-save-ids";
const KEEP_MS = 6 * 60 * 60 * 1000; // a save ID is remembered for 6 hours

type Store = Record<string, { id: string; at: number }>;

function readStore(): Store {
  try {
    const raw = JSON.parse(localStorage.getItem(STORE_KEY) || "{}") as Store;
    const now = Date.now();
    for (const k of Object.keys(raw)) if (now - raw[k].at > KEEP_MS) delete raw[k];
    return raw;
  } catch {
    return {};
  }
}
function writeStore(s: Store) {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(s));
  } catch {
    /* storage full / private mode */
  }
}

/** Same bill content → same fingerprint. */
function fingerprint(payload: Record<string, any>): string {
  const items = Array.isArray(payload.items)
    ? payload.items
        .map((i: any) => `${i.productId}:${i.quantity}:${i.freeQuantity || 0}:${i.unitPrice}`)
        .sort()
        .join(",")
    : "";
  const returns = Array.isArray(payload.returnItems)
    ? payload.returnItems.map((r: any) => `${r.productId}:${r.quantity}:${r.returnType}`).sort().join(",")
    : "";
  const raw = [payload.customerId, payload.businessId, payload.grandTotal, payload.invoiceDate, items, returns].join("|");
  let h = 0;
  for (let i = 0; i < raw.length; i++) h = (Math.imul(31, h) + raw.charCodeAt(i)) | 0;
  return `${raw.length}-${(h >>> 0).toString(36)}`;
}

function newId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

function jsonResponse(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

export async function postNewInvoice(
  payload: Record<string, any>,
  options: {
    /** Ask before saving when the same bill was made a few minutes ago. Off for walk-in sales. */
    checkDuplicate?: boolean;
  } = {}
): Promise<Response> {
  const checkDuplicate = options.checkDuplicate !== false;
  const fp = fingerprint(payload);
  const store = readStore();
  const saveId = store[fp]?.id || newId();
  store[fp] = { id: saveId, at: Date.now() };
  writeStore(store);

  const forget = () => {
    const s = readStore();
    delete s[fp];
    writeStore(s);
  };

  let allowDuplicate = false;
  for (let attempt = 0; attempt < 4; attempt++) {
    let res: Response;
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 60_000);
      try {
        res = await fetch("/api/invoices", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...payload, clientRequestId: saveId, checkDuplicate, allowDuplicate }),
          signal: controller.signal,
        });
      } finally {
        clearTimeout(timer);
      }
    } catch {
      // No answer (connection lost / timeout). The bill may or may not be saved: try again
      // with the same save ID — the server returns the saved bill if it exists.
      if (attempt < 3) {
        await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
        continue;
      }
      return jsonResponse(
        {
          error:
            "No connection to the server. The bill was NOT confirmed. Check your connection and press Save again — it will not make a duplicate.",
        },
        503
      );
    }

    if (res.ok) {
      forget(); // done: a new bill with the same items later is a new save
      return res;
    }

    if (res.status === 409) {
      const data = await res.clone().json().catch(() => ({} as any));
      if (data?.possibleDuplicate && !allowDuplicate) {
        const d = data.possibleDuplicate;
        const mins = Math.max(0, Math.round((Date.now() - new Date(d.createdAt).getTime()) / 60000));
        const ok = window.confirm(
          `Possible duplicate bill!\n\n` +
            `Bill ${d.invoiceNo} for this customer with the SAME items and amount ` +
            `(LKR ${Number(d.totalAmount).toLocaleString()}) was made ${mins} min ago` +
            `${d.createdByName ? ` by ${d.createdByName}` : ""}.\n\n` +
            `Press OK only if the customer really wants a SECOND bill.\nPress Cancel to stop.`
        );
        if (!ok) {
          forget();
          return jsonResponse({ error: `Not saved: bill ${d.invoiceNo} already exists.`, cancelled: true }, 409);
        }
        allowDuplicate = true;
        continue;
      }
      if (data?.inProgress) return res; // keep the save ID: the first save is still running
    }

    if (res.status >= 500) {
      // Server error: the bill may be saved already (a step after the invoice failed), or the
      // server undid a half save. KEEP the save ID: pressing Save again either returns the
      // saved bill or saves it fresh — never a second bill.
      const data = await res.clone().json().catch(() => ({} as any));
      return jsonResponse(
        {
          ...data,
          error: `${data?.error || "Server error"}. Press Save again — it will not make a duplicate bill.`,
        },
        res.status
      );
    }

    // Rejected (wrong data, customer blocked, …): nothing was saved, start fresh next time
    forget();
    return res;
  }
  return jsonResponse({ error: "Could not save the bill. Please try again." }, 500);
}
