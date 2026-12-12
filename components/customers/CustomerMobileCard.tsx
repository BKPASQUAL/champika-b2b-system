"use client";

// Shared mobile / tablet customer card + sort bar for every portal's
// Customers page (Admin, Distribution, Orange, Sierra, Wireman).
// Each portal passes its own colour, chips and extra action buttons.

import React from "react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertOctagon,
  ArrowDown,
  ArrowUp,
  Building2,
  CheckCircle2,
  Edit,
  Eye,
  Loader2,
  MapPin,
  Phone,
  Trash2,
  Users,
  XCircle,
} from "lucide-react";

export type CustomerCardStatus = "Active" | "Inactive" | "Blocked" | string;

const STATUS_BORDER: Record<string, string> = {
  Active: "border-l-green-400",
  Inactive: "border-l-gray-300",
  Blocked: "border-l-red-400",
};

function StatusBadge({ status }: { status: CustomerCardStatus }) {
  if (status === "Active")
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-green-100 text-green-700">
        <CheckCircle2 className="w-3 h-3 mr-1" /> Active
      </span>
    );
  if (status === "Blocked")
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-red-50 text-red-600 border border-red-200">
        <AlertOctagon className="w-3 h-3 mr-1" /> Blocked
      </span>
    );
  return (
    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-gray-100 text-gray-600">
      <XCircle className="w-3 h-3 mr-1" /> {status || "Inactive"}
    </span>
  );
}

export interface CustomerCardAction {
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  /** Tailwind classes for colour, e.g. "text-emerald-700 border-emerald-200 hover:bg-emerald-50" */
  className?: string;
  onClick?: () => void;
  /** Render as a link instead (e.g. Google Maps directions). */
  href?: string;
  busy?: boolean;
  disabled?: boolean;
}

export interface CustomerMobileCardProps {
  shopName: string;
  ownerName?: string | null;
  route?: string | null;
  phone?: string | null;
  status: CustomerCardStatus;
  outstanding: number;
  creditLimit: number;
  /** Avatar colours, e.g. "bg-orange-100 text-orange-700" */
  avatarClass?: string;
  /** Business pill (Admin shows which business the customer belongs to). */
  business?: { label: string; className?: string } | null;
  /** Small badges under the name (e.g. "Internal" pin). */
  badges?: React.ReactNode;
  /** Light tinted background (e.g. pinned internal customers). */
  highlightClass?: string;
  onOpen: () => void;
  onEdit: () => void;
  onDelete: () => void;
  /** Extra icon buttons shown on the right of the footer. */
  actions?: CustomerCardAction[];
}

