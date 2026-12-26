"use client";

import Link from "next/link";
import { TableCard, pct, profitClass, qty, rs, tdClass, thClass } from "../_lib";

type Row = {
  key: string; title: string; sub?: string; href?: string;
  received: number; sold: number; remaining: number; landedTotal: number;
  sales: number; costOfSales: number; profit: number; stockCost: number; stockSales: number;
};

/** Cost, sales and profit side by side. Used for shipments, suppliers and items. */
export function ProfitTable({ rows, first }: { rows: Row[]; first: string }) {
  if (!rows.length) return <p className="rounded-xl border bg-card p-8 text-center text-sm text-muted-foreground">Nothing received into stock yet.</p>;
  const right = `${tdClass} whitespace-nowrap text-right tabular-nums`;
  return (
    <TableCard>
      <thead className="border-b bg-muted/40">
        <tr>
          <th className={thClass}>{first}</th>
          {["Total cost", "Sold", "Sales", "Cost of sold", "Profit", "Margin", "Left in stock", "Profit if rest sells"].map((h) => (
            <th key={h} className={`${thClass} text-right`}>{h}</th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y">
        {rows.map((r) => (
          <tr key={r.key}>
            <td className={`${tdClass} min-w-44`}>
              {r.href ? <Link href={r.href} className="font-medium text-indigo-700 hover:underline">{r.title}</Link> : <span className="font-medium">{r.title}</span>}
              {r.sub && <div className="text-xs text-muted-foreground">{r.sub}</div>}
            </td>
            <td className={right}>{rs(r.landedTotal)}</td>
            <td className={right}>
              {qty(r.sold)} / {qty(r.received)}
              <div className="text-xs text-muted-foreground">{pct(r.sold, r.received)}</div>
            </td>
            <td className={right}>{rs(r.sales)}</td>
            <td className={right}>{rs(r.costOfSales)}</td>
            <td className={`${right} font-semibold ${profitClass(r.profit)}`}>{rs(r.profit)}</td>
            <td className={right}>{pct(r.profit, r.sales)}</td>
            <td className={right}>
              {qty(r.remaining)}
              <div className="text-xs text-muted-foreground">{rs(r.stockCost)}</div>
            </td>
            <td className={`${right} ${profitClass(r.profit + r.stockSales - r.stockCost)}`}>{rs(r.profit + r.stockSales - r.stockCost)}</td>
          </tr>
        ))}
      </tbody>
    </TableCard>
  );
}
