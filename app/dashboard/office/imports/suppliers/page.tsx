"use client";

import { useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useCachedFetch } from "@/hooks/useCachedFetch";
import { CURRENCY_LABEL, type Currency } from "@/lib/import-costing";
import { Field, inputClass, money, PageState, PageTitle, rs, send, TableCard, tdClass, thClass } from "../_lib";

type Supplier = {
  id: string; name: string; contactPerson: string; phone: string; wechat: string; email: string; city: string; productsNote: string;
  notes: string; currency: Currency; isActive: boolean; shipments: number; items: number; paidLkr: number;
  balances: { currency: Currency; ordered: number; paid: number; balance: number }[];
};
const blank = { name: "", contactPerson: "", phone: "", wechat: "", email: "", city: "", productsNote: "", notes: "", currency: "CNY" as Currency, isActive: true };
const TEXT_FIELDS: [keyof typeof blank, string][] = [
  ["name", "Supplier / factory name *"], ["contactPerson", "Contact person"], ["wechat", "WeChat"], ["phone", "Phone / WhatsApp"],
  ["email", "Email"], ["city", "City / market"], ["productsNote", "What they supply"], ["notes", "Notes (bank details etc.)"],
];

export default function ChinaSuppliersPage() {
  const { data, loading, error, refetch } = useCachedFetch<Supplier[]>("/api/imports/suppliers", []);
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<string | null>(null); // supplier id, "new", or closed
  const [f, setF] = useState(blank);
  const [saving, setSaving] = useState(false);

  if (loading || error) return <PageState loading={loading} error={error} retry={refetch} />;

  const start = (s?: Supplier) => {
    setF(s ? { name: s.name, contactPerson: s.contactPerson, phone: s.phone, wechat: s.wechat, email: s.email, city: s.city,
      productsNote: s.productsNote, notes: s.notes, currency: s.currency, isActive: s.isActive } : blank);
    setEditing(s?.id ?? "new");
  };
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const ok = editing === "new" ? await send("suppliers", "POST", f, "Supplier added") : await send(`suppliers/${editing}`, "PUT", f, "Supplier saved");
    setSaving(false);
    if (ok) setEditing(null); // the list refreshes itself after a save
  };
  const q = search.trim().toLowerCase();
  const rows = data.filter((s) => !q || [s.name, s.contactPerson, s.city, s.productsNote, s.wechat, s.phone].join(" ").toLowerCase().includes(q));

  return (
    <div className="space-y-5">
      <PageTitle title="China Suppliers" sub="Private to this portal. Distribution only shows one supplier, “China”.">
        <Button className="bg-indigo-600 hover:bg-indigo-700" onClick={() => start()}><Plus className="mr-1 h-4 w-4" />Add supplier</Button>
      </PageTitle>
      <input className={`${inputClass} max-w-xs`} placeholder="Search supplier…" value={search} onChange={(e) => setSearch(e.target.value)} />
      {rows.length === 0 ? (
        <p className="rounded-xl border bg-card p-8 text-center text-sm text-muted-foreground">{data.length ? "No supplier matches." : "No China suppliers yet."}</p>
      ) : (
        <TableCard>
          <thead className="border-b bg-muted/40">
            <tr>
              <th className={thClass}>Supplier</th><th className={thClass}>Contact</th><th className={thClass}>Supplies</th>
              <th className={`${thClass} text-right`}>Shipments</th><th className={`${thClass} text-right`}>Ordered</th>
              <th className={`${thClass} text-right`}>Paid</th><th className={`${thClass} text-right`}>To pay</th><th />
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((s) => {
              const col = (k: "ordered" | "paid" | "balance") =>
                s.balances.length ? s.balances.map((b) => (
                  <div key={b.currency} className={k === "balance" && b.balance > 0.005 ? "font-semibold text-red-600" : ""}>{money(b[k], b.currency)}</div>
                )) : "-";
              return (
                <tr key={s.id} className={s.isActive ? "" : "opacity-50"}>
                  <td className={`${tdClass} min-w-40`}><span className="font-medium">{s.name}</span><div className="text-xs text-muted-foreground">{[s.city, !s.isActive && "Inactive"].filter(Boolean).join(" · ")}</div></td>
                  <td className={tdClass}>{s.contactPerson}<div className="text-xs text-muted-foreground">{[s.wechat && `WeChat ${s.wechat}`, s.phone].filter(Boolean).join(" · ")}</div></td>
                  <td className={`${tdClass} max-w-60`}>{s.productsNote || "-"}</td>
                  <td className={`${tdClass} text-right tabular-nums`}>{s.shipments}</td>
                  <td className={`${tdClass} whitespace-nowrap text-right tabular-nums`}>{col("ordered")}</td>
                  <td className={`${tdClass} whitespace-nowrap text-right tabular-nums`}>{col("paid")}{s.paidLkr > 0 && <div className="text-xs text-muted-foreground">{rs(s.paidLkr)}</div>}</td>
                  <td className={`${tdClass} whitespace-nowrap text-right tabular-nums`}>{col("balance")}</td>
                  <td className={`${tdClass} whitespace-nowrap text-right`}>
                    <Button size="icon" variant="ghost" aria-label={`Edit ${s.name}`} onClick={() => start(s)}><Pencil className="h-4 w-4" /></Button>
                    <Button size="icon" variant="ghost" aria-label={`Delete ${s.name}`} onClick={() => confirm(`Delete ${s.name}?`) && send(`suppliers/${s.id}`, "DELETE", undefined, "Supplier deleted")}>
                      <Trash2 className="h-4 w-4 text-red-600" />
                    </Button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </TableCard>
      )}

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader><DialogTitle>{editing === "new" ? "Add China supplier" : "Edit supplier"}</DialogTitle></DialogHeader>
          <form onSubmit={save} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              {TEXT_FIELDS.map(([k, label]) => (
                <Field key={k} label={label}>
                  <input className={inputClass} required={k === "name"} value={f[k] as string} onChange={(e) => setF((x) => ({ ...x, [k]: e.target.value }))} />
                </Field>
              ))}
              <Field label="They quote prices in">
                <select className={inputClass} value={f.currency} onChange={(e) => setF((x) => ({ ...x, currency: e.target.value as Currency }))}>
                  {(["CNY", "USD", "LKR"] as Currency[]).map((c) => <option key={c} value={c}>{CURRENCY_LABEL[c]}</option>)}
                </select>
              </Field>
              <label className="flex items-center gap-2 self-end pb-2 text-sm">
                <input type="checkbox" checked={f.isActive} onChange={(e) => setF((x) => ({ ...x, isActive: e.target.checked }))} />Active
              </label>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditing(null)}>Cancel</Button>
              <Button type="submit" disabled={saving} className="bg-indigo-600 hover:bg-indigo-700">{saving ? "Saving…" : "Save"}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