export function CustomerMobileCard({
  shopName,
  ownerName,
  route,
  phone,
  status,
  outstanding,
  creditLimit,
  avatarClass = "bg-blue-100 text-blue-700",
  business,
  badges,
  highlightClass,
  onOpen,
  onEdit,
  onDelete,
  actions = [],
}: CustomerMobileCardProps) {
  const owed = Number(outstanding) || 0;
  const limit = Number(creditLimit) || 0;
  const usedPct = limit > 0 ? Math.min(100, Math.round((owed / limit) * 100)) : 0;
  const overLimit = limit > 0 && owed > limit;

  return (
    <div
      onClick={(e) => {
        if ((e.target as HTMLElement).closest("button, a")) return;
        onOpen();
      }}
      className={`flex flex-col min-w-0 overflow-hidden rounded-xl border border-l-4 ${
        STATUS_BORDER[status] ?? "border-l-gray-300"
      } ${highlightClass || "bg-white"} shadow-sm cursor-pointer transition-colors hover:border-blue-300 hover:shadow ${
        status !== "Active" ? "opacity-80" : ""
      }`}
    >
      {/* Header: avatar + name + status */}
      <div className="flex items-start gap-3 p-3 pb-2">
        <Avatar className={`h-10 w-10 shrink-0 ${avatarClass}`}>
          <AvatarFallback className="text-xs font-bold bg-transparent">
            {shopName.substring(0, 2).toUpperCase()}
          </AvatarFallback>
        </Avatar>
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2">
            <div className="font-semibold text-sm leading-snug text-slate-900 line-clamp-2" title={shopName}>
              {shopName}
            </div>
            <span className="shrink-0">
              <StatusBadge status={status} />
            </span>
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted-foreground">
            {ownerName && <span className="truncate max-w-[60%]">{ownerName}</span>}
            {ownerName && route && <span className="text-slate-300">•</span>}
            {route && (
              <span className="inline-flex items-center gap-0.5">
                <MapPin className="w-3 h-3" /> {route}
              </span>
            )}
          </div>
          {badges && <div className="mt-1 flex flex-wrap gap-1">{badges}</div>}
        </div>
      </div>

      {/* Chips: phone + business */}
      {(phone || business) && (
        <div className="flex flex-wrap gap-1.5 px-3 pb-2">
          {phone && (
            <a
              href={`tel:${phone}`}
              className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 hover:bg-emerald-100"
            >
              <Phone className="w-3 h-3" /> {phone}
            </a>
          )}
          {business && (
            <span
              className={`inline-flex items-center min-w-0 max-w-full gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium ${
                business.className || "bg-gray-100 text-gray-600"
              }`}
            >
              <Building2 className="w-3 h-3 shrink-0" />
              <span className="truncate">{business.label}</span>
            </span>
          )}
        </div>
      )}

      {/* Balance strip */}
      <div className="mx-3 mb-3 mt-auto rounded-lg border bg-slate-50/70">
        <div className="grid grid-cols-2 divide-x">
          <div className="px-2 py-1.5 text-center min-w-0">
            <div className="text-[10px] uppercase tracking-wide text-muted-foreground">Outstanding</div>
            <div className={`text-sm font-bold truncate tabular-nums ${owed > 0 ? "text-red-600" : "text-slate-400"}`}>
              {owed > 0 ? `LKR ${owed.toLocaleString(undefined, { maximumFractionDigits: 2 })}` : "-"}
            </div>
          </div>
          <div className="px-2 py-1.5 text-center min-w-0">
            <div className="text-[10px] uppercase tracking-wide text-muted-foreground">Credit Limit</div>
            <div className={`text-sm font-semibold truncate tabular-nums ${limit > 0 ? "text-slate-800" : "text-slate-400"}`}>
              {limit > 0 ? `LKR ${limit.toLocaleString()}` : "-"}
            </div>
          </div>
        </div>
        {limit > 0 && owed > 0 && (
          <div className="px-2 pb-1.5">
            <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
              <div
                className={`h-full rounded-full ${overLimit ? "bg-red-500" : usedPct >= 80 ? "bg-amber-500" : "bg-emerald-500"}`}
                style={{ width: `${Math.max(usedPct, 3)}%` }}
              />
            </div>
            <div className={`mt-0.5 text-[10px] text-right ${overLimit ? "text-red-600 font-semibold" : "text-muted-foreground"}`}>
              {overLimit ? "Over credit limit" : `${usedPct}% of limit used`}
            </div>
          </div>
        )}
      </div>

      {/* Footer actions */}
      <div className="flex flex-wrap items-center gap-1.5 border-t px-3 py-2">
        <Button variant="outline" size="sm" className="h-8 px-2.5 text-xs" onClick={onOpen}>
          <Eye className="w-3.5 h-3.5 mr-1" /> View
        </Button>
        <Button variant="outline" size="sm" className="h-8 px-2.5 text-xs" onClick={onEdit}>
          <Edit className="w-3.5 h-3.5 mr-1" /> Edit
        </Button>
        <div className="ml-auto flex items-center gap-1.5">
          {actions.map((a) => {
            const Icon = a.icon;
            const cls = `inline-flex h-8 w-8 items-center justify-center ${a.className ?? ""}`;
            const inner = a.busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Icon className="w-3.5 h-3.5" />;
            return a.href ? (
              <a
                key={a.label}
                href={a.href}
                target="_blank"
                rel="noopener noreferrer"
                title={a.label}
                aria-label={a.label}
                className={`${cls} rounded-md border bg-background shadow-xs`}
              >
                {inner}
              </a>
            ) : (
              <Button
                key={a.label}
                variant="outline"
                size="icon"
                className={cls}
                onClick={a.onClick}
                disabled={a.disabled || a.busy}
                title={a.label}
                aria-label={a.label}
              >
                {inner}
              </Button>
            );
          })}
          <Button
            variant="outline"
            size="icon"
            className="h-8 w-8 text-red-600 border-red-200 hover:bg-red-50 hover:text-red-700"
            onClick={onDelete}
            title="Delete"
            aria-label="Delete customer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </Button>
        </div>
      </div>
    </div>
  );
}

/** Responsive grid: 1 column on phones, 2 on tablets. */
export function CustomerCardGrid({ children }: { children: React.ReactNode }) {
  return <div className="grid grid-cols-1 gap-3 md:grid-cols-2 min-w-0">{children}</div>;
}

export function CustomerCardsEmpty() {
  return (
    <div className="flex flex-col items-center justify-center py-12 text-muted-foreground gap-2">
      <Users className="w-8 h-8 opacity-30" />
      <p className="text-sm">No customers found</p>
    </div>
  );
}

/** Sort dropdown + direction toggle (no sideways-scrolling chips). */
export function CustomerSortBar<F extends string>({
  options,
  sortField,
  sortOrder,
  onSort,
  numericFields = [],
}: {
  options: [F, string][];
  sortField: F;
  sortOrder: "asc" | "desc";
  onSort: (field: F) => void;
  /** Fields that read Low→High instead of A→Z */
  numericFields?: F[];
}) {
  const numeric = numericFields.includes(sortField);
  const dirLabel = numeric
    ? sortOrder === "asc" ? "Low→High" : "High→Low"
    : sortOrder === "asc" ? "A→Z" : "Z→A";
  return (
    <div className="flex items-center gap-2">
      <span className="text-xs text-muted-foreground shrink-0">Sort by</span>
      <Select value={sortField} onValueChange={(v) => onSort(v as F)}>
        <SelectTrigger className="h-9 flex-1 min-w-0 text-sm">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map(([field, label]) => (
            <SelectItem key={field} value={field}>
              {label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="h-9 shrink-0 px-2.5 text-xs"
        onClick={() => onSort(sortField)}
        aria-label={`Sorted ${sortOrder === "asc" ? "ascending" : "descending"}, tap to reverse`}
      >
        {sortOrder === "asc" ? <ArrowUp className="w-3.5 h-3.5 mr-1" /> : <ArrowDown className="w-3.5 h-3.5 mr-1" />}
        {dirLabel}
      </Button>
    </div>
  );
}
