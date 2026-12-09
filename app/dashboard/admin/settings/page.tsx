"use client";

import React, { useState, useEffect } from "react";
import { CategorySettings } from "./_components/CategorySettings";
import { BusinessSettings } from "./_components/BusinessSettings";
import { LocationSettings } from "./_components/LocationSettings";
import { CommissionSettings } from "./_components/CommissionSettings";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import Link from "next/link";
import {
  Settings,
  Shield,
  Bell,
  Database,
  Percent,
  Briefcase,
  MapPin,
  Building2,
  Phone,
  Mail,
  FileText,
  Save,
  ChevronRight,
  Info,
  ToggleRight,
  AlertTriangle,
  Wrench,
  CheckCircle2,
  KeyRound,
  Lock,
  Users,
} from "lucide-react";

// ── Navigation items ──────────────────────────────────────────────────────────
const navItems = [
  {
    id: "general",
    label: "General",
    icon: Settings,
    description: "Company info & preferences",
    color: "text-blue-600",
    bgColor: "bg-blue-50",
    borderColor: "border-blue-200",
    gradient: "from-blue-600 to-blue-500",
  },
  {
    id: "categories",
    label: "Categories",
    icon: Database,
    description: "Products, brands, models & more",
    color: "text-violet-600",
    bgColor: "bg-violet-50",
    borderColor: "border-violet-200",
    gradient: "from-violet-600 to-purple-500",
  },
  {
    id: "business",
    label: "Business",
    icon: Briefcase,
    description: "Business entities",
    color: "text-amber-600",
    bgColor: "bg-amber-50",
    borderColor: "border-amber-200",
    gradient: "from-amber-600 to-orange-500",
  },
  {
    id: "locations",
    label: "Locations",
    icon: MapPin,
    description: "Warehouses & showrooms",
    color: "text-emerald-600",
    bgColor: "bg-emerald-50",
    borderColor: "border-emerald-200",
    gradient: "from-emerald-600 to-teal-500",
  },
  {
    id: "commissions",
    label: "Commissions",
    icon: Percent,
    description: "Supplier commission rules",
    color: "text-rose-600",
    bgColor: "bg-rose-50",
    borderColor: "border-rose-200",
    gradient: "from-rose-600 to-pink-500",
  },
  {
    id: "notifications",
    label: "Notifications",
    icon: Bell,
    description: "Alert & email preferences",
    color: "text-sky-600",
    bgColor: "bg-sky-50",
    borderColor: "border-sky-200",
    gradient: "from-sky-600 to-cyan-500",
  },
  {
    id: "security",
    label: "Security",
    icon: Shield,
    description: "Password & access control",
    color: "text-slate-600",
    bgColor: "bg-slate-50",
    borderColor: "border-slate-200",
    gradient: "from-slate-700 to-slate-600",
  },
  {
    id: "operations",
    label: "Operations",
    icon: ToggleRight,
    description: "Temporary overrides & controls",
    color: "text-orange-600",
    bgColor: "bg-orange-50",
    borderColor: "border-orange-200",
    gradient: "from-orange-600 to-red-500",
  },
] as const;

type SectionId = (typeof navItems)[number]["id"];

// ── General Section ───────────────────────────────────────────────────────────
function GeneralSettings() {
  return (
    <div className="space-y-8">
      {/* Section Header */}
      <div className="flex items-center gap-4">
        <div className="h-12 w-12 rounded-xl bg-gradient-to-br from-blue-600 to-blue-500 flex items-center justify-center shadow-md shadow-blue-200">
          <Building2 className="h-6 w-6 text-white" />
        </div>
        <div>
          <h2 className="text-xl font-bold text-gray-900">Company Information</h2>
          <p className="text-sm text-muted-foreground mt-0.5">
            Details used across invoices, reports, and receipts
          </p>
        </div>
      </div>

      <Separator />

      {/* Form */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Company Name */}
        <div className="space-y-2">
          <Label htmlFor="company-name" className="text-sm font-semibold text-gray-700">
            Company Name
          </Label>
          <div className="relative">
            <Building2 className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              id="company-name"
              defaultValue="Champika Hardware"
              className="pl-9 h-10 border-gray-200 focus:border-blue-400 focus:ring-blue-100"
              placeholder="Your company name"
            />
          </div>
        </div>

        {/* BR Number */}
        <div className="space-y-2">
          <Label htmlFor="br-no" className="text-sm font-semibold text-gray-700">
            Business Reg. No (BR)
          </Label>
          <div className="relative">
            <FileText className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              id="br-no"
              defaultValue="PV-12345"
              className="pl-9 h-10 border-gray-200 focus:border-blue-400 focus:ring-blue-100"
              placeholder="PV-XXXXX"
            />
          </div>
        </div>

        {/* Phone */}
        <div className="space-y-2">
          <Label htmlFor="phone" className="text-sm font-semibold text-gray-700">
            Contact Phone
          </Label>
          <div className="relative">
            <Phone className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              id="phone"
              defaultValue="0777681663"
              className="pl-9 h-10 border-gray-200 focus:border-blue-400 focus:ring-blue-100"
              placeholder="077-XXXXXXX"
            />
          </div>
        </div>

        {/* Email */}
        <div className="space-y-2">
          <Label htmlFor="email" className="text-sm font-semibold text-gray-700">
            Support Email
          </Label>
          <div className="relative">
            <Mail className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              id="email"
              defaultValue="support@champika.lk"
              className="pl-9 h-10 border-gray-200 focus:border-blue-400 focus:ring-blue-100"
              placeholder="email@company.com"
            />
          </div>
        </div>

        {/* Address */}
        <div className="md:col-span-2 space-y-2">
          <Label htmlFor="address" className="text-sm font-semibold text-gray-700">
            Business Address
          </Label>
          <div className="relative">
            <MapPin className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              id="address"
              defaultValue="Pranawatta Road, Wallabada, Boossa"
              className="pl-9 h-10 border-gray-200 focus:border-blue-400 focus:ring-blue-100"
              placeholder="Street, City, Postal Code"
            />
          </div>
        </div>
      </div>

      {/* Hint */}
      <div className="flex items-start gap-2 bg-blue-50 border border-blue-100 rounded-lg p-3 text-sm text-blue-700">
        <Info className="h-4 w-4 mt-0.5 shrink-0" />
        <span>These details appear on all printed invoices and system reports.</span>
      </div>

      {/* Save Button */}
      <div className="flex justify-end pt-2">
        <Button className="gap-2 bg-blue-600 hover:bg-blue-700 shadow-sm shadow-blue-200">
          <Save className="h-4 w-4" />
          Save Changes
        </Button>
      </div>
    </div>
  );
}

