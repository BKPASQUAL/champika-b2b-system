import { BarChart3, Banknote, Factory, LayoutDashboard, LucideIcon, Package, Ship } from "lucide-react";

const BASE = "/dashboard/office/imports";

interface ImportsNavSection {
  title?: string;
  items: { name: string; href: string; icon: LucideIcon; adminOnly?: boolean }[];
}

export const importsNavItems: ImportsNavSection[] = [
  { items: [{ name: "Overview", href: BASE, icon: LayoutDashboard }] },
  {
    title: "Shipments",
    items: [
      { name: "Shipments", href: `${BASE}/shipments`, icon: Ship },
      { name: "Find Item", href: `${BASE}/items`, icon: Package },
      { name: "Shipment Profit", href: `${BASE}/profit`, icon: BarChart3 },
    ],
  },
  {
    title: "China Suppliers",
    items: [
      { name: "Supplier List", href: `${BASE}/suppliers`, icon: Factory },
      { name: "Payments Sent", href: `${BASE}/payments`, icon: Banknote },
    ],
  },
];
