"use client";

// Shared, mobile-friendly Analytics tab for every portal's product detail page.

import React from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export const CHART_COLORS = ["#0088FE", "#00C49F", "#FFBB28", "#FF8042", "#8884D8"];

/** Compact axis numbers so charts fit on phones: 20000 -> 20k, 1500 -> 1.5k */
export const compactNum = (v: unknown) => {
  const n = Number(v) || 0;
  const abs = Math.abs(n);
  if (abs >= 1_000_000) return `${+(n / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${+(n / 1_000).toFixed(abs >= 10_000 ? 0 : 1)}k`;
  return `${n}`;
};

const lkr = (value: unknown) => `LKR ${(Number(value) || 0).toLocaleString()}`;

type NameValue = { name: string; value: number };

export interface ProductAnalyticsChartsProps {
  priceTimeline: { date: string; costPrice?: number; sellingPrice?: number; mrp?: number }[];
  analytics: {
    monthly: { name: string; revenue: number; profit: number }[];
    business: NameValue[];
    reps: NameValue[];
  };
  businessTitle?: string;
}

const Empty = ({ text }: { text: string }) => (
  <div className="flex items-center justify-center h-[200px] text-muted-foreground text-sm">{text}</div>
);

export function ProductAnalyticsCharts({
  priceTimeline,
  analytics,
  businessTitle = "Sales by Business",
}: ProductAnalyticsChartsProps) {
  const business = analytics?.business ?? [];
  const reps = analytics?.reps ?? [];
  const monthly = analytics?.monthly ?? [];
  const businessTotal = business.reduce((s, b) => s + (Number(b.value) || 0), 0);
  const repsMax = Math.max(...reps.map((r) => Number(r.value) || 0), 1);

  return (
    <div className="grid gap-4 md:grid-cols-2">
      {/* Price History */}
      <Card className="min-w-0 md:col-span-2">
        <CardHeader className="p-4 sm:p-6">
          <CardTitle className="text-base sm:text-lg">Price History</CardTitle>
          <CardDescription>Cost price and selling price changes over time</CardDescription>
        </CardHeader>
        <CardContent className="px-2 pb-4 sm:px-6 sm:pb-6">
          {priceTimeline.length < 2 ? (
            <Empty text="No price changes recorded yet." />
          ) : (
            <ResponsiveContainer width="100%" height={260}>
              <LineChart data={priceTimeline} margin={{ top: 5, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} minTickGap={16} />
                <YAxis tickFormatter={compactNum} tick={{ fontSize: 11 }} width={40} />
                <Tooltip formatter={lkr} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Line type="monotone" dataKey="costPrice" name="Cost Price" stroke="#ef4444" strokeWidth={2} dot={{ r: 3 }} />
                <Line type="monotone" dataKey="sellingPrice" name="Selling Price" stroke="#22c55e" strokeWidth={2} dot={{ r: 3 }} />
                <Line type="monotone" dataKey="mrp" name="MRP" stroke="#3b82f6" strokeWidth={2} dot={{ r: 3 }} strokeDasharray="4 4" />
              </LineChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>

      {/* Monthly Sales & Profit */}
      <Card className="min-w-0 md:col-span-2">
        <CardHeader className="p-4 sm:p-6">
          <CardTitle className="text-base sm:text-lg">Monthly Sales & Profit</CardTitle>
          <CardDescription>Performance over the last 12 months</CardDescription>
        </CardHeader>
        <CardContent className="px-2 pb-4 sm:px-6 sm:pb-6">
          <ResponsiveContainer width="100%" height={280}>
            <ComposedChart data={monthly} margin={{ top: 5, right: 0, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="name" tick={{ fontSize: 11 }} minTickGap={8} />
              <YAxis yAxisId="left" tickFormatter={compactNum} tick={{ fontSize: 11 }} width={36} />
              <YAxis yAxisId="right" orientation="right" tickFormatter={compactNum} tick={{ fontSize: 11 }} width={36} />
              <Tooltip formatter={lkr} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar yAxisId="left" dataKey="revenue" name="Revenue" fill="#0088FE" radius={[3, 3, 0, 0]} maxBarSize={40} />
              <Line yAxisId="right" type="monotone" dataKey="profit" name="Profit" stroke="#00C49F" strokeWidth={2} />
            </ComposedChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {/* Sales by Business */}
      <Card className="min-w-0">
        <CardHeader className="p-4 sm:p-6">
          <CardTitle className="text-base sm:text-lg">{businessTitle}</CardTitle>
        </CardHeader>
        <CardContent className="px-4 pb-4 sm:px-6 sm:pb-6">
          {business.length === 0 ? (
            <Empty text="No sales yet." />
          ) : (
            <>
              <ResponsiveContainer width="100%" height={220}>
                <PieChart>
                  <Pie
                    data={business}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius="45%"
                    outerRadius="85%"
                    paddingAngle={business.length > 1 ? 2 : 0}
                  >
                    {business.map((_, index) => (
                      <Cell key={`cell-${index}`} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={lkr} />
                </PieChart>
              </ResponsiveContainer>
              <div className="mt-3 space-y-1.5">
                {business.map((b, index) => (
                  <div key={index} className="flex items-center gap-2 text-xs sm:text-sm">
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{ background: CHART_COLORS[index % CHART_COLORS.length] }}
                    />
                    <span className="truncate flex-1 min-w-0">{b.name}</span>
                    <span className="font-mono text-muted-foreground shrink-0">{lkr(b.value)}</span>
                    <span className="font-semibold w-10 text-right shrink-0">
                      {businessTotal > 0 ? Math.round(((Number(b.value) || 0) / businessTotal) * 100) : 0}%
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Top Selling Representatives */}
      <Card className="min-w-0">
        <CardHeader className="p-4 sm:p-6">
          <CardTitle className="text-base sm:text-lg">Top Selling Representatives</CardTitle>
        </CardHeader>
        <CardContent className="px-4 pb-4 sm:px-6 sm:pb-6">
          {reps.length === 0 ? (
            <Empty text="No sales yet." />
          ) : (
            <div className="space-y-3">
              {reps.map((r, index) => {
                const v = Number(r.value) || 0;
                return (
                  <div key={index} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
                      <span className="truncate min-w-0 font-medium">{r.name}</span>
                      <span className="font-mono text-muted-foreground shrink-0">{lkr(v)}</span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-muted overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.max((v / repsMax) * 100, 2)}%`,
                          background: CHART_COLORS[index % CHART_COLORS.length],
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