// ── Notifications Section ─────────────────────────────────────────────────────
function NotificationsSettings() {
  const items = [
    {
      id: "low-stock",
      title: "Low Stock Alerts",
      description: "Notify when products reach minimum stock level",
      defaultChecked: true,
    },
    {
      id: "new-order",
      title: "New Order Emails",
      description: "Receive an email for every new order placed",
      defaultChecked: true,
    },
    {
      id: "daily-report",
      title: "Daily Summary Report",
      description: "Get a daily sales & inventory digest each morning",
      defaultChecked: false,
    },
    {
      id: "payment-overdue",
      title: "Overdue Payment Alerts",
      description: "Notify when customer payments become overdue",
      defaultChecked: true,
    },
  ];

  return (
    <div className="space-y-8">
      {/* Section Header */}
      <div className="flex items-center gap-4">
        <div className="h-12 w-12 rounded-xl bg-gradient-to-br from-sky-600 to-cyan-500 flex items-center justify-center shadow-md shadow-sky-200">
          <Bell className="h-6 w-6 text-white" />
        </div>
        <div>
          <h2 className="text-xl font-bold text-gray-900">Alert Preferences</h2>
          <p className="text-sm text-muted-foreground mt-0.5">
            Configure how you receive system alerts and notifications
          </p>
        </div>
      </div>

      <Separator />

      <div className="space-y-4">
        {items.map((item, idx) => (
          <div
            key={item.id}
            className={cn(
              "flex items-center justify-between p-4 rounded-xl border border-gray-100 bg-white hover:bg-gray-50/70 transition-colors",
              idx % 2 === 0 ? "" : "bg-gray-50/50"
            )}
          >
            <div className="space-y-0.5">
              <p className="text-sm font-semibold text-gray-800">{item.title}</p>
              <p className="text-xs text-muted-foreground">{item.description}</p>
            </div>
            <Switch defaultChecked={item.defaultChecked} />
          </div>
        ))}
      </div>

      <div className="flex justify-end pt-2">
        <Button className="gap-2 bg-sky-600 hover:bg-sky-700 shadow-sm shadow-sky-200">
          <Save className="h-4 w-4" />
          Save Preferences
        </Button>
      </div>
    </div>
  );
}

