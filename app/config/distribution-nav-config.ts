// app/config/distribution-nav-config.ts
import {
  LayoutDashboard,
  ShoppingCart,
  ClipboardCheck,
  Package,
  Loader2,
  Box,
  Send,
  LucideIcon,
  Clock,
  Briefcase,
  Receipt,
  Banknote,
  AlertCircle,
  Factory,
  FileText,
  Layers,
  Undo2,
  Wallet,
  CalendarDays,
  ScrollText,
  Printer,
  Tags,
  TrendingUp,
  BookOpen,
  CheckCircle2,
  Boxes,
  FolderTree,
  Target,
  MapPin,
} from "lucide-react";

interface DistNavItem {
  name: string;
  href: string;
  icon: LucideIcon;
  description?: string;
  adminOnly?: boolean;
}

interface DistNavSection {
  title?: string;
  items: DistNavItem[];
}

export const distributionNavItems: DistNavSection[] = [
  {
    items: [
      {
        name: "Dashboard",
        href: "/dashboard/office/distribution",
        icon: LayoutDashboard,
      },
    ],
  },
  {
    title: "Order Workflow",
    items: [
      {
        name: "All Orders",
        href: "/dashboard/office/distribution/orders",
        icon: ShoppingCart,
        adminOnly: true,
      },
      {
        name: "1. Pending",
        href: "/dashboard/office/distribution/orders/pending",
        icon: Clock,
      },
      {
        name: "2. Approved",
        href: "/dashboard/office/distribution/orders/approved",
        icon: CheckCircle2,
      },
      {
        name: "3. Processing",
        href: "/dashboard/office/distribution/orders/processing",
        icon: Loader2,
      },
      {
        name: "4. Checking",
        href: "/dashboard/office/distribution/orders/checking",
        icon: ClipboardCheck,
      },
      {
        name: "5. Loading",
        href: "/dashboard/office/distribution/orders/loading",
        icon: Box,
      },
      {
        name: "6. Dispatched",
        href: "/dashboard/office/distribution/orders/loading/active",
        icon: Send,
      },
      {
        name: "7. Cancel Requests",
        href: "/dashboard/office/distribution/orders/cancel-requests",
        icon: AlertCircle,
        adminOnly: true,
      },
    ],
  },
  {
    title: "Customer Finance",
    items: [
      {
        name: "Customers",
        href: "/dashboard/office/distribution/customers",
        icon: Briefcase,
      },
      {
        name: "Bills / Invoice",
        href: "/dashboard/office/distribution/invoices",
        icon: Receipt,
      },
      {
        name: "Invoice Books",
        href: "/dashboard/office/distribution/invoice-books",
        icon: ScrollText,
        description: "Assigned rep invoice ranges",
      },
      {
        name: "Payments Recv",
        href: "/dashboard/office/distribution/payments",
        icon: Banknote,
      },
      {
        name: "Payment Entry",
        href: "/dashboard/office/distribution/payments/entry",
        icon: ClipboardCheck,
        description: "Record & settle customer invoices",
      },
      {
        name: "Receipt Books",
        href: "/dashboard/office/distribution/receipt-books",
        icon: BookOpen,
        description: "Assigned receipt books",
      },
      {
        name: "Due Alerts",
        href: "/dashboard/office/distribution/invoices/due",
        icon: AlertCircle,
      },
    ],
  },
  {
    title: "Suppliers",
    items: [
      {
        name: "Supplier List",
        href: "/dashboard/office/distribution/suppliers",
        icon: Factory,
      },
      {
        name: "Purchases",
        href: "/dashboard/office/distribution/purchases",
        icon: FileText,
      },
      {
        name: "Payments Out",
        href: "/dashboard/office/distribution/suppliers/payments",
        icon: Banknote,
      },
      {
        name: "Order Prediction",
        href: "/dashboard/office/distribution/suppliers/prediction",
        icon: TrendingUp,
        description: "Forecast demand and predict supplier orders",
      },
    ],
  },
  {
    title: "Inventory",
    items: [
      {
        name: "Product Catalog",
        href: "/dashboard/office/distribution/products",
        icon: Package,
      },
      {
        name: "Matrix & Variant Builder",
        href: "/dashboard/office/distribution/products/matrix",
        icon: Boxes,
        description: "Generate combinations & multi-supplier pricing grid",
      },
      {
        name: "Bulk Price Update",
        href: "/dashboard/office/distribution/products/bulk-price",
        icon: Tags,
        description: "Edit MRP, cost & selling prices in bulk",
      },
      {
        name: "Product Setup",
        href: "/dashboard/office/distribution/settings/product-setup",
        icon: FolderTree,
        description: "Categories, sub categories, product families & specs",
      },
      {
        name: "Stock Control",
        href: "/dashboard/office/distribution/inventory",
        icon: Layers,
      },
      {
        name: "Returns",
        href: "/dashboard/office/distribution/inventory/returns",
        icon: Undo2,
      },
    ],
  },
  {
    title: "Finance",
    items: [
      {
        name: "Cheque Management",
        href: "/dashboard/office/distribution/cheques",
        icon: ScrollText,
        description: "Track pending, deposited and cleared cheques",
      },
      {
        name: "Cheque Calendar",
        href: "/dashboard/office/distribution/calendar",
        icon: CalendarDays,
        description: "View customer & supplier cheques by date",
      },
      {
        name: "Cheque Report",
        href: "/dashboard/office/distribution/cheques/report",
        icon: Printer,
        description: "Generate cheque date reports",
      },
    ],
  },
  // ✅ NEW SECTION FOR EXPENSES
  {
    title: "Operations",
    items: [
      {
        name: "Expenses",
        href: "/dashboard/office/distribution/expenses",
        icon: Wallet,
      },
    ],
  },
  // ✅ NEW SECTION FOR HR & PAYROLL
  {
    title: "HR & Payroll",
    items: [
      {
        name: "Salaries Entry",
        href: "/dashboard/office/distribution/salaries",
        icon: Banknote,
      },
      {
        name: "Bill Targets",
        href: "/dashboard/office/distribution/ch-targets",
        icon: Target,
        description: "Manage separate rep bill targets & collection analytics per category",
      },
      {
        name: "Rep Itineraries",
        href: "/dashboard/office/distribution/itinerary",
        icon: MapPin,
        description: "View daily rep route coverage & approve monthly rep itineraries",
      },
      {
        name: "Bill Discount Categories",
        href: "/dashboard/office/distribution/bill-categories",
        icon: Tags,
        description: "Manage CH & custom supplier/item discount plans",
      },
      {
        name: "Targets & Settings",
        href: "/dashboard/office/distribution/settings/targets",
        icon: FileText,
      },
    ],
  },
  {
    title: "Analytics",
    items: [
      {
        name: "Profit Analytics",
        href: "/dashboard/office/distribution/profit",
        icon: TrendingUp,
        description: "Revenue, profit, rep performance & top customers",
        adminOnly: true,
      },
    ],
  },
];
