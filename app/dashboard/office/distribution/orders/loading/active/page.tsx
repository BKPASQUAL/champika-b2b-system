// app/dashboard/office/distribution/orders/loading/active/page.tsx
"use client";

import React, { useMemo } from "react";
import { useCachedFetch } from "@/hooks/useCachedFetch";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Truck,
  ClipboardCheck,
  Calendar,
  User,
  ArrowRight,
  Loader2,
  Send,
  AlertTriangle,
} from "lucide-react";
import { toast } from "sonner";
import { useOrderPortal } from "@/app/dashboard/office/distribution/orders/_components/useOrderPortal";

interface ActiveLoad {
  id: string;
  loadId: string;
  loadingDate: string;
  lorryNumber: string;
  driverName: string;
  helperName: string;
  status: string;
  totalOrders: number;
  totalAmount: number;
}

export default function DistributionActiveLoadsPage() {
  const router = useRouter();
  const { basePath, businessId } = useOrderPortal();
  const { data: allLoads = [], loading } = useCachedFetch<any[]>(
    `/api/orders/loading/history?businessId=${businessId}`,
    [],
    () => toast.error("Error loading active deliveries")
  );
  const loads = useMemo(
    () => allLoads.filter((load: any) => load.status === "In Transit"),
    [allLoads]
  );

  if (loading) {
    return (
      <div className="flex justify-center items-center py-16">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-4 sm:space-y-6 min-w-0">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
            Dispatched Loads
          </h1>
          <p className="text-sm sm:text-base text-muted-foreground mt-1">
            Manage deliveries currently in transit and reconcile returns.
          </p>
        </div>
        <div className="self-start shrink-0 whitespace-nowrap bg-blue-50 text-blue-700 px-3 py-1.5 sm:px-4 sm:py-2 rounded-lg flex items-center gap-2 text-sm font-medium border border-blue-100">
          <Send className="h-4 w-4" />
          {loads.length} Active Deliveries
        </div>
      </div>

      <Card>
        <CardHeader className="px-3 sm:px-6">
          <CardTitle className="text-lg flex items-center gap-2">
            <Truck className="h-5 w-5 text-muted-foreground" />
            Vehicles In Transit
          </CardTitle>
        </CardHeader>
        <CardContent className="px-3 sm:px-6">
          {/* Phones: one card per load */}
          <div className="md:hidden space-y-3">
            {loads.length === 0 ? (
              <div className="flex flex-col items-center gap-2 py-10 text-center text-sm text-muted-foreground">
                <CheckCircle2 className="h-10 w-10 text-green-500/30" />
                <p>No active deliveries. All loads are completed.</p>
              </div>
            ) : (
              loads.map((load) => (
                <div key={load.id} className="rounded-xl border bg-card p-3 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-mono font-semibold text-sm break-all">{load.loadId}</div>
                      <div className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Calendar className="h-3.5 w-3.5" />
                        {new Date(load.loadingDate).toLocaleDateString()}
                      </div>
                    </div>
                    <Badge variant="outline" className="shrink-0">
                      {load.totalOrders} order{load.totalOrders === 1 ? "" : "s"}
                    </Badge>
                  </div>
                  <div className="flex items-end justify-between gap-2 rounded-lg bg-muted/40 px-2.5 py-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-sm font-medium">
                        <Truck className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                        <span className="truncate">{load.lorryNumber}</span>
                      </div>
                      <div className="flex items-center gap-1 text-xs text-muted-foreground">
                        <User className="h-3 w-3 shrink-0" />
                        <span className="truncate">{load.driverName}</span>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-[10px] text-muted-foreground">Load Value</div>
                      <div className="text-sm font-semibold">LKR {load.totalAmount.toLocaleString()}</div>
                    </div>
                  </div>
                  <Button
                    className="w-full bg-green-600 hover:bg-green-700 text-white"
                    onClick={() => router.push(`${basePath}/orders/loading/reconcile/${load.id}`)}
                  >
                    <ClipboardCheck className="h-4 w-4 mr-2" />
                    Reconcile
                    <ArrowRight className="h-3 w-3 ml-1 opacity-50" />
                  </Button>
                </div>
              ))
            )}
          </div>

          {/* Tablets & desktop: table */}
          <div className="hidden md:block rounded-md border overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/50">
                  <TableHead>Load Ref</TableHead>
                  <TableHead>Dispatched Date</TableHead>
                  <TableHead>Vehicle & Driver</TableHead>
                  <TableHead className="text-center">Orders</TableHead>
                  <TableHead className="text-right">Load Value</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loads.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={6}
                      className="text-center py-12 text-muted-foreground"
                    >
                      <div className="flex flex-col items-center gap-2">
                        <CheckCircle2 className="h-10 w-10 text-green-500/30" />
                        <p>No active deliveries. All loads are completed.</p>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : (
                  loads.map((load) => (
                    <TableRow key={load.id}>
                      <TableCell className="font-medium font-mono">
                        {load.loadId}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Calendar className="h-4 w-4 text-muted-foreground" />
                          {new Date(load.loadingDate).toLocaleDateString()}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-col">
                          <span className="font-medium text-sm">
                            {load.lorryNumber}
                          </span>
                          <span className="text-xs text-muted-foreground flex items-center gap-1">
                            <User className="h-3 w-3" /> {load.driverName}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="text-center">
                        <Badge variant="outline">{load.totalOrders}</Badge>
                      </TableCell>
                      <TableCell className="text-right font-medium">
                        LKR {load.totalAmount.toLocaleString()}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          size="sm"
                          className="bg-green-600 hover:bg-green-700 text-white"
                          onClick={() =>
                            // Navigate to Reconcile page (if implemented) or History detail
                            router.push(
                              `${basePath}/orders/loading/reconcile/${load.id}`
                            )
                          }
                        >
                          <ClipboardCheck className="h-4 w-4 mr-2" />
                          Reconcile
                          <ArrowRight className="h-3 w-3 ml-1 opacity-50" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Information Alert */}
      <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 sm:p-4 flex items-start gap-3">
        <AlertTriangle className="h-5 w-5 text-amber-600 mt-0.5 shrink-0" />
        <div>
          <h4 className="text-sm font-semibold text-amber-800">
            Reconciliation Process
          </h4>
          <p className="text-sm text-amber-700 mt-1">
            Click "Reconcile" when a driver returns. You can mark orders as
            <strong> Delivered</strong>, <strong> Returned</strong>, or
            <strong> Change Amounts</strong> if items were rejected. This will
            update inventory and payment records automatically.
          </p>
        </div>
      </div>
    </div>
  );
}

function CheckCircle2({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <circle cx="12" cy="12" r="10" />
      <path d="m9 12 2 2 4-4" />
    </svg>
  );
}