// ── Admin One-Time Invoice Unlock PIN Component ────────────────────────────────
function InvoiceUnlockPinSetting() {
  const [pin, setPin] = useState("889900");
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/settings/invoice-unlock-pin")
      .then((r) => r.json())
      .then((data) => {
        if (data.pin) setPin(data.pin);
      })
      .catch(() => null)
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async () => {
    if (!pin || pin.trim().length < 4) {
      toast.error("PIN must be at least 4 digits");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/settings/invoice-unlock-pin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin: pin.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update PIN");
      toast.success("Admin Invoice Unlock PIN updated successfully!");
    } catch (err: any) {
      toast.error(err.message || "Failed to save PIN");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-xl border-2 border-amber-200 bg-amber-50/60 p-5 space-y-3">
      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <KeyRound className="h-4 w-4 text-amber-700" />
          <p className="text-sm font-semibold text-gray-800">
            One-Time Invoice Edit Passcode (Admin PIN)
          </p>
        </div>
        <p className="text-xs text-muted-foreground">
          Staff and Reps use this 6-digit Master Passcode to instantly unlock invoices in Loading, In Transit, or Delivered status for one-time edit authorization.
        </p>
      </div>

      <div className="flex items-center gap-3 max-w-sm pt-1">
        <Input
          type="text"
          value={pin}
          onChange={(e) => setPin(e.target.value)}
          placeholder="e.g. 889900"
          className="bg-white font-mono text-lg tracking-widest text-center h-10"
          maxLength={8}
          disabled={loading}
        />
        <Button
          onClick={handleSave}
          disabled={saving || loading}
          className="gap-2 bg-amber-700 hover:bg-amber-800 text-white shrink-0"
        >
          {saving ? <span className="animate-spin">⟳</span> : <Save className="h-4 w-4" />}
          Save PIN
        </Button>
      </div>
    </div>
  );
}

// ── Price-floor rules per category / sub-category (order approval warning) ───
type LimitRow = {
  match: "category" | "subCategory";
  name: string;
  mode: "mrp" | "price";
  maxDiscountPercent: string;
};

function DiscountLimitsSetting() {
  const [limits, setLimits] = useState<LimitRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const toRows = (list: any[]): LimitRow[] =>
    list.map((l) => ({
      match: l.match === "category" ? "category" : "subCategory",
      name: l.name ?? "",
      mode: l.mode === "price" ? "price" : "mrp",
      maxDiscountPercent: l.maxDiscountPercent != null ? String(l.maxDiscountPercent) : "",
    }));

  useEffect(() => {
    fetch("/api/settings/discount-limits")
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d?.limits)) setLimits(toRows(d.limits));
      })
      .catch(() => null)
      .finally(() => setLoading(false));
  }, []);

  const update = (i: number, patch: Partial<LimitRow>) =>
    setLimits((prev) => prev.map((l, idx) => (idx === i ? { ...l, ...patch } : l)));

  const handleSave = async () => {
    const bad = limits.find(
      (l) => !l.name.trim() || (l.mode === "mrp" && !Number.isFinite(parseFloat(l.maxDiscountPercent)))
    );
    if (bad) {
      toast.error("Each row needs a name, and a % for 'Max % off MRP' rules");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/settings/discount-limits", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          limits: limits.map((l) => ({
            match: l.match,
            name: l.name.trim(),
            mode: l.mode,
            ...(l.mode === "mrp" ? { maxDiscountPercent: parseFloat(l.maxDiscountPercent) } : {}),
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save");
      setLimits(toRows(data.limits));
      toast.success("Price limits saved");
    } catch (err: any) {
      toast.error(err.message || "Failed to save price limits");
    } finally {
      setSaving(false);
    }
  };

  const selectCls =
    "h-9 rounded-md border border-input bg-white px-2 text-sm shrink-0 disabled:opacity-50";

  return (
    <div className="rounded-xl border-2 border-red-200 bg-red-50/50 p-5 space-y-3">
      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <Percent className="h-4 w-4 text-red-700" />
          <p className="text-sm font-semibold text-gray-800">Minimum Price Rules (Order Approval)</p>
        </div>
        <p className="text-xs text-muted-foreground">
          On Pending orders, lines below these rules show in red before approval. Free items count
          (real price = line total ÷ (qty + free)). <strong>Max % off MRP</strong>: e.g. 30% + 12 free 1
          ≈ 35.4% is OK under 35.5%, but 35.4% + 12 free 1 ≈ 40.4% is flagged.{" "}
          <strong>Not below item price</strong>: real unit price must not go below the product&apos;s
          selling price. A sub-category rule wins over a category rule.
        </p>
      </div>

      <div className="space-y-2">
        {limits.map((l, i) => (
          <div key={i} className="flex flex-wrap items-center gap-2">
            <select
              className={selectCls}
              value={l.match}
              onChange={(e) => update(i, { match: e.target.value as LimitRow["match"] })}
              disabled={loading}
            >
              <option value="category">Category</option>
              <option value="subCategory">Sub-category</option>
            </select>
            <Input
              value={l.name}
              onChange={(e) => update(i, { name: e.target.value })}
              placeholder="Name (exact)"
              className="bg-white h-9 w-64"
              disabled={loading}
            />
            <select
              className={selectCls}
              value={l.mode}
              onChange={(e) => update(i, { mode: e.target.value as LimitRow["mode"] })}
              disabled={loading}
            >
              <option value="mrp">Max % off MRP</option>
              <option value="price">Not below item price</option>
            </select>
            {l.mode === "mrp" && (
              <div className="relative w-24 shrink-0">
                <Input
                  type="number"
                  step="0.1"
                  value={l.maxDiscountPercent}
                  onChange={(e) => update(i, { maxDiscountPercent: e.target.value })}
                  className="bg-white h-9 pr-6 text-right"
                  disabled={loading}
                />
                <span className="absolute right-2 top-1/2 -translate-y-1/2 text-xs text-gray-500">%</span>
              </div>
            )}
            <Button
              variant="ghost"
              size="sm"
              className="text-red-600 hover:bg-red-100 shrink-0"
              onClick={() => setLimits((prev) => prev.filter((_, idx) => idx !== i))}
            >
              Remove
            </Button>
          </div>
        ))}
        <div className="flex gap-2 pt-1">
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              setLimits((prev) => [
                ...prev,
                { match: "category", name: "", mode: "price", maxDiscountPercent: "" },
              ])
            }
            disabled={loading}
          >
            + Add rule
          </Button>
          <Button
            size="sm"
            onClick={handleSave}
            disabled={saving || loading}
            className="gap-2 bg-red-700 hover:bg-red-800 text-white"
          >
            <Save className="h-4 w-4" />
            Save Rules
          </Button>
        </div>
      </div>
    </div>
  );
}

