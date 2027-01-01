// app/config/nav-config.ts

import {
  LayoutDashboard,
  Users,
  Package,
  Layers,
  ShoppingCart,
  Truck,
  FileText,
  Settings,
  CreditCard,
  Briefcase,
  Landmark,
  Clock,
  Loader2,
  Box,
  ClipboardCheck,
  Receipt,
  Banknote,
  Printer,
  AlertCircle,
  Factory,
  ScrollText,
  Coins,
  ShieldCheck,
  BookOpen,
  LucideIcon,
  Store,
  Send,
  BarChart3,
  TrendingUp,
  Undo2,
  ArrowRightLeft,
  HardDrive,
  ClipboardList,
  CalendarDays,
  PenLine,
  CheckCircle2,
  Building2,
  KeyRound,
  PackageX,
  Calculator,
  Scale,
  Wallet,
  Target,
  MapPin,
} from "lucide-react";

export type UserRole = "admin" | "office" | "rep" | "delivery";

interface NavSection {
  title?: string;
  items: {
    name: string;
    href: string;
    icon: LucideIcon;
  }[];
}

export const roleNavItems: Record<UserRole, NavSection[]> = {
  admin: [
    {
      items: [
        { name: "Overview", href: "/dashboard/admin", icon: LayoutDashboard },
      ],
    },
    {
      title: "Order Workflow",
      items: [
        {
          name: "All Orders",
          href: "/dashboard/admin/orders",
          icon: ShoppingCart,
        },
        {
          name: "1. Pending",
          href: "/dashboard/admin/orders/pending",
          icon: Clock,
        },
        {
          name: "2. Approved",
          href: "/dashboard/admin/orders/approved",
          icon: CheckCircle2,
        },
        {
          name: "3. Processing",
          href: "/dashboard/admin/orders/processing",
          icon: Loader2,
        },
        {
          name: "4. Checking",
          href: "/dashboard/admin/orders/checking",
          icon: ClipboardCheck,
        },
        {
          name: "5. Loading",
          href: "/dashboard/admin/orders/loading",
          icon: Box,
        },
        {
          name: "6. Dispatched",
          href: "/dashboard/admin/orders/loading/active",
          icon: Send,
        },
        {
          name: "7. Cancel Requests",
          href: "/dashboard/admin/orders/cancel-requests",
          icon: AlertCircle,
        },
        {
          name: "Half-saved Orders",
          href: "/dashboard/admin/orders/half-saved",
          icon: AlertCircle,
        },
      ],
    },
    {
      title: "Customer Finance",
      items: [
        {
          name: "Customers",
          href: "/dashboard/admin/customers",
          icon: Briefcase,
        },
        {
          name: "Bills / Invoice",
          href: "/dashboard/admin/invoices",
          icon: Receipt,
        },
        {
          name: "Invoice Books",
          href: "/dashboard/admin/invoice-books",
          icon: ScrollText,
        },
        {
          name: "Payments Recv",
          href: "/dashboard/admin/payments",
          icon: Banknote,
        },
        {
          name: "Payment Entry",
          href: "/dashboard/admin/payments/entry",
          icon: ClipboardCheck,
        },
        {
          name: "Receipt Books",
          href: "/dashboard/admin/receipt-books",
          icon: BookOpen,
        },
        {
          name: "Receipt Book Audit",
          href: "/dashboard/admin/receipt-audit",
          icon: ShieldCheck,
        },
        {
          name: "Due Alerts",
          href: "/dashboard/admin/invoices/due",
          icon: AlertCircle,
        },
        {
          name: "Unlock Requests",
          href: "/dashboard/admin/invoices/unlock-requests",
          icon: KeyRound,
        },
      ],
    },
    {
      title: "Suppliers",
      items: [
        {
          name: "Supplier List",
          href: "/dashboard/admin/suppliers",
          icon: Factory,
        },
        {
          name: "Purchases",
          href: "/dashboard/admin/purchases",
          icon: FileText,
        },
        {
          name: "Purchase Estimates",
          href: "/dashboard/admin/purchase-estimates",
          icon: Calculator,
        },
        {
          name: "Payments Out",
          href: "/dashboard/admin/suppliers/payments",
          icon: Banknote,
        },
      ],
    },
    {
      title: "Inventory",
      items: [
        {
          name: "Product Catalog",
          href: "/dashboard/admin/products",
          icon: Package,
        },
        // Ensure this item appears only ONCE here
        {
          name: "Stock Control",
          href: "/dashboard/admin/inventory",
          icon: Layers,
        },
        // Added Returns Management here
        {
          name: "Returns",
          href: "/dashboard/admin/inventory/returns",
          icon: Undo2,
        },
      ],
    },
    {
      title: "Analytics",
      items: [
        {
          name: "Profit & Reports",
          href: "/dashboard/admin/reports",
          icon: BarChart3,
        },
        {
          name: "Monthly Profit & Loss",
          href: "/dashboard/admin/reports/monthly-pnl",
          icon: Calculator,
        },
        {
          name: "Actual Profit",
          href: "/dashboard/admin/reports/actual-profit",
          icon: Scale,
        },
        {
          name: "Supplier Analytics",
          href: "/dashboard/admin/reports/suppliers",
          icon: Factory,
        },
        {
          name: "China Order Prediction",
          href: "/dashboard/admin/reports/suppliers/prediction",
          icon: TrendingUp,
        },
        {
          name: "Rep Analytics",
          href: "/dashboard/admin/reports/reps",
          icon: Users,
        },
        {
          name: "Wireman Agency",
          href: "/dashboard/admin/reports/wireman",
          icon: Factory,
        },
        {
          name: "Sierra Agency",
          href: "/dashboard/admin/reports/sierra",
          icon: Factory,
        },
        {
          name: "Business Analytics",
          href: "/dashboard/admin/reports/business",
          icon: Building2,
        },
        {
          name: "Non-Moving Items",
          href: "/dashboard/admin/reports/non-moving",
          icon: PackageX,
        },
      ],
    },
    {
      title: "Office Finance",
      items: [
        {
          name: "Bank Accounts",
          href: "/dashboard/admin/finance/accounts",
          icon: Landmark,
        },
        {
          name: "Transactions",
          href: "/dashboard/admin/finance/transactions",
          icon: ArrowRightLeft,
        },
        {
          name: "Cheque Registry",
          href: "/dashboard/admin/finance/check-registry",
          icon: ScrollText,
        },
        {
          name: "Cheque Calendar",
          href: "/dashboard/admin/calendar",
          icon: CalendarDays,
        },
        {
          name: "Cheque Management",
          href: "/dashboard/admin/cheques",
          icon: CreditCard,
        },
        {
          name: "Cheque Writer",
          href: "/dashboard/admin/cheques/write",
          icon: PenLine,
        },
        {
          name: "Cheque Report",
          href: "/dashboard/admin/cheques/report",
          icon: Printer,
        },
        {
          name: "Expenses",
          href: "/dashboard/admin/expenses",
          icon: Coins,
        },
      ],
    },
    {
      title: "Audit & Logs",
      items: [
        {
          name: "Activity Records",
          href: "/dashboard/admin/activity-records",
          icon: ClipboardList,
        },
      ],
    },
    {
      title: "HR & Payroll",
      items: [
        {
          name: "Staff Salaries",
          href: "/dashboard/admin/salaries",
          icon: Banknote,
        },
        {
          name: "Salary Approvals",
          href: "/dashboard/admin/salaries-approval",
          icon: ClipboardCheck,
        },
        {
          name: "Rep Itineraries",
          href: "/dashboard/admin/itinerary",
          icon: MapPin,
        },
      ],
    },
    {
      title: "System",
      items: [
        { name: "Users", href: "/dashboard/admin/users", icon: Users },
        { name: "Settings", href: "/dashboard/admin/settings", icon: Settings },
        {
          name: "Home Expenses",
          href: "/home-expenses",
          icon: Coins,
        },
        {
          name: "Backup & Export",
          href: "/dashboard/admin/backup",
          icon: HardDrive,
        },
      ],
    },
  ],

  office: [
    {
      items: [
        { name: "Dashboard", href: "/dashboard/office", icon: LayoutDashboard },
      ],
    },
    {
      title: "Order Workflow",
      items: [
        {
          name: "All Orders",
          href: "/dashboard/office/orders",
          icon: ShoppingCart,
        },
        {
          name: "1. Pending",
          href: "/dashboard/office/orders/pending",
          icon: Clock,
        },
        {
          name: "2. Approved",
          href: "/dashboard/office/orders/approved",
          icon: CheckCircle2,
        },
        {
          name: "3. Processing",
          href: "/dashboard/office/orders/processing",
          icon: Loader2,
        },
        {
          name: "4. Checking",
          href: "/dashboard/office/orders/checking",
          icon: ClipboardCheck,
        },
        {
          name: "5. Loading",
          href: "/dashboard/office/orders/loading",
          icon: Box,
        },
        {
          name: "6. Dispatched",
          href: "/dashboard/office/orders/loading/active",
          icon: Send,
        },
      ],
    },
    {
      title: "Customer Finance",
      items: [
        {
          name: "Customers",
          href: "/dashboard/office/customers",
          icon: Briefcase,
        },
        {
          name: "Bills / Invoice",
          href: "/dashboard/office/invoices",
          icon: Receipt,
        },
        {
          name: "Payments Recv",
          href: "/dashboard/office/payments",
          icon: Banknote,
        },
        {
          name: "Due Alerts",
          href: "/dashboard/office/invoices/due",
          icon: AlertCircle,
        },
      ],
    },
    {
      title: "Suppliers",
      items: [
        {
          name: "Supplier List",
          href: "/dashboard/office/suppliers",
          icon: Factory,
        },
        {
          name: "Purchases",
          href: "/dashboard/office/purchases",
          icon: FileText,
        },
        {
          name: "Purchase Estimates",
          href: "/dashboard/office/purchase-estimates",
          icon: Calculator,
        },
        {
          name: "Payments Out",
          href: "/dashboard/office/suppliers/payments",
          icon: Banknote,
        },
      ],
    },
    {
      title: "Inventory",
      items: [
        {
          name: "Product Catalog",
          href: "/dashboard/office/products",
          icon: Package,
        },
        {
          name: "Stock Control",
          href: "/dashboard/office/inventory",
          icon: Layers,
        },
      ],
    },
  ],

  rep: [
    {
      items: [
        { name: "My Dashboard", href: "/dashboard/rep", icon: LayoutDashboard },
        {
          name: "New Order",
          href: "/dashboard/rep/orders/create",
          icon: ShoppingCart,
        },
        {
          name: "My Invoices",
          href: "/dashboard/rep/invoices",
          icon: Receipt,
        },
        {
          name: "Return Notes",
          href: "/dashboard/rep/returns",
          icon: Undo2,
        },
        {
          name: "Product Catalog",
          href: "/dashboard/rep/products",
          icon: Store,
        },
        {
          name: "Receipt Books",
          href: "/dashboard/rep/receipt-books",
          icon: BookOpen,
        },
        { name: "My Customers", href: "/dashboard/rep/customers", icon: Users },
        {
          name: "Customer Account",
          href: "/dashboard/rep/customer-account",
          icon: Wallet,
        },
        {
          name: "Due Invoices",
          href: "/dashboard/rep/invoices/due",
          icon: AlertCircle,
        },
        // Hidden from the rep sidebar (pages still exist at /dashboard/rep/commission and /dashboard/rep/salary)
        // {
        //   name: "Commission Tracker",
        //   href: "/dashboard/rep/commission",
        //   icon: CreditCard,
        // },
        {
          name: "Bill Targets",
          href: "/dashboard/rep/ch-targets",
          icon: Target,
        },
        {
          name: "My Itinerary",
          href: "/dashboard/rep/itinerary",
          icon: CalendarDays,
        },
        {
          name: "Sales Analytics",
          href: "/dashboard/rep/analytics",
          icon: BarChart3,
        },
        // {
        //   name: "Salary",
        //   href: "/dashboard/rep/salary",
        //   icon: Banknote,
        // },
      ],
    },
  ],
  delivery: [
    {
      items: [
        { name: "My Loads", href: "/dashboard/delivery", icon: Truck },
        {
          name: "Active Route",
          href: "/dashboard/delivery/active",
          icon: FileText,
        },
      ],
    },
  ],
};
