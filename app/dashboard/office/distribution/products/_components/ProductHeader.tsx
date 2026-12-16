// app/dashboard/office/distribution/products/_components/ProductHeader.tsx
"use client";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import Link from "next/link";
import {
  Download,
  Plus,
  FileSpreadsheet,
  FileText,
  Printer,
  SlidersHorizontal,
  DollarSign,
  ClipboardList,
  Boxes,
  Package,
} from "lucide-react";

interface ProductHeaderProps {
  onAddClick: () => void;
  onExportExcel: () => void;
  onExportPDF: () => void;
  onPriceListReport: () => void;
  onPrintPriceListReport?: () => void;
  onCostPriceDownload?: () => void;
  onCostPricePrint?: () => void;
  onOpenReportDialog?: () => void;
}

export function ProductHeader({
  onAddClick,
  onExportExcel,
  onExportPDF,
  onPriceListReport,
  onPrintPriceListReport,
  onCostPriceDownload,
  onCostPricePrint,
  onOpenReportDialog,
}: ProductHeaderProps) {
  return (
    <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
      <div className="flex items-center gap-3">
        <div className="hidden sm:flex w-12 h-12 shrink-0 rounded-xl bg-blue-600 items-center justify-center text-white shadow-md shadow-blue-500/25">
          <Package className="w-6 h-6" />
        </div>
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">Products</h1>
          <p className="text-muted-foreground text-sm mt-0.5">
            Manage products and inventory for Champika B2B
          </p>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2 w-full sm:flex sm:w-auto sm:items-center">
        <Link href="/dashboard/office/distribution/products/matrix" className="min-w-0">
          <Button variant="outline" className="w-full shadow-sm border-blue-200 text-blue-700 hover:bg-blue-50 px-3 sm:px-4">
            <Boxes className="w-4 h-4 mr-1.5 sm:mr-2 shrink-0 text-blue-600" />
            <span className="truncate">
              <span className="sm:hidden">Matrix</span>
              <span className="hidden sm:inline">Matrix Generator</span>
            </span>
          </Button>
        </Link>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" className="w-full min-w-0 shadow-sm px-3 sm:w-auto sm:px-4 border-blue-200 text-blue-700 hover:bg-blue-50 hover:text-blue-800">
              <Download className="w-4 h-4 mr-1.5 sm:mr-2 shrink-0 text-blue-600" />
              <span className="truncate">
                <span className="sm:hidden">Report</span>
                <span className="hidden sm:inline">Generate Report</span>
              </span>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-64">
            <DropdownMenuLabel className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Cost & Price Reports (By Supplier)
            </DropdownMenuLabel>
            <DropdownMenuItem onClick={onCostPricePrint} className="cursor-pointer">
              <Printer className="w-4 h-4 mr-2 text-blue-600" /> Print Cost & Price Report
            </DropdownMenuItem>
            <DropdownMenuItem onClick={onCostPriceDownload} className="cursor-pointer">
              <Download className="w-4 h-4 mr-2 text-blue-600" /> Download Cost Report (PDF)
            </DropdownMenuItem>

            <DropdownMenuSeparator />
            <DropdownMenuLabel className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Selling Price List (Customer)
            </DropdownMenuLabel>
            <DropdownMenuItem onClick={onPrintPriceListReport} className="cursor-pointer">
              <Printer className="w-4 h-4 mr-2 text-emerald-600" /> Print Price List
            </DropdownMenuItem>
            <DropdownMenuItem onClick={onPriceListReport} className="cursor-pointer">
              <ClipboardList className="w-4 h-4 mr-2 text-emerald-600" /> Download Price List (PDF)
            </DropdownMenuItem>

            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={onExportExcel} className="cursor-pointer">
              <FileSpreadsheet className="w-4 h-4 mr-2 text-green-600" /> Export to Excel (.xlsx)
            </DropdownMenuItem>
            {onOpenReportDialog && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={onOpenReportDialog} className="cursor-pointer font-medium text-blue-700 bg-blue-50/50">
                  <SlidersHorizontal className="w-4 h-4 mr-2 text-blue-700" /> Custom Report Options...
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>

        <Button
          onClick={onAddClick}
          className="col-span-2 w-full sm:w-auto bg-blue-600 hover:bg-blue-700 text-white shadow-sm"
        >
          <Plus className="w-4 h-4 mr-2" /> Add New Product
        </Button>
      </div>
    </div>
  );
}