// ── Security Section ──────────────────────────────────────────────────────────
function SecuritySettings() {
  return (
    <div className="space-y-8">
      {/* Section Header */}
      <div className="flex items-center gap-4">
        <div className="h-12 w-12 rounded-xl bg-gradient-to-br from-slate-700 to-slate-600 flex items-center justify-center shadow-md shadow-slate-200">
          <Shield className="h-6 w-6 text-white" />
        </div>
        <div>
          <h2 className="text-xl font-bold text-gray-900">Access Control & Authorization Passcode</h2>
          <p className="text-sm text-muted-foreground mt-0.5">
            Manage your password and Admin one-time invoice edit PIN
          </p>
        </div>
      </div>

      <Separator />

      <InvoiceUnlockPinSetting />

      <Separator />

      <div className="max-w-md space-y-5">
        <div className="space-y-2">
          <Label htmlFor="curr-pw" className="text-sm font-semibold text-gray-700">
            Current Password
          </Label>
          <Input
            id="curr-pw"
            type="password"
            className="h-10 border-gray-200"
            placeholder="Enter current password"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="new-pw" className="text-sm font-semibold text-gray-700">
            New Password
          </Label>
          <Input
            id="new-pw"
            type="password"
            className="h-10 border-gray-200"
            placeholder="Enter new password"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="confirm-pw" className="text-sm font-semibold text-gray-700">
            Confirm New Password
          </Label>
          <Input
            id="confirm-pw"
            type="password"
            className="h-10 border-gray-200"
            placeholder="Repeat new password"
          />
        </div>

        <div className="flex items-start gap-2 bg-amber-50 border border-amber-100 rounded-lg p-3 text-sm text-amber-700">
          <Info className="h-4 w-4 mt-0.5 shrink-0" />
          <span>Use at least 8 characters, mixing letters, numbers, and symbols.</span>
        </div>

        <Button variant="destructive" className="gap-2 w-full sm:w-auto">
          <Shield className="h-4 w-4" />
          Update Password
        </Button>
      </div>
    </div>
  );
}

