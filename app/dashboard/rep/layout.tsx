"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { UserRole } from "@/app/config/nav-config";
import { AppSidebar } from "@/components/ui/layout/AppSidebar";
import { MobileNav } from "@/components/ui/layout/MobileNav";
import { getUserBusinessContext } from "@/app/middleware/businessAuth";
import { getAgencySupplierKeyword, getBusinessName } from "@/app/config/business-constants";
import { Button } from "@/components/ui/button";
import { Loader2, Plus } from "lucide-react";

export default function RepDashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [isAuthorized, setIsAuthorized] = useState(false);
  const [businessName, setBusinessName] = useState("Champika HW");
  const [repName, setRepName] = useState("Sales Rep");
  const [repInitials, setRepInitials] = useState("SR");

  useEffect(() => {
    const user = getUserBusinessContext();
    if (!user) {
      router.replace("/login");
      return;
    }
    if (user.role !== "rep") {
      router.replace("/login");
      return;
    }
    if (user.name) {
      setRepName(user.name);
      const computedInitials = user.initials?.trim()
        || user.name
            .trim()
            .split(/\s+/)
            .map((part) => part[0])
            .join("")
            .slice(0, 2)
            .toUpperCase();
      if (computedInitials) setRepInitials(computedInitials);
    }
    // Orange / Sierra reps see their agency name
    if (getAgencySupplierKeyword(user.businessId)) {
      setBusinessName(getBusinessName(user.businessId));
    }
    setIsAuthorized(true);
  }, [router]);

  if (!isAuthorized) {
    return (
      <div className="h-screen w-full flex flex-col items-center justify-center bg-gray-50">
        <Loader2 className="h-10 w-10 animate-spin text-primary mb-2" />
        <p className="text-sm text-muted-foreground font-medium">
          Verifying access...
        </p>
      </div>
    );
  }

  const userRole: UserRole = "rep";

  return (
    <div className="flex h-screen w-full bg-gray-50 overflow-hidden">
      {/* Desktop Sidebar */}
      <AppSidebar role={userRole} />

      {/* Main Content Wrapper */}
      <main className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        {/* Mobile Header (Visible only on small screens) */}
        <header className="lg:hidden h-16 bg-white border-b flex items-center px-3 sm:px-4 shrink-0 z-30 gap-2 sm:gap-3">
          <MobileNav role={userRole} />
          <span className="font-bold text-gray-700 flex-1 truncate text-sm sm:text-base">{businessName}</span>
          <Link href="/dashboard/rep/orders/create">
            <Button size="sm" className="bg-green-600 hover:bg-green-700 text-white gap-1 sm:gap-1.5 shrink-0 text-xs sm:text-sm h-8 sm:h-9 px-2.5 sm:px-3">
              <Plus className="h-4 w-4" />
              <span className="hidden sm:inline">Create Invoice</span>
              <span className="sm:hidden">Invoice</span>
            </Button>
          </Link>
        </header>

        {/* Desktop Header (Visible only on large screens) */}
        <header className="hidden lg:flex h-16 bg-white border-b items-center justify-between px-8 shrink-0 z-10">
          <h1 className="text-sm font-semibold text-gray-500">
            Sales Representative Portal · {businessName}
          </h1>
          <div className="flex items-center gap-4">
            <Link href="/dashboard/rep/orders/create">
              <Button size="sm" className="bg-green-600 hover:bg-green-700 text-white gap-1.5">
                <Plus className="h-4 w-4" />
                Create Invoice
              </Button>
            </Link>
            <div className="flex items-center gap-2">
              <div className="text-right hidden sm:block">
                <p className="text-sm font-medium text-gray-700">
                  {repName}
                </p>
                <p className="text-[10px] text-gray-500 uppercase tracking-wide">
                  Sales Rep
                </p>
              </div>
              <div className="h-8 w-8 bg-green-100 rounded-full flex items-center justify-center text-green-700 font-bold text-xs border border-green-200">
                {repInitials}
              </div>
            </div>
          </div>
        </header>

        {/* Page Content */}
        <div className="rep-page-content flex-1 p-3 sm:p-4 md:p-8 overflow-y-auto overflow-x-hidden min-w-0">{children}</div>
      </main>
    </div>
  );
}
