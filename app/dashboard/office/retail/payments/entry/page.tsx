"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  fetchOpenReturnedCheques,
  mergeReturnedCheques,
  settlementTarget,
  isReturnedChequeRow,
  ReturnedChequeCell,
  RETURNED_ROW_CLASS,
} from "@/components/payments/ReturnedChequeRows";
import { returnedChequeFields } from "@/lib/customer-statement-report";
import {
  Check,
  ChevronsUpDown,
  Loader2,
  AlertCircle,
  ReceiptText,
  BanknoteIcon,
  Store,
  History,
  Download,
  Printer,
  Share2,
  Zap,
  SlidersHorizontal,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardHeader,
  CardDescription,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { getUserBusinessContext } from "@/app/middleware/businessAuth";
import { BUSINESS_IDS } from "@/app/config/business-constants";
import { invalidatePaymentCaches } from "@/hooks/useCachedFetch";
import { ReceiptNumberInput } from "@/components/receipt-books/ReceiptNumberInput";
import {
  downloadCustomerStatement,
  printCustomerStatement,
  shareCustomerStatement,
  InvoicePaymentRecord,
  StatementInvoice,
} from "@/lib/customer-statement-report";
import {
  GoodsSettlementSection,
  GoodsSettlementItem,
} from "@/components/payments/GoodsSettlementSection";
import { CustomStatementDialog } from "@/components/payments/CustomStatementDialog";

// ─── Helpers ──────────────────────────────────────────────────────────────────
const formatCurrency = (amount: number) =>
  new Intl.NumberFormat("en-LK", { style: "currency", currency: "LKR", minimumFractionDigits: 2 }).format(amount);

const getInvoiceAgeDays = (dateStr: string): number => {
  if (!dateStr) return 0;
  const invDate = new Date(dateStr);
  const today = new Date();
  const diffTime = today.getTime() - invDate.getTime();
  return Math.max(0, Math.floor(diffTime / (1000 * 60 * 60 * 24)));
};

const renderAgeBadge = (days: number) => {
  let badgeStyle = "bg-green-50 text-green-700 border-green-200";
  if (days >= 90) {
    badgeStyle = "bg-red-100 text-red-700 border-red-200 font-semibold";
  } else if (days >= 60) {
    badgeStyle = "bg-orange-100 text-orange-700 border-orange-200";
  } else if (days >= 30) {
    badgeStyle = "bg-yellow-50 text-yellow-800 border-yellow-200";
  }
  return (
    <Badge variant="outline" className={`${badgeStyle} text-[11px] whitespace-nowrap`}>
      {days} {days === 1 ? "day" : "days"}
    </Badge>
  );
};

interface Customer { id: string; name: string; phone?: string; ownerName?: string; }
interface Bank { id: string; bank_code: string; bank_name: string; }
interface CompanyAccount { id: string; account_name: string; account_type: string; account_number?: string | null; }
interface PendingInvoice {
  id: string;
  invoiceNo: string;
  date: string;
  totalAmount: number;
  paidAmount: number;
  balance: number;
  payments?: InvoicePaymentRecord[];
}
interface InvoiceSettlement { invoiceId: string; selected: boolean; settleAmount: number; }
type PaymentMethod = "cash" | "bank" | "cheque" | "goods";

function StepBadge({ step, label }: { step: number; label: string }) {
  return (
    <div className="flex items-center gap-2">
      <div className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-600 text-white text-xs font-bold flex-shrink-0">{step}</div>
      <span className="text-sm font-medium text-muted-foreground">{label}</span>
    </div>
  );
}

export default function RetailPaymentEntryPage() {
  const [businessId, setBusinessId] = useState<string | null>(null);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [banks, setBanks] = useState<Bank[]>([]);
  const [companyAccounts, setCompanyAccounts] = useState<CompanyAccount[]>([]);
  const [pendingInvoices, setPendingInvoices] = useState<PendingInvoice[]>([]);
  const [loadingCustomers, setLoadingCustomers] = useState(true);
  const [loadingBanks, setLoadingBanks] = useState(true);
  const [loadingAccounts, setLoadingAccounts] = useState(true);
  const [loadingInvoices, setLoadingInvoices] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [customerOpen, setCustomerOpen] = useState(false);
  const [bankOpen, setBankOpen] = useState(false);
  const [selectedCustomerId, setSelectedCustomerId] = useState("");
  // Bumped after a payment is saved: reloads the same customer's invoices without clearing the selection
  const [customerReloadKey, setCustomerReloadKey] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("cash");
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().split("T")[0]);
  const [totalAmount, setTotalAmount] = useState<number>(0);
  const [notes, setNotes] = useState("");
  const [goodsItems, setGoodsItems] = useState<GoodsSettlementItem[]>([]);
  const [chequeNumber, setChequeNumber] = useState("");
  const [chequeDate, setChequeDate] = useState("");
  const [selectedBankId, setSelectedBankId] = useState("");
  const [branchCode, setBranchCode] = useState("");
  const [selectedAccountId, setSelectedAccountId] = useState("");
  const [receiptNumber, setReceiptNumber] = useState("");
  const [receiptBookId, setReceiptBookId] = useState<string | undefined>(undefined);
  const [paidOnCustomerBill, setPaidOnCustomerBill] = useState(false);
  const [settlements, setSettlements] = useState<Record<string, InvoiceSettlement>>({});
  const [historyModalInvoice, setHistoryModalInvoice] = useState<PendingInvoice | null>(null);
  const [statementInvoices, setStatementInvoices] = useState<StatementInvoice[]>([]);
  const [isCustomStatementOpen, setIsCustomStatementOpen] = useState(false);

  useEffect(() => {
    const user = getUserBusinessContext();
    setBusinessId(BUSINESS_IDS.CHAMPIKA_RETAIL);
  }, []);

  useEffect(() => {
    if (!businessId) return;
    const run = async () => {
      try {
        const res = await fetch(`/api/invoices?businessId=${businessId}`);
        if (res.ok) {
          const data = await res.json();
          const unpaid = data.filter((inv: any) => inv.orderStatus === "Delivered" && inv.status !== "Paid" && (inv.dueAmount ?? 0) > 0);
          const seen = new Set<string>(); const unique: Customer[] = [];
          for (const inv of unpaid) {
            if (!seen.has(inv.customerId)) { seen.add(inv.customerId); unique.push({ id: inv.customerId, name: inv.customerName || "Unknown" }); }
          }
          unique.sort((a, b) => a.name.localeCompare(b.name));
          setCustomers(unique);
        }
      } catch { toast.error("Failed to load customers"); } finally { setLoadingCustomers(false); }

      try {
        const res = await fetch("/api/finance/bank-codes");
        if (res.ok) setBanks((await res.json()) ?? []);
      } catch { toast.error("Failed to load banks"); } finally { setLoadingBanks(false); }

      try {
        const res = await fetch(`/api/finance/accounts?businessId=${businessId}`);
        if (res.ok) setCompanyAccounts(((await res.json()) ?? []).filter((a: any) => a.is_active !== false));
      } catch { toast.error("Failed to load accounts"); } finally { setLoadingAccounts(false); }
    };
    run();
  }, [businessId]);

  const availableAccounts = companyAccounts.filter((acc) => {
    const t = (acc.account_type || "").toLowerCase();
    if (paymentMethod === "cash")
      return t === "cash" || t === "cash on hand" || t === "wallet";
    if (paymentMethod === "bank")
      return t === "bank" || t === "savings" || t === "current";
    return false;
  });

  const fetchPendingInvoices = useCallback(async (customerId: string) => {
    if (!customerId || !businessId) return;
    setLoadingInvoices(true); setPendingInvoices([]); setSettlements({});
    try {
      const [invRes, payRes, returnedCheques] = await Promise.all([
        fetch(`/api/invoices?businessId=${businessId}`),
        fetch(`/api/payments?businessId=${businessId}`),
        fetchOpenReturnedCheques(customerId, businessId),
      ]);

      if (invRes.ok) {
        const invoicesData = await invRes.json();
        const paymentsData = payRes.ok ? await payRes.json() : [];

        // Build payment history map per invoice ID
        const paymentMap: Record<string, InvoicePaymentRecord[]> = {};
        (paymentsData || []).forEach((p: any) => {
          if (p.is_cancelled) return;
          const invId = p.invoice_id || p.invoices?.id;
          const invNo = p.invoices?.invoice_no || p.orders?.order_number;
          const key = invId || invNo;
          if (!key) return;
          if (!paymentMap[key]) paymentMap[key] = [];
          const isGoods = (p.payment_method || p.method) === "goods";
          paymentMap[key].push({
            id: p.id,
            paymentDate: p.payment_date,
            chequeDate: isGoods ? null : (p.cheque_date || null),
            amount: p.amount,
            method: p.payment_method || p.method || "cash",
            receiptNumber: p.receipt_number || p.receiptNumber || null,
            chequeNo: isGoods ? null : (p.cheque_number || p.cheque_no || null),
            chequeStatus: isGoods ? null : (p.cheque_status || null),
            bankName: p.banks?.bank_name || p.bank_codes?.bank_name || null,
            bankCode: p.banks?.bank_code || p.bank_codes?.bank_code || null,
            goodsSummary: isGoods ? (p.cheque_number || p.cheque_no || p.notes || "Goods Settlement") : null,
            notes: p.notes || null,
            ...returnedChequeFields(p),
          });
        });

        // Find latest payment date for selected customer
        let latestCustomerPaymentDate: string | null = null;
        (paymentsData || []).forEach((p: any) => {
          if (p.is_cancelled) return;
          const pCustId = p.customer_id || p.customerId || p.orders?.customer_id;
          if (pCustId && pCustId === customerId) {
            const pDate = p.payment_date || p.date;
            if (pDate) {
              const dStr = pDate.split("T")[0];
              if (!latestCustomerPaymentDate || dStr > latestCustomerPaymentDate) {
                latestCustomerPaymentDate = dStr;
              }
            }
          }
        });

        // 1. All delivered customer invoices for the full Customer Statement Report
        const allCustomerInvoices: StatementInvoice[] = invoicesData
          .filter((inv: any) => inv.customerId === customerId && inv.orderStatus === "Delivered")
          .map((inv: any) => {
            const invKey = inv.orderId || inv.id;
            const history = paymentMap[invKey] || paymentMap[inv.id] || paymentMap[inv.invoiceNo] || [];
            return {
              id: invKey,
              invoiceNo: inv.invoiceNo,
              manualInvoiceNo: inv.manualInvoiceNo || undefined,
              date: inv.date || (inv.createdAt?.split("T")[0] ?? ""),
              totalAmount: inv.totalAmount ?? 0,
              paidAmount: inv.paidAmount ?? 0,
              balance: inv.dueAmount ?? 0,
              status: inv.status,
              payments: history,
            };
          });
        setStatementInvoices(allCustomerInvoices);

        // 2. Unpaid & recent payment invoices for Step 2 settlement table
        const filtered: PendingInvoice[] = allCustomerInvoices.filter((inv) => {
          const isUnpaid = inv.status !== "Paid" && (inv.balance ?? 0) > 0;
          const hasLastPayment = latestCustomerPaymentDate
            ? (inv.payments || []).some((p) => p.paymentDate && p.paymentDate.split("T")[0] === latestCustomerPaymentDate)
            : false;

          return isUnpaid || hasLastPayment;
        });

        // Returned cheques show as their own red rows (taken out of their bill's balance)

        const withReturned = mergeReturnedCheques(filtered, returnedCheques) as PendingInvoice[];

        setPendingInvoices(withReturned);
        const map: Record<string, InvoiceSettlement> = {};
        withReturned.forEach((inv) => { map[inv.id] = { invoiceId: inv.id, selected: false, settleAmount: 0 }; });
        setSettlements(map);
      }
    } catch { toast.error("Failed to load invoices"); } finally { setLoadingInvoices(false); }
  }, [businessId]);

  useEffect(() => {
    if (selectedCustomerId) {
      fetchPendingInvoices(selectedCustomerId);
    } else {
      setPendingInvoices([]);
      setStatementInvoices([]);
      setSettlements({});
    }
  }, [selectedCustomerId, fetchPendingInvoices, customerReloadKey]);
  useEffect(() => { setSelectedAccountId(""); }, [paymentMethod]);

  // Recalculate totalAmount whenever goods items change
  useEffect(() => {
    if (paymentMethod === "goods") {
      const sum = goodsItems.reduce((acc, it) => acc + (it.totalValue || 0), 0);
      setTotalAmount(Math.round(sum * 100) / 100);
    }
  }, [goodsItems, paymentMethod]);

  const totalAllocated = Object.values(settlements).filter((s) => s.selected).reduce((sum, s) => sum + (s.settleAmount || 0), 0);
  const remaining = totalAmount - totalAllocated;
  const selectedCustomer = customers.find((c) => c.id === selectedCustomerId);
  const selectedBank = banks.find((b) => b.id === selectedBankId);

  const toggleInvoice = (invoiceId: string, invoice: PendingInvoice) => {
    setSettlements((prev) => {
      const nowSelected = !prev[invoiceId].selected;
      const alreadyAllocated = Object.values(prev).filter((s) => s.selected && s.invoiceId !== invoiceId).reduce((sum, s) => sum + s.settleAmount, 0);
      const autoAmount = nowSelected ? Math.min(invoice.balance, Math.max(0, totalAmount - alreadyAllocated)) : 0;
      return { ...prev, [invoiceId]: { ...prev[invoiceId], selected: nowSelected, settleAmount: autoAmount } };
    });
  };

  const updateSettleAmount = (invoiceId: string, value: number, max: number) =>
    setSettlements((prev) => ({ ...prev, [invoiceId]: { ...prev[invoiceId], settleAmount: Math.min(Math.max(0, value), max) } }));

  const resetForm = (keepCustomer = false) => {
    if (keepCustomer) setCustomerReloadKey((k) => k + 1); else setSelectedCustomerId(""); setPaymentMethod("cash"); setPaymentDate(new Date().toISOString().split("T")[0]);
    setTotalAmount(0); setNotes(""); setChequeNumber(""); setChequeDate(""); setSelectedBankId(""); setBranchCode(""); setSelectedAccountId("");
    setReceiptNumber(""); setReceiptBookId(undefined);
    setGoodsItems([]);
    setPendingInvoices([]); setSettlements({});
  };

  const isReceiptOptional = paymentMethod === "bank" || paymentMethod === "goods" || paidOnCustomerBill;
  const isReceiptRequired = !isReceiptOptional;

  const buildGoodsSummary = () => {
    return goodsItems
      .map((item) => {
        const parts = [
          item.invoiceNo ? `Bill: ${item.invoiceNo}` : null,
          item.manualInvoiceNo ? `Manual: ${item.manualInvoiceNo}` : null,
          item.isCustomerPurchased !== false ? "CustomerBilled" : "OtherAgencyStock",
        ].filter(Boolean).join(", ");
        const total = item.totalValue ?? (item.quantity * item.unitPrice);
        return `${item.quantity}x ${item.productName} (${item.returnType}${parts ? ` | ${parts}` : ""}) @ LKR ${total.toLocaleString()}`;
      })
      .join(" ; ");
  };

  const autoAllocateOldest = () => {
    if (totalAmount <= 0) {
      toast.error("Please enter or calculate an amount first");
      return;
    }
    let rem = totalAmount;
    const newSettlements: Record<string, InvoiceSettlement> = {};
    const sorted = [...pendingInvoices].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
    for (const inv of sorted) {
      if (rem <= 0) {
        newSettlements[inv.id] = { invoiceId: inv.id, selected: false, settleAmount: 0 };
      } else {
        const alloc = Math.min(inv.balance, rem);
        newSettlements[inv.id] = { invoiceId: inv.id, selected: true, settleAmount: alloc };
        rem -= alloc;
      }
    }
    setSettlements(newSettlements);
    toast.success(`Auto-allocated LKR ${(totalAmount - rem).toLocaleString()} across pending invoices`);
  };

  const validate = () => {
    if (!selectedCustomerId) { toast.error("Please select a customer"); return false; }
    if (isReceiptRequired && !receiptNumber.trim()) { toast.error("Please enter receipt number"); return false; }
    if (paymentMethod === "goods") {
      if (goodsItems.length === 0) {
        toast.error("Please add at least one goods/product item to settle this payment");
        return false;
      }
    }
    if (totalAmount <= 0) { toast.error("Please enter a valid amount"); return false; }
    if (paymentMethod === "cheque") {
      if (!chequeNumber.trim()) { toast.error("Please enter cheque number"); return false; }
      if (!chequeDate) { toast.error("Please enter cheque date"); return false; }
      if (!selectedBankId) { toast.error("Please select a bank"); return false; }
    }
    if ((paymentMethod === "cash" || paymentMethod === "bank") && !selectedAccountId) { toast.error("Please select an account"); return false; }
    if (Object.values(settlements).filter((s) => s.selected && s.settleAmount > 0).length === 0) { toast.error("Please select at least one invoice to settle"); return false; }
    if (totalAllocated > totalAmount) { toast.error("Allocated exceeds payment amount"); return false; }
    return true;
  };

  const handleSubmit = async () => {
    if (!validate()) return;
    setIsSubmitting(true);
    let successCount = 0, failCount = 0;
    const goodsSummaryStr = paymentMethod === "goods" ? buildGoodsSummary() : undefined;
    let isFirstGoodsInvoice = true;
    try {
      for (const s of Object.values(settlements).filter((s) => s.selected && s.settleAmount > 0)) {
        const res = await fetch("/api/payments", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...settlementTarget(s.invoiceId, pendingInvoices),
            customerId: selectedCustomerId,
            amount: s.settleAmount,
            date: paymentDate,
            method: paymentMethod,
            notes: notes || undefined,
            depositAccountId: paymentMethod !== "cheque" && paymentMethod !== "goods" ? selectedAccountId : null,
            chequeNo: paymentMethod === "cheque" ? chequeNumber : null,
            chequeDate: paymentMethod === "cheque" ? chequeDate : null,
            bankId: paymentMethod === "cheque" ? selectedBankId : null,
            branchCode: paymentMethod === "cheque" ? branchCode : null,
            receiptNumber: receiptNumber || undefined,
            receiptBookId: receiptBookId || undefined,
            performedByName: getUserBusinessContext()?.name ?? null,
            performedByEmail: getUserBusinessContext()?.email ?? null,
            goodsItems: paymentMethod === "goods" ? goodsItems : undefined,
            goodsSummary: goodsSummaryStr,
            isSecondaryGoodsSettlement: paymentMethod === "goods" && !isFirstGoodsInvoice,
          }),
        });
        if (res.ok) {
          successCount++;
          if (paymentMethod === "goods") isFirstGoodsInvoice = false;
        } else {
          failCount++;
        }
      }
      if (successCount > 0) { toast.success(`Payment recorded successfully!`); resetForm(true); invalidatePaymentCaches(); }
      if (failCount > 0) toast.error(`${failCount} payment(s) failed.`);
    } catch { toast.error("An unexpected error occurred"); } finally { setIsSubmitting(false); }
  };

  const methodLabel: Record<PaymentMethod, string> = {
    cash: "Cash",
    bank: "Bank Transfer",
    cheque: "Cheque",
    goods: "Goods Settlement",
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-100">
          <Store className="h-5 w-5 text-emerald-600" />
        </div>
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Payment Entry</h1>
          <p className="text-muted-foreground text-sm">Record a customer payment and settle pending invoices</p>
        </div>
      </div>

      {/* Step 1 */}
      <Card>
        <CardHeader className="pb-3">
          <StepBadge step={1} label="Payment Details" />
          <CardDescription>Select customer, payment method, and enter payment information</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-2 sm:col-span-2 lg:col-span-1">
              <Label>Customer *</Label>
              <Popover open={customerOpen} onOpenChange={setCustomerOpen}>
                <PopoverTrigger asChild>
                  <Button variant="outline" role="combobox" className="w-full justify-between font-normal" disabled={loadingCustomers || !businessId}>
                    {loadingCustomers || !businessId ? <span className="flex items-center gap-2 text-muted-foreground"><Loader2 className="h-3 w-3 animate-spin" />Loading…</span>
                      : selectedCustomer ? <span className="truncate">{selectedCustomer.name}</span>
                      : <span className="text-muted-foreground">Select customer…</span>}
                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="p-0" style={{ width: "var(--radix-popover-trigger-width)" }}>
                  <Command>
                    <CommandInput placeholder="Search customers…" />
                    <CommandList>
                      <CommandEmpty>No customers with pending invoices.</CommandEmpty>
                      <CommandGroup>
                        {customers.map((c) => (
                          <CommandItem key={c.id} value={c.name} onSelect={() => { setSelectedCustomerId(c.id); setCustomerOpen(false); }}>
                            <Check className={cn("mr-2 h-4 w-4", selectedCustomerId === c.id ? "opacity-100" : "opacity-0")} />
                            <span className="font-medium">{c.name}</span>
                          </CommandItem>
                        ))}
                      </CommandGroup>
                    </CommandList>
                  </Command>
                </PopoverContent>
              </Popover>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>
                  Receipt Number {isReceiptRequired ? <span className="text-red-500">*</span> : <span className="text-muted-foreground font-normal text-xs">(Optional)</span>}
                </Label>
                <div className="flex items-center space-x-1.5 cursor-pointer">
                  <Checkbox
                    id="paidOnCustomerBill"
                    checked={paidOnCustomerBill}
                    onCheckedChange={(c) => setPaidOnCustomerBill(!!c)}
                  />
                  <label htmlFor="paidOnCustomerBill" className="text-xs text-muted-foreground cursor-pointer font-medium hover:text-foreground">
                    Paid on Customer Bill
                  </label>
                </div>
              </div>
              <ReceiptNumberInput
                value={receiptNumber}
                onChange={(val, bookId) => {
                  setReceiptNumber(val);
                  setReceiptBookId(bookId);
                }}
                businessId={businessId || undefined}
                required={isReceiptRequired}
                hideLabel={true}
                placeholder={isReceiptOptional ? "Optional (No paper receipt)" : "e.g. 1001"}
              />
            </div>

            <div className="space-y-2">
              <Label>Payment Method *</Label>
              <Select value={paymentMethod} onValueChange={(v) => setPaymentMethod(v as PaymentMethod)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="cash">Cash</SelectItem>
                  <SelectItem value="bank">Bank Transfer</SelectItem>
                  <SelectItem value="cheque">Cheque</SelectItem>
                  <SelectItem value="goods">Goods / Products Exchange</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Payment Date *</Label>
              <Input type="date" value={paymentDate} onChange={(e) => setPaymentDate(e.target.value)} />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>{methodLabel[paymentMethod]} Amount *</Label>
                {paymentMethod === "goods" && (
                  <Badge variant="outline" className="text-[10px] bg-emerald-50 text-emerald-700 border-emerald-200">
                    Auto-computed from items
                  </Badge>
                )}
              </div>
              <Input
                type="number"
                min="0"
                step="0.01"
                placeholder="0.00"
                value={totalAmount || ""}
                readOnly={paymentMethod === "goods"}
                onChange={(e) => setTotalAmount(parseFloat(e.target.value) || 0)}
                className={cn(paymentMethod === "goods" && "bg-emerald-50/40 cursor-not-allowed font-semibold")}
              />
            </div>

            {paymentMethod === "cheque" && (
              <>
                <div className="space-y-2"><Label>Cheque Number *</Label><Input placeholder="e.g. 000123" value={chequeNumber} onChange={(e) => setChequeNumber(e.target.value)} /></div>
                <div className="space-y-2"><Label>Cheque Date *</Label><Input type="date" value={chequeDate} onChange={(e) => setChequeDate(e.target.value)} /></div>
                <div className="space-y-2">
                  <Label>Bank *</Label>
                  <Popover open={bankOpen} onOpenChange={setBankOpen}>
                    <PopoverTrigger asChild>
                      <Button variant="outline" role="combobox" className="w-full justify-between font-normal" disabled={loadingBanks}>
                        {loadingBanks ? <span className="flex items-center gap-2 text-muted-foreground"><Loader2 className="h-3 w-3 animate-spin" />Loading…</span>
                          : selectedBank ? <span className="truncate">{selectedBank.bank_code} – {selectedBank.bank_name}</span>
                          : <span className="text-muted-foreground">Select bank…</span>}
                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="p-0" style={{ width: "var(--radix-popover-trigger-width)" }}>
                      <Command><CommandInput placeholder="Search banks…" /><CommandList><CommandEmpty>No banks found.</CommandEmpty>
                        <CommandGroup>
                          {banks.map((b) => (
                            <CommandItem key={b.id} value={`${b.bank_code} ${b.bank_name}`} onSelect={() => { setSelectedBankId(b.id); setBankOpen(false); }}>
                              <Check className={cn("mr-2 h-4 w-4", selectedBankId === b.id ? "opacity-100" : "opacity-0")} />
                              <div><div className="font-medium">{b.bank_code}</div><div className="text-xs text-muted-foreground">{b.bank_name}</div></div>
                            </CommandItem>
                          ))}
                        </CommandGroup>
                      </CommandList></Command>
                    </PopoverContent>
                  </Popover>
                </div>
                <div className="space-y-2">
                  <Label>Branch Code</Label>
                  <Input placeholder="e.g. 056" value={branchCode} onChange={(e) => setBranchCode(e.target.value)} />
                </div>
              </>
            )}

            {(paymentMethod === "cash" || paymentMethod === "bank") && (
              <div className="space-y-2">
                <Label>{paymentMethod === "cash" ? "Cash Account" : "Bank Account"} *</Label>
                <Select value={selectedAccountId} onValueChange={setSelectedAccountId} disabled={loadingAccounts}>
                  <SelectTrigger>
                    {loadingAccounts ? <span className="flex items-center gap-2 text-muted-foreground"><Loader2 className="h-3 w-3 animate-spin" />Loading…</span> : <SelectValue placeholder="Select account…" />}
                  </SelectTrigger>
                  <SelectContent>
                    {availableAccounts.length === 0 ? <SelectItem value="none" disabled>No accounts available</SelectItem>
                      : availableAccounts.map((acc) => <SelectItem key={acc.id} value={acc.id}>{acc.account_name}{acc.account_number ? ` — ${acc.account_number}` : ""}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="space-y-2 sm:col-span-2 lg:col-span-3">
              <Label>Notes (optional)</Label>
              <Input placeholder="Any additional notes…" value={notes} onChange={(e) => setNotes(e.target.value)} />
            </div>
          </div>

          {/* Goods / Products Settlement Section */}
          {paymentMethod === "goods" && (
            <div className="mt-6 pt-6 border-t border-emerald-100">
              <GoodsSettlementSection
                agencyName="Retail"
                businessId={businessId || BUSINESS_IDS.CHAMPIKA_RETAIL}
                selectedCustomerId={selectedCustomerId}
                goodsItems={goodsItems}
                setGoodsItems={setGoodsItems}
                formatCurrency={formatCurrency}
              />
            </div>
          )}
        </CardContent>
      </Card>

      {/* Step 2 */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <StepBadge step={2} label="Pending Invoices" />
              <CardDescription className="mt-1">
                {selectedCustomerId
                  ? `Select invoices to settle (${pendingInvoices.length} outstanding)`
                  : "Select a customer above to load their pending invoices"}
              </CardDescription>
            </div>
            {selectedCustomerId && pendingInvoices.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={autoAllocateOldest}
                  title="Auto-allocate payment to oldest pending invoices"
                  className="text-xs bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100"
                >
                  <Zap className="w-3.5 h-3.5 mr-1 text-emerald-600" /> Auto-Allocate
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    downloadCustomerStatement(
                      selectedCustomer?.name || "Customer",
                      statementInvoices.length > 0 ? statementInvoices : pendingInvoices,
                      "CHAMPIKA RETAIL"
                    )
                  }
                  title="Download Single Customer Outstanding PDF Statement"
                  className="text-xs text-emerald-700 border-emerald-200 hover:bg-emerald-50"
                >
                  <Download className="w-3.5 h-3.5 mr-1 text-emerald-600" /> PDF Statement
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    printCustomerStatement(
                      selectedCustomer?.name || "Customer",
                      statementInvoices.length > 0 ? statementInvoices : pendingInvoices,
                      "CHAMPIKA RETAIL"
                    )
                  }
                  title="Print Single Customer Outstanding Statement"
                  className="text-xs"
                >
                  <Printer className="w-3.5 h-3.5 mr-1 text-gray-600" /> Print
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    shareCustomerStatement(
                      selectedCustomer?.name || "Customer",
                      statementInvoices.length > 0 ? statementInvoices : pendingInvoices,
                      "CHAMPIKA RETAIL"
                    )
                  }
                  title="Share Outstanding Statement via WhatsApp / Link"
                  className="text-xs text-green-700 border-green-200 hover:bg-green-50"
                >
                  <Share2 className="w-3.5 h-3.5 mr-1 text-green-600" /> Share
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setIsCustomStatementOpen(true)}
                  title="Customize Statement Tables, Cheques, Goods & Options"
                  className="text-xs bg-emerald-50 text-emerald-700 border-emerald-300 hover:bg-emerald-100 font-medium shadow-sm"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 mr-1 text-emerald-600" /> Customize Report
                </Button>
              </div>
            )}
          </div>
        </CardHeader>
        <CardContent>
          {!selectedCustomerId ? (
            <div className="flex flex-col items-center justify-center py-12 text-muted-foreground gap-3">
              <AlertCircle className="h-8 w-8 opacity-40" />
              <p className="text-sm">No customer selected</p>
            </div>
          ) : loadingInvoices ? (
            <div className="flex justify-center items-center py-16">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
          ) : pendingInvoices.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-muted-foreground gap-3">
              <ReceiptText className="h-8 w-8 opacity-40" />
              <p className="text-sm">No pending invoices for this customer</p>
            </div>
          ) : (
            <>
              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-10"></TableHead>
                      <TableHead>Invoice No</TableHead>
                      <TableHead>Date</TableHead>
                      <TableHead className="text-center">Age (Days)</TableHead>
                      <TableHead className="text-right">Total</TableHead>
                      <TableHead className="text-right">Paid</TableHead>
                      <TableHead className="text-right">Balance</TableHead>
                      <TableHead className="text-center">History</TableHead>
                      <TableHead className="text-right w-40">Settle Amount</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {pendingInvoices.map((inv) => {
                      const s = settlements[inv.id];
                      const isSelected = s?.selected ?? false;
                      const ageDays = getInvoiceAgeDays(inv.date);
                      const paymentCount = inv.payments?.length || 0;

                      return (
                        <TableRow key={inv.id} className={cn(isReturnedChequeRow(inv) && RETURNED_ROW_CLASS, isSelected && "bg-emerald-50/40")}>
                          <TableCell>
                            <Checkbox
                              checked={isSelected}
                              onCheckedChange={() => toggleInvoice(inv.id, inv)}
                              className="data-[state=checked]:bg-emerald-600 data-[state=checked]:border-emerald-600"
                            />
                          </TableCell>
                          <TableCell className="font-medium font-mono text-sm">
                            {isReturnedChequeRow(inv) ? (
                              <ReturnedChequeCell row={inv} onChanged={() => fetchPendingInvoices(selectedCustomerId)} />
                            ) : (
                              inv.invoiceNo
                            )}
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                            {inv.date ? new Date(inv.date).toLocaleDateString() : "—"}
                          </TableCell>
                          <TableCell className="text-center">
                            {renderAgeBadge(ageDays)}
                          </TableCell>
                          <TableCell className="text-right font-medium">
                            {formatCurrency(inv.totalAmount)}
                          </TableCell>
                          <TableCell className="text-right text-muted-foreground">
                            {formatCurrency(inv.paidAmount)}
                          </TableCell>
                          <TableCell className="text-right font-semibold">
                            {inv.balance <= 0 ? (
                              <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-300 font-semibold gap-1 inline-flex items-center">
                                <Check className="w-3.5 h-3.5 text-emerald-600" /> PAID
                              </Badge>
                            ) : (
                              <span className="text-orange-600">{formatCurrency(inv.balance)}</span>
                            )}
                          </TableCell>
                          <TableCell className="text-center">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setHistoryModalInvoice(inv)}
                              className="h-7 px-2 text-xs text-emerald-600 hover:text-emerald-800 hover:bg-emerald-100/50 gap-1"
                              title="View Payment History"
                            >
                              <History className="w-3.5 h-3.5" />
                              {paymentCount > 0 ? (
                                <span className="font-semibold text-emerald-700">{paymentCount}</span>
                              ) : (
                                <span>0</span>
                              )}
                            </Button>
                          </TableCell>
                          <TableCell className="text-right">
                            <Input
                              type="number"
                              min="0"
                              step="0.01"
                              max={inv.balance}
                              disabled={!isSelected}
                              value={s?.settleAmount || ""}
                              onChange={(e) =>
                                updateSettleAmount(inv.id, parseFloat(e.target.value) || 0, inv.balance)
                              }
                              className="w-36 text-right ml-auto"
                              placeholder="0.00"
                            />
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>

              {/* Mobile Card List */}
              <div className="md:hidden space-y-3">
                {pendingInvoices.map((inv) => {
                  const s = settlements[inv.id];
                  const isSelected = s?.selected ?? false;
                  const ageDays = getInvoiceAgeDays(inv.date);
                  const paymentCount = inv.payments?.length || 0;

                  return (
                    <div
                      key={inv.id}
                      className={cn(
                        "border rounded-lg p-4 space-y-3",
                        isSelected ? "border-emerald-400 bg-emerald-50" : isReturnedChequeRow(inv) ? "border-red-300 bg-red-50/70" : "bg-card"
                      )}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <Checkbox
                            checked={isSelected}
                            onCheckedChange={() => toggleInvoice(inv.id, inv)}
                            className="data-[state=checked]:bg-emerald-600 data-[state=checked]:border-emerald-600"
                          />
                          <div>
                            <div className="flex items-center gap-2">
                              {isReturnedChequeRow(inv) ? (
                                <ReturnedChequeCell row={inv} onChanged={() => fetchPendingInvoices(selectedCustomerId)} />
                              ) : (
                                <span className="font-semibold font-mono text-sm">{inv.invoiceNo}</span>
                              )}
                              {renderAgeBadge(ageDays)}
                            </div>
                            <p className="text-xs text-muted-foreground">
                              {inv.date ? new Date(inv.date).toLocaleDateString() : "—"}
                            </p>
                          </div>
                        </div>
                        {inv.balance <= 0 ? (
                          <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-300 font-semibold gap-1 inline-flex items-center text-xs">
                            <Check className="w-3.5 h-3.5 text-emerald-600" /> PAID
                          </Badge>
                        ) : (
                          <span className="font-bold text-orange-600 text-sm">
                            {formatCurrency(inv.balance)}
                          </span>
                        )}
                      </div>

                      <div className="grid grid-cols-2 gap-1 text-xs border-t pt-2">
                        <span className="text-muted-foreground">Total:</span>
                        <span className="text-right">{formatCurrency(inv.totalAmount)}</span>
                        <span className="text-muted-foreground">Paid:</span>
                        <span className="text-right flex items-center justify-end gap-1">
                          {formatCurrency(inv.paidAmount)}
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            onClick={() => setHistoryModalInvoice(inv)}
                            className="h-5 w-5 p-0 text-emerald-600"
                            title="History"
                          >
                            <History className="w-3 h-3" />
                          </Button>
                        </span>
                      </div>

                      {isSelected && (
                        <div className="space-y-1">
                          <Label className="text-xs">Settle Amount</Label>
                          <Input
                            type="number"
                            min="0"
                            step="0.01"
                            max={inv.balance}
                            value={s?.settleAmount || ""}
                            onChange={(e) =>
                              updateSettleAmount(inv.id, parseFloat(e.target.value) || 0, inv.balance)
                            }
                            placeholder="0.00"
                            className="text-right"
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Step 3 */}
      {selectedCustomerId && totalAmount > 0 && (
        <Card className={cn("border-2", remaining < 0 ? "border-destructive/50 bg-destructive/5" : remaining === 0 ? "border-green-500/50 bg-green-50/50" : "border-emerald-200")}>
          <CardHeader className="pb-3"><StepBadge step={3} label="Summary & Submit" /></CardHeader>
          <CardContent>
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex flex-wrap gap-6">
                <div className="space-y-0.5"><p className="text-xs text-muted-foreground uppercase tracking-wide">{methodLabel[paymentMethod]} Amount</p><p className="text-xl font-bold">{formatCurrency(totalAmount)}</p></div>
                <div className="space-y-0.5"><p className="text-xs text-muted-foreground uppercase tracking-wide">Allocated</p><p className="text-xl font-bold text-emerald-600">{formatCurrency(totalAllocated)}</p></div>
                <div className="space-y-0.5"><p className="text-xs text-muted-foreground uppercase tracking-wide">Remaining</p>
                  <p className={cn("text-xl font-bold", remaining < 0 ? "text-destructive" : remaining === 0 ? "text-green-600" : "text-muted-foreground")}>{formatCurrency(remaining)}</p>
                </div>
              </div>
              <div className="flex gap-2 w-full sm:w-auto">
                <Button variant="outline" onClick={() => resetForm()} disabled={isSubmitting} className="flex-1 sm:flex-none">Clear</Button>
                <Button onClick={handleSubmit} disabled={isSubmitting || remaining < 0 || Object.values(settlements).filter((s) => s.selected && s.settleAmount > 0).length === 0} className="flex-1 sm:flex-none gap-2 bg-emerald-600 hover:bg-emerald-700">
                  {isSubmitting ? <><Loader2 className="h-4 w-4 animate-spin" />Saving…</> : <><BanknoteIcon className="h-4 w-4" />Settle Invoices</>}
                </Button>
              </div>
            </div>
            {remaining < 0 && <p className="mt-3 text-sm text-destructive flex items-center gap-1"><AlertCircle className="h-4 w-4" />Allocated amount exceeds payment amount.</p>}
            {remaining > 0 && totalAllocated > 0 && (
              <div className="mt-3 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5">
                <AlertCircle className="h-4 w-4 text-blue-600 shrink-0" />
                <p className="text-sm text-blue-700"><span className="font-semibold">{formatCurrency(remaining)}</span> will not be applied. Adjust settle amounts or select more invoices.</p>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* ── Payment History Dialog Modal ── */}
      <Dialog
        open={!!historyModalInvoice}
        onOpenChange={(open) => !open && setHistoryModalInvoice(null)}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-emerald-900">
              <History className="w-5 h-5 text-emerald-600" />
              Payment History — {historyModalInvoice?.invoiceNo}
            </DialogTitle>
            <DialogDescription>
              Customer: <span className="font-semibold text-foreground">{selectedCustomer?.name}</span>
            </DialogDescription>
          </DialogHeader>

          {historyModalInvoice && (
            <div className="space-y-4 pt-2">
              <div className="grid grid-cols-3 gap-2 p-3 bg-emerald-50/50 border border-emerald-100 rounded-lg text-xs">
                <div>
                  <p className="text-muted-foreground">Invoice Total</p>
                  <p className="font-semibold text-sm">{formatCurrency(historyModalInvoice.totalAmount)}</p>
                </div>
                <div>
                  <p className="text-muted-foreground">Total Paid</p>
                  <p className="font-semibold text-sm text-green-700">{formatCurrency(historyModalInvoice.paidAmount)}</p>
                </div>
                <div>
                  <p className="text-muted-foreground">Balance Due</p>
                  <p className="font-semibold text-sm text-orange-600">{formatCurrency(historyModalInvoice.balance)}</p>
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                  Previous Payments ({historyModalInvoice.payments?.length || 0})
                </p>
                {!historyModalInvoice.payments || historyModalInvoice.payments.length === 0 ? (
                  <div className="py-6 text-center text-xs text-muted-foreground border rounded-md bg-muted/20">
                    No previous partial payments recorded for this invoice yet.
                  </div>
                ) : (
                  <div className="border rounded-md divide-y max-h-60 overflow-y-auto">
                    {historyModalInvoice.payments.map((p, idx) => {
                      const isReturned = p.chequeStatus && ["returned", "bounced"].includes(p.chequeStatus.toLowerCase());
                      return (
                        <div key={p.id || idx} className={cn("p-2.5 text-xs flex items-center justify-between hover:bg-slate-50", isReturned && "bg-red-50/60 border-l-2 border-l-red-500")}>
                          <div>
                            <p className="font-medium">
                              {p.paymentDate ? new Date(p.paymentDate).toLocaleDateString("en-GB") : "—"}
                            </p>
                            <p className="text-muted-foreground text-[11px] mt-0.5 flex flex-wrap items-center gap-1">
                              Method:{" "}
                              {p.method === "goods" ? (
                                <span className="font-semibold text-amber-800 bg-amber-100 border border-amber-300 px-1.5 py-0.5 rounded text-[10px]">
                                  Goods Settlement
                                </span>
                              ) : (
                                <span className="capitalize font-semibold text-slate-700">{p.method}</span>
                              )}
                              {(p.receiptNumber || p.receipt_number) && (
                                <span className="font-bold font-mono text-purple-800 bg-purple-100 border border-purple-200 px-1.5 py-0.5 rounded text-[10px]">
                                  Receipt #{p.receiptNumber || p.receipt_number}
                                </span>
                              )}
                              {p.chequeNo && ` (Cheque #${p.chequeNo})`}
                              {p.chequeStatus && (
                                <span className={cn("ml-1 font-semibold", isReturned ? "text-red-700 bg-red-100 px-1.5 py-0.5 rounded border border-red-200" : "text-slate-600")}>
                                  • Status: {p.chequeStatus}{isReturned ? (p.returnSettled ? " [RETURNED - PAID]" : " [CHEQUE RETURNED]") : ""}
                                </span>
                              )}
                            </p>
                            {p.goodsSummary && (
                              <div className="mt-1 text-[11px] text-amber-900 bg-amber-50/80 border border-amber-200 rounded px-2 py-1">
                                <span className="font-semibold text-amber-800">Exchange Items: </span>
                                {p.goodsSummary}
                              </div>
                            )}
                          </div>
                          <span className={cn("font-bold text-sm", isReturned ? "text-red-600 line-through" : "text-green-700")}>
                            {formatCurrency(p.amount)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <CustomStatementDialog
        open={isCustomStatementOpen}
        onOpenChange={setIsCustomStatementOpen}
        customerName={selectedCustomer?.name || "Customer"}
        invoices={statementInvoices.length > 0 ? statementInvoices : pendingInvoices}
        companyName="CHAMPIKA RETAIL"
        themeColor="emerald"
      />
    </div>
  );
}