// ── Fix Item Costs Action ─────────────────────────────────────────────────────
function FixItemCostsAction() {
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<{ fixed: number; skipped: number; total: number } | null>(null);

  const handleFix = async () => {
    setRunning(true);
    setResult(null);
    try {
      const res = await fetch("/api/admin/fix-item-costs", { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed");
      setResult({ fixed: data.fixed ?? 0, skipped: data.skipped ?? 0, total: data.total ?? 0 });
      toast.success(data.message || "Done");
    } catch (err: any) {
      toast.error(err.message || "Failed to run fix");
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="rounded-xl border-2 border-yellow-200 bg-yellow-50 p-5 space-y-3">
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-1 flex-1">
          <div className="flex items-center gap-2">
            <Wrench className="h-4 w-4 text-yellow-700" />
            <p className="text-sm font-semibold text-gray-800">
              Fix Invoice Item Costs (One-Time Repair)
            </p>
          </div>
          <p className="text-xs text-muted-foreground">
            Some invoices that were edited before a bug-fix may have cost = 0 in
            reports. This will backfill the correct product cost for all affected
            order items so profit calculations show the right values.
          </p>
        </div>
        <Button
          size="sm"
          variant="outline"
          className="shrink-0 border-yellow-400 text-yellow-800 hover:bg-yellow-100"
          onClick={handleFix}
          disabled={running}
        >
          {running ? (
            <><span className="animate-spin mr-1.5">⟳</span> Running…</>
          ) : (
            <><Wrench className="h-3.5 w-3.5 mr-1.5" /> Run Fix</>
          )}
        </Button>
      </div>
      {result && (
        <div className="flex items-center gap-2 bg-green-50 border border-green-200 rounded-lg px-3 py-2 text-sm text-green-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>
            Fixed <strong>{result.fixed}</strong> items out of{" "}
            <strong>{result.total}</strong> affected
            {result.skipped > 0 && ` (${result.skipped} skipped — product cost unavailable)`}.
          </span>
        </div>
      )}
    </div>
  );
}

// ── Sync Sierra Actual Costs Action ──────────────────────────────────────────
function SyncSierraCostsAction() {
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<{ synced: number; total: number; alreadyInSync: number } | null>(null);

  const handleSync = async () => {
    setRunning(true);
    setResult(null);
    try {
      const res = await fetch("/api/admin/sync-sierra-costs", { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed");
      setResult({ synced: data.synced ?? 0, total: data.total ?? 0, alreadyInSync: data.alreadyInSync ?? 0 });
      toast.success(data.message || "Sync complete");
    } catch (err: any) {
      toast.error(err.message || "Failed to run sync");
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="rounded-xl border-2 border-blue-200 bg-blue-50 p-5 space-y-3">
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-1 flex-1">
          <div className="flex items-center gap-2">
            <Database className="h-4 w-4 text-blue-700" />
            <p className="text-sm font-semibold text-gray-800">
              Sync Sierra Actual Cost Price (One-Time)
            </p>
          </div>
          <p className="text-xs text-muted-foreground">
            Sets <strong>actual cost = cost price</strong> for all Sierra Cables Plc products where they are out of sync or missing.
            After this sync, actual cost will auto-update whenever a product cost is edited or a new purchase is recorded.
          </p>
        </div>
        <Button
          size="sm"
          variant="outline"
          className="shrink-0 border-blue-400 text-blue-800 hover:bg-blue-100"
          onClick={handleSync}
          disabled={running}
        >
          {running ? (
            <><span className="animate-spin mr-1.5">⟳</span> Syncing…</>
          ) : (
            <><Database className="h-3.5 w-3.5 mr-1.5" /> Run Sync</>
          )}
        </Button>
      </div>
      {result && (
        <div className="flex items-center gap-2 bg-green-50 border border-green-200 rounded-lg px-3 py-2 text-sm text-green-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>
            Synced <strong>{result.synced}</strong> product{result.synced !== 1 ? "s" : ""} out of <strong>{result.total}</strong> Sierra products
            {result.alreadyInSync > 0 && ` (${result.alreadyInSync} were already in sync)`}.
          </span>
        </div>
      )}
    </div>
  );
}

// ── Operations Section ────────────────────────────────────────────────────────
function OperationsSettings() {
  const [stockOverride, setStockOverride] = useState(false);
  const [repCustomerCreate, setRepCustomerCreate] = useState(false);
  const [distributionRetailItems, setDistributionRetailItems] = useState(false);
  const [overdueBlockingMaster, setOverdueBlockingMaster] = useState(true);
  const [overdueExemptCount, setOverdueExemptCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [savingStock, setSavingStock] = useState(false);
  const [savingCustomer, setSavingCustomer] = useState(false);
  const [savingDistributionRetail, setSavingDistributionRetail] = useState(false);
  const [savingOverdueBlocking, setSavingOverdueBlocking] = useState(false);

  const [portalStockOverrides, setPortalStockOverrides] = useState({
    wireman: false, sierra: false, orange: false, distribution: false, retail: false,
  });
  const [savingPortalStock, setSavingPortalStock] = useState<string | null>(null);

  const [discountPortals, setDiscountPortals] = useState({
    wireman: false, sierra: false, orange: false, distribution: false,
  });
  const [savingDiscount, setSavingDiscount] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      fetch("/api/settings/invoice-override").then((r) => r.json()).catch(() => ({ enabled: false })),
      fetch("/api/settings/rep-customer-creation").then((r) => r.json()).catch(() => ({ enabled: false })),
      fetch("/api/settings/distribution-retail-items").then((r) => r.json()).catch(() => ({ enabled: false })),
      fetch("/api/settings/discount-feature").then((r) => r.json()).catch(() => ({})),
      fetch("/api/settings/portal-stock-override").then((r) => r.json()).catch(() => ({})),
      fetch("/api/settings/customer-overdue-blocking").then((r) => r.json()).catch(() => ({ config: { globalEnabled: true }, users: [] })),
    ]).then(([stock, cust, distRetail, disc, portalStock, overdueData]) => {
      setStockOverride(stock.enabled ?? false);
      setRepCustomerCreate(cust.enabled ?? false);
      setDistributionRetailItems(distRetail.enabled ?? false);
      setDiscountPortals((prev) => ({ ...prev, ...disc }));
      setPortalStockOverrides((prev) => ({ ...prev, ...portalStock }));
      if (overdueData?.config) {
        setOverdueBlockingMaster(overdueData.config.globalEnabled ?? true);
      }
      if (Array.isArray(overdueData?.users)) {
        setOverdueExemptCount(overdueData.users.filter((u: any) => !u.isEnforced).length);
      }
    }).finally(() => setLoading(false));
  }, []);

  const handleDiscountToggle = async (portal: string, value: boolean) => {
    setSavingDiscount(portal);
    try {
      const res = await fetch("/api/settings/discount-feature", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ [portal]: value }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save");
      setDiscountPortals((prev) => ({ ...prev, [portal]: value }));
      toast.success(
        value
          ? `Discount feature enabled for ${portal.charAt(0).toUpperCase() + portal.slice(1)}`
          : `Discount feature disabled for ${portal.charAt(0).toUpperCase() + portal.slice(1)}`
      );
    } catch (err: any) {
      toast.error(err.message || "Failed to save setting");
    } finally {
      setSavingDiscount(null);
    }
  };

  const handleStockToggle = async (value: boolean) => {
    setSavingStock(true);
    try {
      const res = await fetch("/api/settings/invoice-override", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: value }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save");
      setStockOverride(data.enabled);
      toast.success(
        data.enabled
          ? "Out-of-stock invoicing enabled for reps"
          : "Out-of-stock invoicing disabled — normal mode restored"
      );
    } catch (err: any) {
      toast.error(err.message || "Failed to save setting");
    } finally {
      setSavingStock(false);
    }
  };

  const handlePortalStockToggle = async (portal: string, value: boolean) => {
    setSavingPortalStock(portal);
    try {
      const res = await fetch("/api/settings/portal-stock-override", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ [portal]: value }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save");
      setPortalStockOverrides((prev) => ({ ...prev, [portal]: value }));
      toast.success(
        value
          ? `Out-of-stock invoicing enabled for ${portal === "retail" ? "Retail" : portal.charAt(0).toUpperCase() + portal.slice(1) + " Agency"}`
          : `Out-of-stock invoicing disabled for ${portal === "retail" ? "Retail" : portal.charAt(0).toUpperCase() + portal.slice(1) + " Agency"}`
      );
    } catch (err: any) {
      toast.error(err.message || "Failed to save setting");
    } finally {
      setSavingPortalStock(null);
    }
  };

  const handleCustomerToggle = async (value: boolean) => {
    setSavingCustomer(true);
    try {
      const res = await fetch("/api/settings/rep-customer-creation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: value }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save");
      setRepCustomerCreate(data.enabled);
      toast.success(
        data.enabled
          ? "Reps can now create customers for their business"
          : "Rep customer creation disabled"
      );
    } catch (err: any) {
      toast.error(err.message || "Failed to save setting");
    } finally {
      setSavingCustomer(false);
    }
  };

  const handleDistributionRetailToggle = async (value: boolean) => {
    setSavingDistributionRetail(true);
    try {
      const res = await fetch("/api/settings/distribution-retail-items", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: value }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save");
      setDistributionRetailItems(data.enabled);
      toast.success(
        data.enabled
          ? "Retail items enabled for Distribution invoices"
          : "Retail items hidden from Distribution invoices"
      );
    } catch (err: any) {
      toast.error(err.message || "Failed to save setting");
    } finally {
      setSavingDistributionRetail(false);
    }
  };

  const handleOverdueBlockingToggle = async (value: boolean) => {
    setSavingOverdueBlocking(true);
    try {
      let adminName = "Admin";
      if (typeof window !== "undefined") {
        const u = localStorage.getItem("currentUser");
        if (u) adminName = JSON.parse(u).fullName || JSON.parse(u).name || "Admin";
      }

      const res = await fetch("/api/settings/customer-overdue-blocking", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ globalEnabled: value, adminName }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save setting");
      setOverdueBlockingMaster(data.config.globalEnabled);
      toast.success(
        value
          ? "Customer overdue invoice blocking is now ACTIVE"
          : "Customer overdue invoice blocking is PAUSED system-wide"
      );
    } catch (err: any) {
      toast.error(err.message || "Failed to save setting");
    } finally {
      setSavingOverdueBlocking(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Section Header */}
      <div className="flex items-center gap-4">
        <div className="h-12 w-12 rounded-xl bg-gradient-to-br from-orange-600 to-red-500 flex items-center justify-center shadow-md shadow-orange-200">
          <ToggleRight className="h-6 w-6 text-white" />
        </div>
        <div>
          <h2 className="text-xl font-bold text-gray-900">Operational Overrides</h2>
          <p className="text-sm text-muted-foreground mt-0.5">
            Temporary controls and rep permissions
          </p>
        </div>
      </div>

      <Separator />

      <div className="space-y-4">
        {/* Customer Overdue Invoicing Block Master Toggle */}
        <div
          className={cn(
            "rounded-xl border-2 p-5 transition-colors",
            overdueBlockingMaster ? "border-emerald-300 bg-emerald-50/50" : "border-amber-300 bg-amber-50/70"
          )}
        >
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <p className="text-sm font-semibold text-gray-800">
                  Customer Overdue Invoicing Block (Credit Rules)
                </p>
                {overdueBlockingMaster ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-xs font-semibold">
                    <CheckCircle2 className="h-3 w-3" />
                    ENFORCING RULES
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-xs font-semibold">
                    <AlertTriangle className="h-3 w-3" />
                    PAUSED (SYSTEM-WIDE)
                  </span>
                )}
                {overdueExemptCount > 0 && overdueBlockingMaster && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-100 text-blue-700 text-xs font-medium">
                    {overdueExemptCount} user(s) exempt
                  </span>
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                When enabled, customers with unsettled overdue invoices (Orange/Sierra ≥60 days | others ≥90 days) cannot be invoiced without Admin approval. Turning this off allows all users to invoice overdue customers.
              </p>
              <div className="pt-2">
                <Link
                  href="/dashboard/admin/invoices/unlock-requests?tab=management"
                  className="inline-flex items-center gap-1.5 text-xs text-blue-700 hover:text-blue-900 font-semibold underline underline-offset-2"
                >
                  <Users className="w-3.5 h-3.5" />
                  Manage Separate User Invoicing Permissions & Overrides →
                </Link>
              </div>
            </div>
            <Switch
              checked={overdueBlockingMaster}
              onCheckedChange={handleOverdueBlockingToggle}
              disabled={loading || savingOverdueBlocking}
              className="shrink-0 mt-0.5 data-[state=checked]:bg-emerald-600"
            />
          </div>
        </div>

        {/* Allow Retail Items in Distribution Toggle */}
        <div
          className={cn(
            "rounded-xl border-2 p-5 transition-colors",
            distributionRetailItems ? "border-amber-300 bg-amber-50" : "border-gray-100 bg-white"
          )}
        >
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1 flex-1">
              <div className="flex items-center gap-2">
                <p className="text-sm font-semibold text-gray-800">
                  Allow Retail Items in Distribution Invoices & Orders
                </p>
                {distributionRetailItems && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-xs font-semibold">
                    ACTIVE
                  </span>
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                When enabled, office staff and reps can view, select, and add Retail products when creating or editing Distribution invoices and orders.
              </p>
            </div>
            <Switch
              checked={distributionRetailItems}
              onCheckedChange={handleDistributionRetailToggle}
              disabled={loading || savingDistributionRetail}
              className="shrink-0 mt-0.5 data-[state=checked]:bg-amber-600"
            />
          </div>
        </div>

        {/* Stock Override Toggle */}
        <div
          className={cn(
            "rounded-xl border-2 p-5 transition-colors",
            stockOverride ? "border-orange-300 bg-orange-50" : "border-gray-100 bg-white"
          )}
        >
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1 flex-1">
              <div className="flex items-center gap-2">
                <p className="text-sm font-semibold text-gray-800">
                  Allow Reps to Invoice Out-of-Stock Items
                </p>
                {stockOverride && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-orange-100 text-orange-700 text-xs font-semibold">
                    <AlertTriangle className="h-3 w-3" />
                    ACTIVE
                  </span>
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                When enabled, reps can create invoices for any product even if
                stock is 0. All products (including out-of-stock) will appear in
                the product list. Turn this off to restore normal stock validation.
              </p>
            </div>
            <Switch
              checked={stockOverride}
              onCheckedChange={handleStockToggle}
              disabled={loading || savingStock}
              className="shrink-0 mt-0.5 data-[state=checked]:bg-orange-500"
            />
          </div>
          {stockOverride && (
            <div className="mt-4 flex items-start gap-2 bg-orange-100 border border-orange-200 rounded-lg p-3 text-sm text-orange-800">
              <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
              <span>
                <strong>Override is ON.</strong> Reps can currently invoice any
                item regardless of stock levels. Remember to turn this off after
                the sales period ends.
              </span>
            </div>
          )}
        </div>

        {/* Unified Business Portal Stock Override Settings */}
        <div className="space-y-3">
          <div>
            <p className="text-sm font-semibold text-gray-800">Allow Business Portals to Invoice Out-of-Stock Items</p>
            <p className="text-xs text-muted-foreground mt-0.5">
              When enabled, staff/office users can create customer bills for products even if stock is 0.
              Turn this off to enforce normal stock validation.
            </p>
          </div>
          {(["wireman", "sierra", "orange", "distribution", "retail"] as const).map((portal) => {
            const active = portalStockOverrides[portal];
            const saving = savingPortalStock === portal;
            const label = portal === "retail" ? "Retail" : portal.charAt(0).toUpperCase() + portal.slice(1) + " Agency";
            const activeColors = {
              wireman: "border-red-300 bg-red-50 text-red-700",
              sierra: "border-purple-300 bg-purple-50 text-purple-700",
              orange: "border-orange-300 bg-orange-50 text-orange-700",
              distribution: "border-blue-300 bg-blue-50 text-blue-700",
              retail: "border-amber-300 bg-amber-50 text-amber-700",
            };
            const activeColor = activeColors[portal];
            const inactiveColor = "border-gray-100 bg-white";
            const switchColors = {
              wireman: "data-[state=checked]:bg-red-500",
              sierra: "data-[state=checked]:bg-purple-500",
              orange: "data-[state=checked]:bg-orange-500",
              distribution: "data-[state=checked]:bg-blue-500",
              retail: "data-[state=checked]:bg-amber-500",
            };

            return (
              <div
                key={portal}
                className={cn(
                  "rounded-xl border-2 p-4 transition-colors",
                  active ? activeColor : inactiveColor
                )}
              >
                <div className="flex items-center justify-between gap-4">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-medium text-gray-800">{label}</p>
                      {active && (
                        <span className={cn(
                          "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold",
                          portal === "wireman" && "bg-red-100 text-red-700",
                          portal === "sierra" && "bg-purple-100 text-purple-700",
                          portal === "orange" && "bg-orange-100 text-orange-700",
                          portal === "distribution" && "bg-blue-100 text-blue-700",
                          portal === "retail" && "bg-amber-100 text-amber-700",
                        )}>
                          <AlertTriangle className="h-3 w-3 mr-0.5" />
                          ACTIVE
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {active ? `Out-of-stock invoicing is active for ${label}` : `Normal stock validation enforced for ${label}`}
                    </p>
                  </div>
                  <Switch
                    checked={active}
                    onCheckedChange={(v) => handlePortalStockToggle(portal, v)}
                    disabled={loading || saving}
                    className={cn("shrink-0", switchColors[portal])}
                  />
                </div>
              </div>
            );
          })}
        </div>

        {/* Rep Customer Creation Toggle */}
        <div
          className={cn(
            "rounded-xl border-2 p-5 transition-colors",
            repCustomerCreate ? "border-blue-300 bg-blue-50" : "border-gray-100 bg-white"
          )}
        >
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1 flex-1">
              <div className="flex items-center gap-2">
                <p className="text-sm font-semibold text-gray-800">
                  Allow Reps to Create New Customers
                </p>
                {repCustomerCreate && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-100 text-blue-700 text-xs font-semibold">
                    ACTIVE
                  </span>
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                When enabled, reps will see a &quot;New Customer&quot; option in the
                order form. Customers are created under their own business only.
              </p>
            </div>
            <Switch
              checked={repCustomerCreate}
              onCheckedChange={handleCustomerToggle}
              disabled={loading || savingCustomer}
              className="shrink-0 mt-0.5 data-[state=checked]:bg-blue-500"
            />
          </div>
        </div>
      </div>

      {/* ── Discount Feature per Portal ── */}
      <Separator />
      <div className="space-y-3">
        <div>
          <p className="text-sm font-semibold text-gray-800">Product Discount Feature</p>
          <p className="text-xs text-muted-foreground mt-0.5">
            Allow staff to select products and apply chained discounts from MRP per portal.
            Hidden from the portal when disabled.
          </p>
        </div>
        {(["wireman", "sierra", "orange", "distribution"] as const).map((portal) => {
          const active = discountPortals[portal];
          const saving = savingDiscount === portal;
          const label = portal.charAt(0).toUpperCase() + portal.slice(1);
          return (
            <div
              key={portal}
              className={cn(
                "rounded-xl border-2 p-4 transition-colors",
                active ? "border-purple-300 bg-purple-50" : "border-gray-100 bg-white"
              )}
            >
              <div className="flex items-center justify-between gap-4">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-medium text-gray-800">{label} Agency</p>
                    {active && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-purple-100 text-purple-700 text-xs font-semibold">
                        ACTIVE
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {active ? "Discount feature visible in product catalog" : "Feature hidden from product catalog"}
                  </p>
                </div>
                <Switch
                  checked={active}
                  onCheckedChange={(v) => handleDiscountToggle(portal, v)}
                  disabled={loading || saving}
                  className="shrink-0 data-[state=checked]:bg-purple-600"
                />
              </div>
            </div>
          );
        })}
      </div>

      <Separator />
      <DiscountLimitsSetting />

      {/* Data Maintenance */}
      <Separator />
      <FixItemCostsAction />
      <SyncSierraCostsAction />

      <div className="flex items-start gap-2 bg-blue-50 border border-blue-100 rounded-lg p-3 text-sm text-blue-700">
        <Info className="h-4 w-4 mt-0.5 shrink-0" />
        <span>
          All settings take effect immediately. Turning off a setting restores
          the default behaviour with no changes to existing records.
        </span>
      </div>
    </div>
  );
}

// ── Main Page ─────────────────────────────────────────────────────────────────
export default function SettingsPage() {
  const [activeSection, setActiveSection] = useState<SectionId>("general");

  React.useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const tab = params.get("tab") as SectionId | null;
      if (tab && navItems.some((n) => n.id === tab)) {
        setActiveSection(tab);
      }
    }
  }, []);

  const handleSectionChange = (section: SectionId) => {
    setActiveSection(section);
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      params.set("tab", section);
      const newUrl = `${window.location.pathname}?${params.toString()}`;
      window.history.replaceState({ path: newUrl }, "", newUrl);
    }
  };

  const activeItem = navItems.find((n) => n.id === activeSection)!;

  const renderContent = () => {
    switch (activeSection) {
      case "general":       return <GeneralSettings />;
      case "categories":    return <CategorySettings />;
      case "business":      return <BusinessSettings />;
      case "locations":     return <LocationSettings />;
      case "commissions":   return <CommissionSettings />;
      case "notifications": return <NotificationsSettings />;
      case "security":      return <SecuritySettings />;
      case "operations":    return <OperationsSettings />;
    }
  };

  return (
    <div className="space-y-6">
      {/* ── Page Header ── */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 px-8 py-6 shadow-lg">
        {/* Decorative blobs */}
        <div className="pointer-events-none absolute -top-10 -right-10 h-40 w-40 rounded-full bg-white/5 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-8 left-20 h-32 w-32 rounded-full bg-white/5 blur-2xl" />

        <div className="relative flex items-center gap-5">
          <div className="h-14 w-14 rounded-2xl bg-white/10 backdrop-blur-sm flex items-center justify-center ring-1 ring-white/20 shadow-inner">
            <Settings className="h-7 w-7 text-white" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-white tracking-tight">Settings</h1>
            <p className="text-sm text-slate-300 mt-0.5">
              Manage system preferences, categories, and configurations
            </p>
          </div>
        </div>
      </div>

      {/* ── Body: Sidebar + Content ── */}
      <div className="flex gap-6 items-start">
        {/* ── Left Sidebar Nav ── */}
        <nav className="w-64 shrink-0 rounded-2xl border border-gray-100 bg-white shadow-sm overflow-hidden">
          <div className="px-3 py-3 border-b border-gray-100 bg-gray-50/70">
            <p className="text-[11px] font-semibold uppercase tracking-widest text-gray-400 px-2">
              Configuration
            </p>
          </div>
          <ul className="p-2 space-y-0.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeSection === item.id;

              return (
                <li key={item.id}>
                  <button
                    onClick={() => handleSectionChange(item.id)}
                    className={cn(
                      "w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition-all duration-150 group",
                      isActive
                        ? `${item.bgColor} ${item.color} font-semibold shadow-sm`
                        : "text-gray-600 hover:bg-gray-50 hover:text-gray-900"
                    )}
                  >
                    {/* Icon box */}
                    <div
                      className={cn(
                        "h-8 w-8 rounded-lg flex items-center justify-center shrink-0 transition-all",
                        isActive
                          ? `bg-gradient-to-br ${item.gradient} text-white shadow-sm`
                          : "bg-gray-100 text-gray-400 group-hover:bg-gray-200 group-hover:text-gray-600"
                      )}
                    >
                      <Icon className="h-4 w-4" />
                    </div>

                    {/* Label + description */}
                    <div className="flex-1 min-w-0">
                      <p className="text-sm leading-tight truncate">{item.label}</p>
                      {!isActive && (
                        <p className="text-[11px] text-gray-400 truncate leading-tight mt-0.5">
                          {item.description}
                        </p>
                      )}
                    </div>

                    {/* Active chevron */}
                    {isActive && (
                      <ChevronRight className={cn("h-4 w-4 shrink-0", item.color)} />
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>

        {/* ── Right Content Panel ── */}
        <div className="flex-1 min-w-0">
          {/* Content card with colored top-border accent */}
          <div
            className={cn(
              "rounded-2xl border bg-white shadow-sm overflow-hidden"
            )}
          >
            {/* Thin colored top accent bar */}
            <div className={`h-1 bg-gradient-to-r ${activeItem.gradient} w-full`} />

            {/* Breadcrumb trail */}
            <div className="flex items-center gap-2 px-6 py-3 border-b border-gray-100 bg-gray-50/50">
              <Settings className="h-3.5 w-3.5 text-gray-400" />
              <span className="text-xs text-gray-400">Settings</span>
              <ChevronRight className="h-3 w-3 text-gray-300" />
              <span className={cn("text-xs font-semibold", activeItem.color)}>
                {activeItem.label}
              </span>
            </div>

            {/* Section Content */}
            <div className="p-6 md:p-8">{renderContent()}</div>
          </div>
        </div>
      </div>
    </div>
  );
}
