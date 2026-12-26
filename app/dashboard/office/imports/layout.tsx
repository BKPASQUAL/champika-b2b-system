"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Ship } from "lucide-react";
import { AppSidebar } from "@/components/ui/layout/AppSidebar";
import { MobileNav } from "@/components/ui/layout/MobileNav";
import { getUserBusinessContext, verifyBusinessRouteAccess } from "@/app/middleware/businessAuth";
import { BUSINESS_IDS } from "@/app/config/business-constants";

// China Imports portal: China suppliers, shipments, landed cost and profit per shipment.
export default function ImportsLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [user, setUser] = useState<{ name: string; initials: string } | null>(null);

  useEffect(() => {
    const u = getUserBusinessContext();
    if (!u) {
      router.replace("/login");
      return;
    }
    const { canAccess, redirectTo } = verifyBusinessRouteAccess(u, BUSINESS_IDS.CHINA_IMPORTS);
    if (!canAccess) {
      router.replace(redirectTo ?? "/login");
      return;
    }
    setUser({ name: u.name || "", initials: u.initials || "CI" });
  }, [router]);

  if (!user) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-gray-50">
        <Loader2 className="h-10 w-10 animate-spin text-indigo-600" />
      </div>
    );
  }

  return (
    <div className="flex h-screen w-full overflow-hidden bg-gray-50">
      <AppSidebar role="office" isImports />
      <main className="flex h-full min-w-0 flex-1 flex-col overflow-hidden">
        <header className="z-30 flex h-16 shrink-0 items-center border-b bg-white px-4 lg:hidden">
          <MobileNav role="office" isImports />
          <span className="ml-4 font-bold text-gray-700">China Imports</span>
        </header>
        <header className="z-10 hidden h-16 shrink-0 items-center justify-between border-b bg-white px-8 lg:flex">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-100">
              <Ship className="h-4 w-4 text-indigo-600" />
            </div>
            <div>
              <p className="text-sm font-semibold text-gray-900">China Imports</p>
              <p className="text-xs text-gray-500">Suppliers, shipments and profit{user.name && ` · ${user.name}`}</p>
            </div>
          </div>
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-indigo-100 text-xs font-bold text-indigo-600">
            {user.initials}
          </div>
        </header>
        <div className="flex-1 overflow-y-auto p-4 md:p-8">{children}</div>
      </main>
    </div>
  );
}
