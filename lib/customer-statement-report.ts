// lib/customer-statement-report.ts
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { toast } from "sonner";

export interface InvoicePaymentRecord {
  id?: string;
  paymentDate: string;
  chequeDate?: string | null;
  amount: number;
  method: string;
  receiptNumber?: string | null;
  receipt_number?: string | null;
  chequeNo?: string | null;
  chequeStatus?: string | null;
  bankName?: string | null;
  bankCode?: string | null;
  goodsSummary?: string | null;
  notes?: string | null;
  /** Returned cheque payback tracking (see lib/returned-cheques.ts) */
  returnFee?: number;
  returnFeePaid?: number;
  returnRecovered?: number;
  returnSettled?: boolean;
  /** This payment is a returned-cheque bank fee (not part of the invoice) */
  isReturnFee?: boolean;
  /** Returned cheque (payment id) that this payment paid back */
  recoversPaymentId?: string | null;
}

/** Payback fields for an InvoicePaymentRecord, from a /api/payments row. */
export const returnedChequeFields = (p: any): Partial<InvoicePaymentRecord> => ({
  returnFee: Number(p?.return_fee || 0),
  returnFeePaid: Number(p?.return_fee_paid || 0),
  returnRecovered: Number(p?.return_recovered || 0),
  returnSettled: Boolean(p?.return_settled_at),
  isReturnFee: Boolean(p?.is_return_fee),
  recoversPaymentId: p?.recovers_payment_id || null,
  // payments has no notes column — label payback rows for the history view
  ...(p?.is_return_fee
    ? { notes: "Returned cheque bank fee" }
    : p?.recovers_payment_id
    ? { notes: "Returned cheque paid back" }
    : {}),
});

export interface StatementInvoice {
  id: string;
  invoiceNo: string;
  manualInvoiceNo?: string;
  date: string;
  totalAmount: number;
  paidAmount: number;
  balance: number;
  status?: string;
  payments?: InvoicePaymentRecord[];
}

export interface StatementReportOptions {
  includeInvoices?: boolean;
  includePaymentSubRows?: boolean;
  includeGoodsSoldToCustomer?: boolean;
  includeOtherGoodsStock?: boolean;
  includePendingCheques?: boolean;
  includeReturnedCheques?: boolean;
  /** Also list returned cheques the customer has fully paid back */
  includeSettledReturnedCheques?: boolean;
  includeClearedCheques?: boolean;
  customTitle?: string;
  customNote?: string;
}

export const DEFAULT_STATEMENT_OPTIONS: StatementReportOptions = {
  includeInvoices: true,
  includePaymentSubRows: true,
  includeGoodsSoldToCustomer: true,
  includeOtherGoodsStock: true,
  includePendingCheques: false,
  includeReturnedCheques: true,
  includeSettledReturnedCheques: false,
  includeClearedCheques: false,
};

/** Local calendar-day key (YYYY-MM-DD) for comparing cheque dates against today. */
export const toDayKey = (value?: string | null): string => {
  if (!value) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const d = new Date(value);
  if (isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const todayKey = () => toDayKey(new Date().toISOString());

/** Pending cheques are shown only when dated today or later (past-dated ones are hidden). */
export const isTodayOrUpcoming =(dayKey: string) => !dayKey || dayKey >= todayKey();

const fmt = (amount: number) =>
  amount.toLocaleString("en-LK", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const COLOR = {
  headerBg: [30, 58, 138] as [number, number, number], // Blue-900
  headerText: [255, 255, 255] as [number, number, number],
  custBg: [241, 245, 249] as [number, number, number],
  custText: [15, 23, 42] as [number, number, number],
  overdueHigh: [254, 249, 195] as [number, number, number],
  overdueText: [161, 98, 7] as [number, number, number],
  overdueXHigh: [254, 226, 226] as [number, number, number],
  overdueXText: [185, 28, 28] as [number, number, number],
  paidBg: [240, 253, 244] as [number, number, number], // Emerald-50 light green
  paidText: [22, 101, 52] as [number, number, number], // Emerald-800 dark green
  paymentSubRowBg: [248, 250, 252] as [number, number, number],
  paymentSubRowText: [71, 85, 105] as [number, number, number],
  grandBg: [254, 243, 199] as [number, number, number],
  grandText: [146, 64, 14] as [number, number, number],
  divider: [226, 232, 240] as [number, number, number],
  titleBlue: [30, 58, 138] as [number, number, number],
  bodyText: [51, 65, 85] as [number, number, number],
  mutedText: [100, 116, 139] as [number, number, number],
};

const M = 15;
const START_Y = 56;

export function filterStatementInvoices(rawInvoices: StatementInvoice[]): StatementInvoice[] {
  if (!rawInvoices || rawInvoices.length === 0) return [];

  // Find the latest payment date across all payments in rawInvoices
  let latestPaymentDate: string | null = null;
  rawInvoices.forEach((inv) => {
    (inv.payments || []).forEach((p) => {
      if (p.paymentDate) {
        const dStr = p.paymentDate.split("T")[0];
        if (!latestPaymentDate || dStr > latestPaymentDate) {
          latestPaymentDate = dStr;
        }
      }
    });
  });

  // An invoice is included if:
  // - It has an active balance > 0 (UNPAID or PARTIAL)
  // - OR it received a payment on the latest payment date (last payment invoice), even if balance === 0 / PAID
  return rawInvoices.filter((inv) => {
    const isOutstanding = inv.balance > 0 && inv.status?.toUpperCase() !== "PAID";
    let isLastPaymentInvoice = false;

    if (latestPaymentDate && inv.payments && inv.payments.length > 0) {
      // A returned-cheque payback doesn't bring a paid bill back — that cheque is shown
      // in the Return Cheques table instead
      isLastPaymentInvoice = inv.payments.some(
        (p) => p.paymentDate && p.paymentDate.split("T")[0] === latestPaymentDate && !p.recoversPaymentId
      );
    }

    return isOutstanding || isLastPaymentInvoice;
  });
}

const isReturnedStatus = (s?: string | null) =>
  ["RETURNED", "BOUNCED"].includes(String(s || "").toUpperCase());

/** Payments that paid back returned cheques, keyed by the returned cheque's payment id */
export function paybacksByReturnedCheque(rawInvoices: StatementInvoice[]): Map<string, InvoicePaymentRecord[]> {
  const map = new Map<string, InvoicePaymentRecord[]>();
  (rawInvoices || []).forEach((inv) =>
    (inv.payments || []).forEach((p) => {
      if (!p.recoversPaymentId) return;
      if (!map.has(p.recoversPaymentId)) map.set(p.recoversPaymentId, []);
      map.get(p.recoversPaymentId)!.push(p);
    })
  );
  map.forEach((list) => list.sort((a, b) => String(a.paymentDate).localeCompare(String(b.paymentDate))));
  return map;
}

/** Cheque number (without branch), amount and bank fee for each returned-cheque payment id */
function returnedChequeInfoById(rawInvoices: StatementInvoice[]): Map<string, { no: string; amount: number; fee: number }> {
  const map = new Map<string, { no: string; amount: number; fee: number }>();
  (rawInvoices || []).forEach((inv) =>
    (inv.payments || []).forEach((p) => {
      if (!p.id || !isReturnedStatus(p.chequeStatus)) return;
      const no = (p.chequeNo || "").replace(/\s*\(Branch:[^)]*\)\s*$/, "").trim();
      map.set(p.id, { no, amount: Number(p.amount) || 0, fee: Number(p.returnFee) || 0 });
    })
  );
  return map;
}

export interface ReturnedChequeSettlement {
  /** Per returned-cheque payment: how much the customer has paid back and what is still owed */
  byPayment: Map<InvoicePaymentRecord, { paid: number; balance: number }>;
  /** Per invoice id: part of the invoice balance that is really unsettled returned cheques */
  returnedDueByInvoice: Map<string, number>;
}

/**
 * A returned cheque is reversed off its invoice, so the invoice balance goes back up.
 * Cheque part still owed = min(cheque amount − paid back on its own row, what is left of
 * the invoice balance) — so paying the invoice any other way also settles it (oldest
 * first). The bank fee (if any) is owed on top and is not part of the invoice balance.
 * Same rule as lib/returned-cheques.ts on the server.
 */
export function computeReturnedChequeSettlement(rawInvoices: StatementInvoice[]): ReturnedChequeSettlement {
  const byPayment = new Map<InvoicePaymentRecord, { paid: number; balance: number }>();
  const returnedDueByInvoice = new Map<string, number>();

  (rawInvoices || []).forEach((inv) => {
    // Newest takes the remaining invoice balance first → oldest counts as paid back first
    const returned = (inv.payments || [])
      .filter((p) => isReturnedStatus(p.chequeStatus))
      .sort((a, b) =>
        toDayKey(b.chequeDate || b.paymentDate).localeCompare(toDayKey(a.chequeDate || a.paymentDate))
      );
    if (returned.length === 0) return;

    let pool = inv.status?.toUpperCase() === "PAID" ? 0 : Math.max(0, Number(inv.balance) || 0);
    let chequeOwedTotal = 0;

    returned.forEach((p) => {
      const amt = Number(p.amount) || 0;
      const fee = Number(p.returnFee) || 0;
      const chequeOwed = p.returnSettled ? 0 : Math.max(0, Math.min(amt - (Number(p.returnRecovered) || 0), pool));
      pool -= chequeOwed;
      chequeOwedTotal += chequeOwed;
      const feeOwed = p.returnSettled ? 0 : Math.max(0, fee - (Number(p.returnFeePaid) || 0));
      byPayment.set(p, { paid: amt + fee - chequeOwed - feeOwed, balance: chequeOwed + feeOwed });
    });
    returnedDueByInvoice.set(inv.id, chequeOwedTotal);
  });

  return { byPayment, returnedDueByInvoice };
}

/**
 * Statement bills with the returned-cheque part of each balance taken out — that part
 * is shown in the "Return Cheques" section instead. Bills whose whole balance is
 * returned cheques are left out of the bill list.
 */
function billsExcludingReturnedCheques(
  rawInvoices: StatementInvoice[],
  settlement: ReturnedChequeSettlement
): StatementInvoice[] {
  return filterStatementInvoices(rawInvoices).flatMap((inv) => {
    const returnedDue = settlement.returnedDueByInvoice.get(inv.id) || 0;
    if (returnedDue <= 0) return [inv];
    const balance = Math.max(0, inv.balance - returnedDue);
    if (balance <= 0.009) return [];
    return [{ ...inv, balance, paidAmount: inv.totalAmount - balance }];
  });
}

function parseCompanyAndAgency(companyName: string = "CHAMPIKA HARDWARE") {
  const mainTitle = "CHAMPIKA HARDWARE";
  let subAgency = "";

  const cUpper = (companyName || "").toUpperCase();
  if (cUpper.includes("SIERRA")) {
    subAgency = "Sierra Agency";
  } else if (cUpper.includes("DISTRIBUTION")) {
    subAgency = "Distribution Division";
  } else if (cUpper.includes("ORANGE")) {
    subAgency = "Orange Agency";
  } else if (cUpper.includes("WIREMAN")) {
    subAgency = "Wireman Agency";
  } else if (cUpper.includes("RETAIL")) {
    subAgency = "Retail Division";
  } else if (cUpper.includes("HARDWARE")) {
    subAgency = "";
  } else if (companyName) {
    subAgency = companyName;
  }

  return { mainTitle, subAgency };
}

export function buildDoc(
  customerName: string,
  rawInvoices: StatementInvoice[],
  companyName: string = "CHAMPIKA HARDWARE",
  options?: StatementReportOptions
): jsPDF {
  const opts = { ...DEFAULT_STATEMENT_OPTIONS, ...(options || {}) };
  const settlement = computeReturnedChequeSettlement(rawInvoices);
  const invoices = billsExcludingReturnedCheques(rawInvoices, settlement);
  const returnedInfo = returnedChequeInfoById(rawInvoices);
  const paybacks = paybacksByReturnedCheque(rawInvoices);
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const today = new Date();

  const showInvoices = opts.includeInvoices !== false;
  const showSubRows = opts.includePaymentSubRows !== false;
  const showSoldGoods = opts.includeGoodsSoldToCustomer !== false;
  const showOtherGoods = opts.includeOtherGoodsStock !== false;
  const showPendingCheques = Boolean(opts.includePendingCheques);
  const showReturnedCheques = opts.includeReturnedCheques !== false;
  const showClearedCheques = Boolean(opts.includeClearedCheques);

  // ── 1. Header & Title ──────────────────────────────────────────────────────
  const { mainTitle, subAgency } = parseCompanyAndAgency(companyName);
  const statementTitle = opts.customTitle || "CUSTOMER OUTSTANDING STATEMENT";

  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.setTextColor(...COLOR.titleBlue);
  doc.text(mainTitle, M, 16);

  let cardY = 32;
  if (subAgency) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    doc.setTextColor(100, 116, 139); // Muted slate gray
    doc.text(`(${subAgency})`, M, 21);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(220, 38, 38);
    doc.text(statementTitle, M, 27);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(...COLOR.mutedText);
    doc.text(`Generated: ${today.toLocaleDateString("en-GB")}, ${today.toLocaleTimeString()}`, M, 32);

    cardY = 36;
  } else {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(220, 38, 38);
    doc.text(statementTitle, M, 23);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(...COLOR.mutedText);
    doc.text(`Generated: ${today.toLocaleDateString("en-GB")}, ${today.toLocaleTimeString()}`, M, 28);
  }

  // ── 2. Customer Info Card Box ──────────────────────────────────────────────
  doc.setFillColor(...COLOR.custBg);
  doc.roundedRect(M, cardY, pageWidth - M * 2, 16, 1.5, 1.5, "F");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(...COLOR.custText);
  doc.text(`Customer: ${customerName}`, M + 4, cardY + 6);

  const totalOutstanding = invoices.reduce((sum, inv) => sum + inv.balance, 0);
  const totalInvoiced = invoices.reduce((sum, inv) => sum + inv.totalAmount, 0);
  const totalPaid = invoices.reduce((sum, inv) => sum + inv.paidAmount, 0);
  const activeUnpaidCount = invoices.filter((inv) => inv.balance > 0).length;
  let totalReturnedDue = 0;
  settlement.byPayment.forEach((v) => (totalReturnedDue += v.balance));
  const grandTotalDue = totalOutstanding + totalReturnedDue;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(220, 38, 38);
  doc.text(`Total Due: LKR ${fmt(grandTotalDue)}`, pageWidth - M - 4, cardY + 6, { align: "right" });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(...COLOR.mutedText);
  doc.text(`Unpaid / Partial Invoices: ${activeUnpaidCount}`, M + 4, cardY + 12);
  doc.text(
    totalReturnedDue > 0
      ? `Bills Due: LKR ${fmt(totalOutstanding)} | Returned Cheques Due: LKR ${fmt(totalReturnedDue)}`
      : `Total Invoiced: LKR ${fmt(totalInvoiced)} | Paid: LKR ${fmt(totalPaid)}`,
    pageWidth - M - 4,
    cardY + 12,
    { align: "right" }
  );

  const START_Y = cardY + 20;

  // ── 3. Build Table Data with Payment History Rows ─────────────────────────
  let currentY = START_Y;

  if (showInvoices) {
    const tableData: any[] = [];

    invoices.forEach((inv) => {
      const invDate = inv.date ? new Date(inv.date) : today;
      const daysOverdue = Math.max(0, Math.floor((today.getTime() - invDate.getTime()) / (1000 * 60 * 60 * 24)));

      // Main Invoice Row
      tableData.push([
        inv.date ? invDate.toLocaleDateString("en-GB") : "—",
        inv.manualInvoiceNo || inv.invoiceNo,
        `${daysOverdue} days`,
        fmt(inv.totalAmount),
        fmt(inv.paidAmount),
        fmt(inv.balance),
        inv.balance === 0 ? "PAID" : inv.paidAmount > 0 ? "PARTIAL" : "UNPAID",
      ]);

      // Payment History Sub-rows (Non-Cheque Payments: Cash, Bank Transfer, Goods Settlement, etc.)
      if (showSubRows && inv.payments && inv.payments.length > 0) {
        const invDisplay = inv.manualInvoiceNo || inv.invoiceNo;
        const subStyle = (fill: number[], text: number[], extra: Record<string, unknown> = {}) => ({
          fillColor: fill,
          textColor: text,
          fontStyle: "italic",
          fontSize: 8,
          cellPadding: { top: 2, bottom: 2, left: 6, right: 2 },
          ...extra,
        });
        const methodOf = (p: InvoicePaymentRecord) =>
          p.method?.toLowerCase() === "goods" ? "GOODS SETTLEMENT" : String(p.method || "").toUpperCase();
        const dateOf = (p: InvoicePaymentRecord) =>
          p.paymentDate ? new Date(p.paymentDate).toLocaleDateString("en-GB") : "—";

        // Normal (non-cheque) payments
        inv.payments
          .filter((p) => p.method?.toLowerCase() !== "cheque" && !p.recoversPaymentId)
          .forEach((p) => {
            const isGoods = p.method?.toLowerCase() === "goods";
            const paymentLabel = inv.balance === 0 ? "Payment" : "Partial Payment";
            tableData.push([
              {
                content: `     Invoice ${invDisplay} -- ${paymentLabel} on ${dateOf(p)} via ${methodOf(p)}: LKR ${fmt(p.amount)}`,
                colSpan: 7,
                styles: subStyle(isGoods ? [245, 243, 255] : COLOR.paymentSubRowBg, isGoods ? [109, 40, 217] : COLOR.paymentSubRowText),
              },
            ]);
          });

        // Returned cheques paid back on this bill: the returned cheque again, then how it was paid
        const paybackGroups = new Map<string, InvoicePaymentRecord[]>();
        inv.payments.forEach((p) => {
          if (!p.recoversPaymentId) return;
          if (!paybackGroups.has(p.recoversPaymentId)) paybackGroups.set(p.recoversPaymentId, []);
          paybackGroups.get(p.recoversPaymentId)!.push(p);
        });
        paybackGroups.forEach((list, rtnId) => {
          const info = returnedInfo.get(rtnId);
          const feeTxt = info && info.fee > 0 ? ` + bank fee LKR ${fmt(info.fee)}` : "";
          tableData.push([
            {
              content: `     Invoice ${invDisplay} -- Cheque ${info?.no ? `#${info.no} ` : ""}RETURNED${info ? `: LKR ${fmt(info.amount)}${feeTxt}` : ""} -- paid back:`,
              colSpan: 7,
              styles: subStyle([254, 242, 242], [185, 28, 28], { fontStyle: "bolditalic" }),
            },
          ]);
          [...list]
            .sort((a, b) => String(a.paymentDate).localeCompare(String(b.paymentDate)))
            .forEach((p) => {
              const chq = p.method?.toLowerCase() === "cheque" && p.chequeNo ? ` #${p.chequeNo}` : "";
              const what = p.isReturnFee ? "Bank fee paid" : "Paid back";
              tableData.push([
                {
                  content: `            -- ${what} on ${dateOf(p)} via ${methodOf(p)}${chq}: LKR ${fmt(p.amount)}`,
                  colSpan: 7,
                  styles: subStyle([240, 253, 244], [22, 101, 52], { fontSize: 7.5, cellPadding: { top: 1.5, bottom: 1.5, left: 6, right: 2 } }),
                },
              ]);
            });
        });
      }
    });

    // Grand Total Summary Row
    tableData.push([
      {
        content: "TOTAL OUTSTANDING BALANCE",
        colSpan: 3,
        styles: {
          fontStyle: "bold",
          halign: "right",
          fillColor: COLOR.grandBg,
          textColor: COLOR.grandText,
          fontSize: 9,
        },
      },
      {
        content: fmt(totalInvoiced),
        styles: {
          fontStyle: "bold",
          halign: "right",
          fillColor: COLOR.grandBg,
          textColor: COLOR.grandText,
          fontSize: 9,
        },
      },
      {
        content: fmt(totalPaid),
        styles: {
          fontStyle: "bold",
          halign: "right",
          fillColor: COLOR.grandBg,
          textColor: COLOR.grandText,
          fontSize: 9,
        },
      },
      {
        content: fmt(totalOutstanding),
        styles: {
          fontStyle: "bold",
          halign: "right",
          fillColor: COLOR.grandBg,
          textColor: [185, 28, 28], // Red for due
          fontSize: 9,
        },
      },
      {
        content: "",
        styles: { fillColor: COLOR.grandBg },
      },
    ]);

    autoTable(doc, {
      startY: START_Y,
      margin: { left: M, right: M },
      head: [["Date", "Invoice / Manual Ref", "Age", "Total (LKR)", "Paid (LKR)", "Balance Due", "Status"]],
      body: tableData,
      theme: "plain",
      headStyles: {
        fillColor: COLOR.headerBg,
        textColor: COLOR.headerText,
        fontStyle: "bold",
        fontSize: 8.5,
        halign: "center",
        cellPadding: { top: 3, bottom: 3, left: 2, right: 2 },
      },
      styles: {
        fontSize: 8,
        cellPadding: { top: 2.5, bottom: 2.5, left: 2, right: 2 },
        lineColor: COLOR.divider,
        lineWidth: 0.1,
        textColor: COLOR.bodyText,
        overflow: "linebreak",
      },
      columnStyles: {
        0: { halign: "left", cellWidth: 24 }, // Date
        1: { halign: "center", cellWidth: 32 }, // Invoice / Manual Ref
        2: { halign: "center", cellWidth: 18 }, // Age
        3: { halign: "right", cellWidth: 30 }, // Total
        4: { halign: "right", cellWidth: 28 }, // Paid
        5: { halign: "right", cellWidth: 32, fontStyle: "bold" }, // Balance Due
        6: { halign: "center", cellWidth: 16 }, // Status
      },
      didParseCell(data) {
        if (data.section !== "body") return;
        const raw = data.row.raw as any[];
        if (!raw || raw.length !== 7 || typeof raw[0] !== "string") return;

        const days = parseInt(raw[2] || "0", 10);
        const status = String(raw[6]);

        if (status === "PAID") {
          data.cell.styles.fillColor = COLOR.paidBg;
          data.cell.styles.textColor = COLOR.paidText;
        } else if (days >= 90) {
          data.cell.styles.fillColor = COLOR.overdueXHigh;
          data.cell.styles.textColor = COLOR.overdueXText;
        } else if (days >= 45) {
          data.cell.styles.fillColor = COLOR.overdueHigh;
          data.cell.styles.textColor = COLOR.overdueText;
        }

        if (data.column.index === 6) {
          if (status === "PAID") {
            data.cell.styles.textColor = [22, 101, 52];
            data.cell.styles.fontStyle = "bold";
          } else if (status === "PARTIAL") {
            data.cell.styles.textColor = [180, 83, 9];
            data.cell.styles.fontStyle = "bold";
          } else if (status === "UNPAID") {
            data.cell.styles.textColor = [185, 28, 28];
            data.cell.styles.fontStyle = "bold";
          }
        }
      },
    });

    currentY = (doc as any).lastAutoTable ? (doc as any).lastAutoTable.finalY + 8 : START_Y + 10;
  }

  // ── 4. Dedicated Goods / Product Settlement Details Tables ────────────────
  interface ParsedGoodsItem {
    date: string;
    manualInvoiceNo: string;
    itemName: string;
    qty: string | number;
    unitPrice: number;
    amount: number;
    isSoldToCustomer: boolean;
  }

  function parseSingleGoodsChunk(
    chunk: string,
    defaultDate: string,
    parentInv: StatementInvoice,
    invMap: Map<string, StatementInvoice>
  ): ParsedGoodsItem {
    const trimmed = chunk.trim();

    // 1. Amount: extract from "@ LKR 21,736" or "@ 21,736" or "@ LKR 21736.00"
    let amount = 0;
    const amountMatch = trimmed.match(/@\s*(?:LKR\s*)?([\d,]+(?:\.\d+)?)/i);
    if (amountMatch) {
      const parsedAmt = parseFloat(amountMatch[1].replace(/,/g, ""));
      if (!isNaN(parsedAmt) && parsedAmt > 0) {
        amount = parsedAmt;
      }
    }

    // 2. Is Sold To Customer (items originally billed to customer vs other agency stock)
    const isSoldToCustomer =
      trimmed.includes("CustomerBilled") ||
      trimmed.includes("SoldToCust") ||
      (!trimmed.includes("OtherAgencyStock") && /Bill:\s*|Manual:\s*/i.test(trimmed));

    // 3. Manual Invoice Number
    let manualRef = "—";
    const manualMatch = trimmed.match(/Manual:\s*([^,\)]+)/i);
    if (manualMatch && manualMatch[1].trim()) {
      manualRef = manualMatch[1].trim();
    } else {
      const billMatch = trimmed.match(/Bill:\s*([^,\)]+)/i);
      if (billMatch && billMatch[1].trim()) {
        const referencedInv = invMap.get(billMatch[1].trim());
        if (referencedInv?.manualInvoiceNo) {
          manualRef = referencedInv.manualInvoiceNo;
        }
      }
      if (manualRef === "—" && isSoldToCustomer && parentInv.manualInvoiceNo) {
        manualRef = parentInv.manualInvoiceNo;
      }
      // No manual number: show the system invoice number (e.g. CHD-0040)
      if (manualRef === "—") {
        const billNo = billMatch?.[1]?.trim();
        const refInv = billNo ? invMap.get(billNo) : undefined;
        manualRef = refInv?.invoiceNo || billNo || (isSoldToCustomer ? parentInv.invoiceNo : "") || "—";
      }
    }

    // 4. Clean Item Name & Extract Quantity (e.g. "3x Sierra 1/113 Brown 100m Coil")
    const isDamage = /\bDamage\b/i.test(trimmed);
    let cleanName = trimmed;
    const parenIdx = cleanName.indexOf("(");
    if (parenIdx !== -1) {
      cleanName = cleanName.substring(0, parenIdx).trim();
    } else {
      const atIdx = cleanName.indexOf("@");
      if (atIdx !== -1) {
        cleanName = cleanName.substring(0, atIdx).trim();
      }
    }
    cleanName = cleanName.replace(/^(?:goods(?:\s+settlement)?:\s*)/i, "").trim();

    let qty: string | number = 1;
    const qtyMatch = cleanName.match(/^(\d+(?:\.\d+)?)\s*x\s+/i);
    if (qtyMatch) {
      qty = qtyMatch[1];
      cleanName = cleanName.substring(qtyMatch[0].length).trim();
    }

    if (isDamage && !cleanName.toLowerCase().includes("damage")) {
      cleanName += " [Damaged]";
    }
    if (!cleanName) cleanName = "Sierra Products Exchanged";

    const numQty = parseFloat(String(qty)) || 1;
    const unitPrice = numQty > 0 ? amount / numQty : amount;

    return {
      date: defaultDate,
      manualInvoiceNo: manualRef,
      itemName: cleanName,
      qty,
      unitPrice,
      amount,
      isSoldToCustomer,
    };
  }

  const invoiceMap = new Map<string, StatementInvoice>();
  rawInvoices.forEach((inv) => {
    if (inv.invoiceNo) invoiceMap.set(inv.invoiceNo, inv);
    if (inv.id) invoiceMap.set(inv.id, inv);
  });

  const processedSummaries = new Set<string>();
  const parsedGoodsItems: ParsedGoodsItem[] = [];

  rawInvoices.forEach((inv) => {
    if (inv.payments && inv.payments.length > 0) {
      inv.payments.forEach((p) => {
        const isGoods = p.method?.toLowerCase() === "goods";
        if (!isGoods) return;

        let rawDetails = (p.goodsSummary || p.chequeNo || "").trim();
        if (rawDetails.toLowerCase().startsWith("goods:")) {
          rawDetails = rawDetails.slice(6).trim();
        }
        if (!rawDetails) rawDetails = "Sierra Goods / Products Exchanged";

        const pDate = p.paymentDate ? new Date(p.paymentDate).toLocaleDateString("en-GB") : "—";

        const isStructured =
          rawDetails.includes(";") ||
          rawDetails.includes("@") ||
          rawDetails.includes("CustomerBilled") ||
          rawDetails.includes("OtherAgencyStock");

        if (isStructured) {
          const summaryKey = `${pDate}_${p.receiptNumber || ""}_${rawDetails}`;
          if (!processedSummaries.has(summaryKey)) {
            processedSummaries.add(summaryKey);
            const chunks = rawDetails.split(/\s*;\s*/).filter(Boolean);
            chunks.forEach((chunk) => {
              const item = parseSingleGoodsChunk(chunk, pDate, inv, invoiceMap);
              parsedGoodsItems.push(item);
            });
          }
        } else {
          // Legacy unstructured payment record
          const manualRef = inv.manualInvoiceNo || inv.invoiceNo || "—";
          let cleanName = rawDetails.replace(/^(?:goods(?:\s+settlement)?:\s*)/i, "").trim();
          let qty: string | number = 1;
          const qtyMatch = cleanName.match(/^(\d+(?:\.\d+)?)\s*x\s+/i);
          if (qtyMatch) {
            qty = qtyMatch[1];
            cleanName = cleanName.substring(qtyMatch[0].length).trim();
          }
          const numQty = parseFloat(String(qty)) || 1;
          const unitPrice = numQty > 0 ? p.amount / numQty : p.amount;
          parsedGoodsItems.push({
            date: pDate,
            manualInvoiceNo: manualRef,
            itemName: cleanName || "Sierra Products Exchanged",
            qty,
            unitPrice,
            amount: p.amount,
            isSoldToCustomer: false,
          });
        }
      });
    }
  });

  // Deduplicate goods items so that multi-invoice settlements sharing items on the same date never duplicate
  const deduplicatedGoodsItems: ParsedGoodsItem[] = [];
  const seenItemKeys = new Set<string>();

  // Process items in reverse (newest payment records first) so updated rates overwrite older ones
  for (let idx = parsedGoodsItems.length - 1; idx >= 0; idx--) {
    const item = parsedGoodsItems[idx];
    const key = `${item.date}_${item.itemName.trim().toLowerCase()}_${item.qty}_${item.manualInvoiceNo.trim().toLowerCase()}_${item.isSoldToCustomer ? "sold" : "stock"}`;
    if (!seenItemKeys.has(key)) {
      seenItemKeys.add(key);
      deduplicatedGoodsItems.unshift(item);
    }
  }

  const soldItems = deduplicatedGoodsItems.filter((i) => i.isSoldToCustomer);
  const notSoldItems = deduplicatedGoodsItems.filter((i) => !i.isSoldToCustomer);
  const totalGoodsAmount = deduplicatedGoodsItems.reduce((sum, i) => sum + i.amount, 0);
  let goodsBannerBottomY = 0;

  if (parsedGoodsItems.length > 0 && (showSoldGoods || showOtherGoods)) {
    currentY = (doc as any).lastAutoTable ? (doc as any).lastAutoTable.finalY + 8 : currentY + 8;

    // Table 1: Items Sold to Customer (Customer Billed)
    if (showSoldGoods && soldItems.length > 0) {
      if (currentY > pageHeight - 45) {
        doc.addPage();
        currentY = 20;
      }

      doc.setFont("helvetica", "bold");
      doc.setFontSize(9);
      doc.setTextColor(5, 150, 105); // Emerald-700
      doc.text("GOODS RETURNED FROM INVOICES (SOLD TO CUSTOMER)", M, currentY);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.5);
      doc.setTextColor(...COLOR.mutedText);
      doc.text(
        `${soldItems.length} item(s) returned from customer invoices`,
        pageWidth - M,
        currentY,
        { align: "right" }
      );

      const soldSubtotal = soldItems.reduce((sum, i) => sum + i.amount, 0);
      const soldTableBody: any[] = [
        ...soldItems.map((item) => [
          item.manualInvoiceNo,
          item.date,
          item.itemName,
          String(item.qty),
          fmt(item.unitPrice),
          fmt(item.amount),
        ]),
        [
          {
            content: `SUBTOTAL (SOLD TO CUSTOMER): ${soldItems.length} item(s)`,
            colSpan: 5,
            styles: {
              fontStyle: "bold",
              halign: "right",
              fillColor: [236, 253, 245],
              textColor: [4, 120, 87],
              fontSize: 8,
            },
          },
          {
            content: fmt(soldSubtotal),
            styles: {
              fontStyle: "bold",
              halign: "right",
              fillColor: [236, 253, 245],
              textColor: [4, 120, 87],
              fontSize: 8,
            },
          },
        ],
      ];

      autoTable(doc, {
        startY: currentY + 3.5,
        margin: { left: M, right: M },
        head: [["Invoice / Manual Ref", "Date", "Item Name", "Qty", "Unit Price (LKR)", "Amount (LKR)"]],
        body: soldTableBody,
        theme: "plain",
        headStyles: {
          fillColor: [5, 150, 105], // Emerald-600
          textColor: [255, 255, 255],
          fontStyle: "bold",
          fontSize: 8,
          halign: "center",
          cellPadding: { top: 2.5, bottom: 2.5, left: 2, right: 2 },
        },
        styles: {
          fontSize: 8,
          cellPadding: { top: 2.5, bottom: 2.5, left: 2, right: 2 },
          lineColor: COLOR.divider,
          lineWidth: 0.1,
          textColor: COLOR.bodyText,
          overflow: "linebreak",
        },
        columnStyles: {
          0: { halign: "center", cellWidth: 26 },
          1: { halign: "center", cellWidth: 22 },
          2: { halign: "left",   cellWidth: 68 },
          3: { halign: "center", cellWidth: 12 },
          4: { halign: "right",  cellWidth: 26 },
          5: { halign: "right",  cellWidth: 26, fontStyle: "bold" },
        },
      });

      currentY = (doc as any).lastAutoTable ? (doc as any).lastAutoTable.finalY + 8 : currentY + 35;
    }

    // Table 2: Other Sierra Products Received (Not Sold to Customer)
    if (showOtherGoods && notSoldItems.length > 0) {
      if (currentY > pageHeight - 45) {
        doc.addPage();
        currentY = 20;
      }

      doc.setFont("helvetica", "bold");
      doc.setFontSize(9);
      doc.setTextColor(109, 40, 217); // Purple-700
      doc.text("OTHER SIERRA PRODUCTS RECEIVED (NOT SOLD TO CUSTOMER)", M, currentY);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.5);
      doc.setTextColor(...COLOR.mutedText);
      doc.text(
        `${notSoldItems.length} other stock item(s) received`,
        pageWidth - M,
        currentY,
        { align: "right" }
      );

      const notSoldSubtotal = notSoldItems.reduce((sum, i) => sum + i.amount, 0);
      const notSoldTableBody: any[] = [
        ...notSoldItems.map((item) => [
          item.manualInvoiceNo,
          item.date,
          item.itemName,
          String(item.qty),
          fmt(item.unitPrice),
          fmt(item.amount),
        ]),
        [
          {
            content: `SUBTOTAL (OTHER SIERRA STOCK): ${notSoldItems.length} item(s)`,
            colSpan: 5,
            styles: {
              fontStyle: "bold",
              halign: "right",
              fillColor: [243, 232, 255],
              textColor: [109, 40, 217],
              fontSize: 8,
            },
          },
          {
            content: fmt(notSoldSubtotal),
            styles: {
              fontStyle: "bold",
              halign: "right",
              fillColor: [243, 232, 255],
              textColor: [109, 40, 217],
              fontSize: 8,
            },
          },
        ],
      ];

      autoTable(doc, {
        startY: currentY + 3.5,
        margin: { left: M, right: M },
        head: [["Manual Bill Ref", "Date", "Item Name", "Qty", "Unit Price (LKR)", "Amount (LKR)"]],
        body: notSoldTableBody,
        theme: "plain",
        headStyles: {
          fillColor: [109, 40, 217], // Purple-700
          textColor: [255, 255, 255],
          fontStyle: "bold",
          fontSize: 8,
          halign: "center",
          cellPadding: { top: 2.5, bottom: 2.5, left: 2, right: 2 },
        },
        styles: {
          fontSize: 8,
          cellPadding: { top: 2.5, bottom: 2.5, left: 2, right: 2 },
          lineColor: COLOR.divider,
          lineWidth: 0.1,
          textColor: COLOR.bodyText,
          overflow: "linebreak",
        },
        columnStyles: {
          0: { halign: "center", cellWidth: 26 },
          1: { halign: "center", cellWidth: 22 },
          2: { halign: "left",   cellWidth: 68 },
          3: { halign: "center", cellWidth: 12 },
          4: { halign: "right",  cellWidth: 26 },
          5: { halign: "right",  cellWidth: 26, fontStyle: "bold" },
        },
      });

      currentY = (doc as any).lastAutoTable ? (doc as any).lastAutoTable.finalY + 8 : currentY + 35;
    }

    // Grand Total Goods Settlement Banner (when both tables exist and are enabled)
    if (showSoldGoods && showOtherGoods && soldItems.length > 0 && notSoldItems.length > 0) {
      if (currentY > pageHeight - 20) {
        doc.addPage();
        currentY = 20;
      }

      doc.setFillColor(245, 243, 255);
      doc.setDrawColor(221, 214, 254);
      doc.roundedRect(M, currentY, pageWidth - M * 2, 7.5, 1, 1, "FD");

      doc.setFont("helvetica", "bold");
      doc.setFontSize(8);
      doc.setTextColor(109, 40, 217);
      doc.text(
        `TOTAL GOODS SETTLEMENT CREDITS: ${parsedGoodsItems.length} item(s)`,
        M + 4,
        currentY + 5
      );
      doc.text(
        `LKR ${fmt(totalGoodsAmount)}`,
        pageWidth - M - 4,
        currentY + 5,
        { align: "right" }
      );

      goodsBannerBottomY = currentY + 7.5;
    }
  }

  // ── 5. Dedicated Cheque Details Tables (Grouped by Cheque No) ─────────────
  interface GroupedCheque {
    invoiceNos: string[];
    date: string;
    chequeNo: string;
    amount: number;
    /** Returned cheques: amount the customer has paid back / still owes */
    paid: number;
    balance: number;
    status: string;
    dayKey: string;
    /** Bill date (day key) for each entry in invoiceNos, same order */
    invoiceDayKeys: string[];
    /** Payment ids of this cheque (to find its paybacks) */
    ids: string[];
  }

  /** Days between bill date and cheque date (e.g. bill 11/01 → cheque 12/02 = 32 days) */
  const daysBetween = (fromKey: string, toKey: string): number | null => {
    if (!fromKey || !toKey) return null;
    const [fy, fm, fd] = fromKey.split("-").map(Number);
    const [ty, tm, td] = toKey.split("-").map(Number);
    return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86400000);
  };

  const chequeMap = new Map<string, GroupedCheque>();

  rawInvoices.forEach((inv) => {
    if (inv.payments && inv.payments.length > 0) {
      inv.payments.forEach((p) => {
        const isCheque = p.method?.toLowerCase() === "cheque" || Boolean(p.chequeNo && p.chequeNo.trim());
        if (isCheque) {
          const rawNo = (p.chequeNo || "").trim();
          const chequeKey = rawNo ? rawNo.toLowerCase() : `no_no_${p.id || Math.random()}`;
          const dateToUse = p.chequeDate || p.paymentDate;
          const pDate = dateToUse ? new Date(dateToUse).toLocaleDateString("en-GB") : "—";
          const bankDetail = p.bankName ? ` (${p.bankName}${p.bankCode ? ` - ${p.bankCode}` : ""})` : "";
          const chequeNoStr = rawNo ? `${rawNo.startsWith("#") ? rawNo : `#${rawNo}`}${bankDetail}` : "—";
          const status = (p.chequeStatus || "Pending").toUpperCase();
          const invDisplay = inv.manualInvoiceNo || inv.invoiceNo;
          const settle = settlement.byPayment.get(p);
          const paidBack = settle ? settle.paid : 0;
          const owed = settle ? settle.balance : p.amount;
          // A returned cheque's bank fee is owed on top of the cheque amount
          const chqAmount = Number(p.amount) + (isReturnedStatus(p.chequeStatus) ? Number(p.returnFee) || 0 : 0);

          if (chequeMap.has(chequeKey)) {
            const existing = chequeMap.get(chequeKey)!;
            existing.paid += paidBack;
            existing.balance += owed;
            if (invDisplay && !existing.invoiceNos.includes(invDisplay)) {
              existing.invoiceNos.push(invDisplay);
              existing.invoiceDayKeys.push(toDayKey(inv.date));
            }
            if (!existing.chequeNo.includes("(") && bankDetail) {
              existing.chequeNo = `${existing.chequeNo}${bankDetail}`;
            }
            existing.amount += chqAmount;
            if (p.id) existing.ids.push(p.id);
            if (["RETURNED", "BOUNCED"].includes(status)) {
              existing.status = status;
            } else if (existing.status !== "RETURNED" && existing.status !== "BOUNCED") {
              existing.status = status;
            }
          } else {
            chequeMap.set(chequeKey, {
              invoiceNos: invDisplay ? [invDisplay] : [],
              date: pDate,
              chequeNo: chequeNoStr,
              amount: chqAmount,
              paid: paidBack,
              balance: owed,
              status,
              dayKey: toDayKey(dateToUse),
              invoiceDayKeys: invDisplay ? [toDayKey(inv.date)] : [],
              ids: p.id ? [p.id] : [],
            });
          }
        }
      });
    }
  });

  // Separate into Pending / Deposited, Returned / Bounced, and Cleared
  const pendingCheques: GroupedCheque[] = [];
  const returnedCheques: GroupedCheque[] = [];
  const settledReturnedCheques: GroupedCheque[] = [];
  const clearedCheques: GroupedCheque[] = [];
  const showSettledReturned = Boolean(opts.includeSettledReturnedCheques);
  // Like bills: a returned cheque paid back in the customer's latest payment is still shown
  let latestPayKey = "";
  rawInvoices.forEach((inv) =>
    (inv.payments || []).forEach((p) => {
      const k = toDayKey(p.paymentDate);
      if (k > latestPayKey) latestPayKey = k;
    })
  );
  const paidBackInLatestPayment = (c: GroupedCheque) =>
    !!latestPayKey &&
    c.ids.some((id) => (paybacks.get(id) || []).some((pb) => toDayKey(pb.paymentDate) === latestPayKey));

  chequeMap.forEach((chq) => {
    const s = chq.status.toUpperCase();
    if (["RETURNED", "BOUNCED"].includes(s)) {
      // Fully paid back → listed (as PAID) when asked for, or when paid in the latest payment
      if (chq.balance > 0.009) returnedCheques.push(chq);
      else if (showSettledReturned || paidBackInLatestPayment(chq)) settledReturnedCheques.push(chq);
    } else if (s === "CLEARED") {
      clearedCheques.push(chq);
    } else if (isTodayOrUpcoming(chq.dayKey)) {
      pendingCheques.push(chq);
    }
  });
  // Nearest upcoming cheque first
  pendingCheques.sort((a, b) => a.dayKey.localeCompare(b.dayKey));

  const totalPendingAmount = pendingCheques.reduce((sum, c) => sum + c.amount, 0);
  returnedCheques.sort((a, b) => a.dayKey.localeCompare(b.dayKey));
  settledReturnedCheques.sort((a, b) => a.dayKey.localeCompare(b.dayKey));
  const shownReturnedCheques = [...returnedCheques, ...settledReturnedCheques];
  const totalReturnedAmount = shownReturnedCheques.reduce((sum, c) => sum + c.amount, 0);
  const totalReturnedPaid = shownReturnedCheques.reduce((sum, c) => sum + c.paid, 0);
  const totalReturnedBalance = returnedCheques.reduce((sum, c) => sum + c.balance, 0);
  const totalClearedAmount = clearedCheques.reduce((sum, c) => sum + c.amount, 0);

  const lastFinalY = (doc as any).lastAutoTable
    ? (doc as any).lastAutoTable.finalY + 8
    : currentY + 8;
  currentY = goodsBannerBottomY > 0 ? Math.max(lastFinalY, goodsBannerBottomY + 8) : lastFinalY;

  // ── Table 5B: Returned Cheques Details ────────────────────────────────────
  if (showReturnedCheques && shownReturnedCheques.length > 0) {
    if (currentY > pageHeight - 45) {
      doc.addPage();
      currentY = 20;
    }

    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    doc.setTextColor(185, 28, 28); // Red-700
    doc.text("RETURN CHEQUES DETAILS (TO BE SETTLED BY CUSTOMER)", M, currentY);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(...COLOR.mutedText);
    doc.text(
      `${returnedCheques.length} returned cheque(s) not settled${settledReturnedCheques.length > 0 ? ` · ${settledReturnedCheques.length} paid back` : ""}`,
      pageWidth - M,
      currentY,
      { align: "right" }
    );

    const retTotalStyle: any = {
      fontStyle: "bold",
      halign: "right",
      fillColor: [254, 226, 226], // Red-100
      textColor: [185, 28, 28], // Red-700
      fontSize: 8.5,
    };
    // Each returned cheque, with the payments that paid it back listed under it
    const paybackRows = (c: GroupedCheque) =>
      c.ids.flatMap((id) => paybacks.get(id) || []).map((pb) => {
        const d = pb.paymentDate ? new Date(pb.paymentDate).toLocaleDateString("en-GB") : "—";
        const method = (pb.method || "").toLowerCase() === "goods" ? "GOODS" : String(pb.method || "").toUpperCase();
        const chq = (pb.method || "").toLowerCase() === "cheque" && pb.chequeNo ? ` #${pb.chequeNo}` : "";
        const rcpt = pb.receiptNumber || pb.receipt_number;
        const what = pb.isReturnFee ? "Bank fee paid" : "Paid back";
        return [
          {
            content: `      -- ${what} on ${d} via ${method}${chq}${rcpt ? ` (Receipt ${rcpt})` : ""}: LKR ${fmt(Number(pb.amount) || 0)}`,
            colSpan: 7,
            styles: {
              fillColor: [240, 253, 244],
              textColor: [22, 101, 52],
              fontStyle: "italic",
              fontSize: 7.5,
              cellPadding: { top: 1.5, bottom: 1.5, left: 6, right: 2 },
            },
          },
        ];
      });
    const returnedTableBody = [
      ...shownReturnedCheques.flatMap((c) => [
        [
          c.invoiceNos.join(", ") || "—",
          c.date,
          c.chequeNo,
          fmt(c.amount),
          c.paid > 0 ? fmt(c.paid) : "—",
          fmt(c.balance),
          c.balance <= 0.009 ? "PAID" : c.paid > 0 ? "PART PAID" : c.status,
        ],
        ...paybackRows(c),
      ]),
      [
        {
          content: settledReturnedCheques.length > 0
            ? `TOTAL RETURNED CHEQUES: ${shownReturnedCheques.length} (${returnedCheques.length} TO SETTLE)`
            : `TOTAL RETURNED CHEQUES TO SETTLE: ${returnedCheques.length}`,
          colSpan: 3,
          styles: retTotalStyle,
        },
        { content: fmt(totalReturnedAmount), styles: retTotalStyle },
        { content: totalReturnedPaid > 0 ? fmt(totalReturnedPaid) : "—", styles: { ...retTotalStyle, textColor: [22, 101, 52] } },
        { content: fmt(totalReturnedBalance), styles: retTotalStyle },
        { content: "", styles: { fillColor: [254, 226, 226] } },
      ],
    ];

    autoTable(doc, {
      startY: currentY + 3.5,
      margin: { left: M, right: M },
      head: [["Invoice / Manual Ref", "Date", "Cheque No & Branch", "Cheque Amount", "Paid (LKR)", "Balance to Settle", "Status"]],
      body: returnedTableBody as any,
      theme: "plain",
      headStyles: {
        fillColor: [185, 28, 28], // Red-700
        textColor: [255, 255, 255],
        fontStyle: "bold",
        fontSize: 8,
        halign: "center",
        cellPadding: { top: 2.5, bottom: 2.5, left: 2, right: 2 },
      },
      styles: {
        fontSize: 8,
        cellPadding: { top: 2.5, bottom: 2.5, left: 2, right: 2 },
        lineColor: COLOR.divider,
        lineWidth: 0.1,
        textColor: COLOR.bodyText,
        overflow: "linebreak",
      },
      columnStyles: {
        0: { halign: "center", cellWidth: 22 },
        1: { halign: "center", cellWidth: 20 },
        2: { halign: "left",   cellWidth: 46 },
        3: { halign: "right",  cellWidth: 24 },
        4: { halign: "right",  cellWidth: 22 },
        5: { halign: "right",  cellWidth: 26, fontStyle: "bold" },
        6: { halign: "center", cellWidth: 20 },
      },
      didParseCell(data) {
        if (data.section !== "body") return;
        const raw = data.row.raw as any[];
        if (!raw || raw.length !== 7 || typeof raw[0] !== "string") return;

        // Apply soft red row background for returned cheques to highlight caution
        data.cell.styles.fillColor = [254, 242, 242];
        if (data.column.index === 4 && raw[4] !== "—") {
          data.cell.styles.textColor = [22, 101, 52];
        }
        if (data.column.index === 5 || data.column.index === 6) {
          data.cell.styles.textColor = [185, 28, 28];
          data.cell.styles.fontStyle = "bold";
        }
        if (raw[6] === "PAID") {
          data.cell.styles.fillColor = [240, 253, 244];
          if (data.column.index >= 5) data.cell.styles.textColor = [22, 101, 52];
        }
        if (data.column.index === 6 && raw[6] === "PART PAID") {
          data.cell.styles.textColor = [180, 83, 9];
        }
      },
    });

    currentY = (doc as any).lastAutoTable ? (doc as any).lastAutoTable.finalY + 8 : currentY + 35;
  }

  // ── Table 5A: Pending / Deposited Cheques Details ─────────────────────────
  if (showPendingCheques && pendingCheques.length > 0) {
    if (currentY > pageHeight - 45) {
      doc.addPage();
      currentY = 20;
    }

    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    doc.setTextColor(180, 83, 9); // Amber-700
    doc.text("PENDING CHEQUES DETAILS (AWAITING CLEARANCE)", M, currentY);

    const pendingCount = pendingCheques.filter((c) => c.status === "PENDING").length;
    const depositedCount = pendingCheques.filter((c) => c.status === "DEPOSITED").length;
    const pSubtitle =
      depositedCount > 0
        ? `${pendingCheques.length} cheque(s) (${pendingCount} Pending, ${depositedCount} Deposited)`
        : `${pendingCheques.length} pending cheque(s)`;

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(...COLOR.mutedText);
    doc.text(pSubtitle, pageWidth - M, currentY, { align: "right" });

    const pendingTableBody = [
      ...pendingCheques.map((c) => {
        const creditDays = c.invoiceDayKeys.map((k) => {
          const d = daysBetween(k, c.dayKey);
          return d === null ? "—" : `${d} days`;
        });
        return [
          c.invoiceNos.join("\n") || "—",
          c.date,
          creditDays.join("\n") || "—",
          c.chequeNo,
          fmt(c.amount),
          c.status,
        ];
      }),
      [
        {
          content: `TOTAL PENDING CHEQUES: ${pendingCheques.length}`,
          colSpan: 4,
          styles: {
            fontStyle: "bold",
            halign: "right",
            fillColor: [254, 243, 199], // Amber-100
            textColor: [146, 64, 14], // Amber-800
            fontSize: 8.5,
          },
        },
        {
          content: fmt(totalPendingAmount),
          styles: {
            fontStyle: "bold",
            halign: "right",
            fillColor: [254, 243, 199],
            textColor: [146, 64, 14],
            fontSize: 8.5,
          },
        },
        {
          content: "",
          styles: { fillColor: [254, 243, 199] },
        },
      ],
    ];

    autoTable(doc, {
      startY: currentY + 3.5,
      margin: { left: M, right: M },
      head: [["Invoice / Manual Ref", "Cheque Date", "Bill to Cheque Days", "Cheque No & Branch", "Amount (LKR)", "Cheque Status"]],
      body: pendingTableBody as any,
      theme: "plain",
      headStyles: {
        fillColor: [217, 119, 6], // Amber-600
        textColor: [255, 255, 255],
        fontStyle: "bold",
        fontSize: 8.5,
        halign: "center",
        cellPadding: { top: 2.5, bottom: 2.5, left: 2, right: 2 },
      },
      styles: {
        fontSize: 8,
        cellPadding: { top: 2.5, bottom: 2.5, left: 2, right: 2 },
        lineColor: COLOR.divider,
        lineWidth: 0.1,
        textColor: COLOR.bodyText,
        overflow: "linebreak",
      },
      columnStyles: {
        0: { halign: "center", cellWidth: 26 },
        1: { halign: "center", cellWidth: 22 },
        2: { halign: "center", cellWidth: 22, fontStyle: "bold", textColor: [146, 64, 14] },
        3: { halign: "left",   cellWidth: 52 },
        4: { halign: "right",  cellWidth: 32, fontStyle: "bold" },
        5: { halign: "center", cellWidth: 26 },
      },
      didParseCell(data) {
        if (data.section !== "body") return;
        const raw = data.row.raw as any[];
        if (!raw || raw.length !== 6 || typeof raw[0] !== "string") return;

        const status = String(raw[5]).toUpperCase();
        if (data.column.index === 5) {
          if (status === "PENDING") {
            data.cell.styles.textColor = [180, 83, 9];
            data.cell.styles.fontStyle = "bold";
          } else if (status === "DEPOSITED") {
            data.cell.styles.textColor = [29, 78, 216];
            data.cell.styles.fontStyle = "bold";
          }
        }
      },
    });

    currentY = (doc as any).lastAutoTable ? (doc as any).lastAutoTable.finalY + 8 : currentY + 35;
  }

  // ── Table 5C: Cleared Cheques Details (Optional) ─────────────────────────
  if (showClearedCheques && clearedCheques.length > 0) {
    if (currentY > pageHeight - 45) {
      doc.addPage();
      currentY = 20;
    }

    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    doc.setTextColor(5, 150, 105); // Emerald-700
    doc.text("CLEARED CHEQUES (HISTORICAL SETTLED)", M, currentY);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(...COLOR.mutedText);
    doc.text(`${clearedCheques.length} cleared cheque(s)`, pageWidth - M, currentY, { align: "right" });

    const clearedTableBody = [
      ...clearedCheques.map((c) => [
        c.invoiceNos.join(", ") || "—",
        c.date,
        c.chequeNo,
        fmt(c.amount),
        c.status,
      ]),
      [
        {
          content: `TOTAL CLEARED CHEQUES: ${clearedCheques.length}`,
          colSpan: 3,
          styles: {
            fontStyle: "bold",
            halign: "right",
            fillColor: [236, 253, 245], // Emerald-50
            textColor: [4, 120, 87], // Emerald-700
            fontSize: 8.5,
          },
        },
        {
          content: fmt(totalClearedAmount),
          styles: {
            fontStyle: "bold",
            halign: "right",
            fillColor: [236, 253, 245],
            textColor: [4, 120, 87],
            fontSize: 8.5,
          },
        },
        {
          content: "",
          styles: { fillColor: [236, 253, 245] },
        },
      ],
    ];

    autoTable(doc, {
      startY: currentY + 3.5,
      margin: { left: M, right: M },
      head: [["Invoice / Manual Ref", "Date", "Cheque No & Branch", "Amount (LKR)", "Cheque Status"]],
      body: clearedTableBody as any,
      theme: "plain",
      headStyles: {
        fillColor: [5, 150, 105], // Emerald-600
        textColor: [255, 255, 255],
        fontStyle: "bold",
        fontSize: 8.5,
        halign: "center",
        cellPadding: { top: 2.5, bottom: 2.5, left: 2, right: 2 },
      },
      styles: {
        fontSize: 8,
        cellPadding: { top: 2.5, bottom: 2.5, left: 2, right: 2 },
        lineColor: COLOR.divider,
        lineWidth: 0.1,
        textColor: COLOR.bodyText,
        overflow: "linebreak",
      },
      columnStyles: {
        0: { halign: "center", cellWidth: 28 },
        1: { halign: "center", cellWidth: 24 },
        2: { halign: "left",   cellWidth: 64 },
        3: { halign: "right",  cellWidth: 34, fontStyle: "bold" },
        4: { halign: "center", cellWidth: 30 },
      },
      didParseCell(data) {
        if (data.section !== "body") return;
        const raw = data.row.raw as any[];
        if (!raw || raw.length !== 5 || typeof raw[0] !== "string") return;

        if (data.column.index === 4) {
          data.cell.styles.textColor = [22, 101, 52]; // Emerald-800
          data.cell.styles.fontStyle = "bold";
        }
      },
    });

    currentY = (doc as any).lastAutoTable ? (doc as any).lastAutoTable.finalY + 8 : currentY + 35;
  }

  // Stamp footer line & page numbers across ALL pages
  const pageCount = (doc as any).internal.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setDrawColor(200, 200, 200);
    doc.setLineWidth(0.2);
    doc.line(M, pageHeight - 15, pageWidth - M, pageHeight - 15);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(...COLOR.mutedText);
    const footerMsg = options?.customNote || "Thank you for your business. Please arrange payment for overdue invoices.";
    doc.text(footerMsg, M, pageHeight - 10);
    doc.text(`Page ${i} of ${pageCount}`, pageWidth - M, pageHeight - 10, { align: "right" });
  }

  return doc;
}

export function downloadCustomerStatement(
  customerName: string,
  rawInvoices: StatementInvoice[],
  companyName?: string,
  options?: StatementReportOptions
) {
  if (!rawInvoices || rawInvoices.length === 0) {
    toast.info("No invoice records found for statement");
    return;
  }
  const doc = buildDoc(customerName, rawInvoices, companyName, options);
  const dateStr = new Date().toISOString().split("T")[0];
  const safeName = customerName.replace(/[^a-zA-Z0-9_-]/g, "_");
  doc.save(`Statement_${safeName}_${dateStr}.pdf`);
  toast.success(`Statement downloaded for ${customerName}`);
}

export function printCustomerStatement(
  customerName: string,
  rawInvoices: StatementInvoice[],
  companyName?: string,
  options?: StatementReportOptions
) {
  if (!rawInvoices || rawInvoices.length === 0) {
    toast.info("No invoice records found for statement");
    return;
  }
  const doc = buildDoc(customerName, rawInvoices, companyName, options);
  doc.autoPrint();
  const blob = doc.output("blob");
  const url = URL.createObjectURL(blob);

  const existing = document.getElementById("__print_frame__");
  if (existing) existing.remove();

  const iframe = document.createElement("iframe");
  iframe.id = "__print_frame__";
  iframe.src = url;
  iframe.style.cssText = "position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;border:none;";
  document.body.appendChild(iframe);

  iframe.onload = () => {
    iframe.contentWindow?.focus();
    iframe.contentWindow?.print();
    setTimeout(() => {
      URL.revokeObjectURL(url);
      iframe.remove();
    }, 10000);
  };

  toast.success(`Print ready for ${customerName}`);
}

export async function shareCustomerStatement(
  customerName: string,
  rawInvoices: StatementInvoice[],
  companyName?: string,
  options?: StatementReportOptions
) {
  if (!rawInvoices || rawInvoices.length === 0) {
    toast.info("No invoice records found for statement");
    return;
  }
  const opts = { ...DEFAULT_STATEMENT_OPTIONS, ...(options || {}) };
  const settlement = computeReturnedChequeSettlement(rawInvoices);
  const invoices = billsExcludingReturnedCheques(rawInvoices, settlement);
  let returnedDue = 0;
  settlement.byPayment.forEach((v) => (returnedDue += v.balance));
  const totalDue = invoices.reduce((sum, i) => sum + i.balance, 0) + returnedDue;

  const { mainTitle, subAgency } = parseCompanyAndAgency(companyName);
  const agencyLabel = subAgency ? ` (${subAgency})` : "";
  const statementTitle = opts.customTitle || "Customer Statement";

  const showInvoices = opts.includeInvoices !== false;
  const showSubRows = opts.includePaymentSubRows !== false;
  const showPendingCheques = Boolean(opts.includePendingCheques);
  const showReturnedCheques = opts.includeReturnedCheques !== false;
  const showClearedCheques = Boolean(opts.includeClearedCheques);

  // WhatsApp text summary
  let msg = `*${mainTitle}${agencyLabel}*\n`;
  msg += `*${statementTitle} - ${customerName}*\n\n`;
  msg += `*Total Outstanding Balance:* LKR ${fmt(totalDue)}\n`;
  msg += `*Pending Invoices:* ${invoices.length}\n`;
  if (returnedDue > 0) msg += `*Returned Cheques To Settle:* LKR ${fmt(returnedDue)}\n`;
  msg += `\n`;

  if (showInvoices) {
    msg += `*Invoice Breakdown:*\n`;
    invoices.forEach((inv) => {
      const invDate = inv.date ? new Date(inv.date).toLocaleDateString("en-GB") : "—";
      const days = inv.date
        ? Math.max(0, Math.floor((new Date().getTime() - new Date(inv.date).getTime()) / (1000 * 60 * 60 * 24)))
        : 0;
      const dueStr = inv.balance === 0 ? "*✅ PAID*" : `Due LKR ${fmt(inv.balance)}`;
      msg += `• *${inv.invoiceNo}* (${invDate}, ${days} days): ${dueStr} (Total LKR ${fmt(inv.totalAmount)})\n`;
      if (showSubRows && inv.payments && inv.payments.length > 0) {
        const nonChequePayments = inv.payments.filter(
          (p) => p.method?.toLowerCase() !== "cheque" && !Boolean(p.chequeNo)
        );
        nonChequePayments.forEach((p) => {
          const pDate = p.paymentDate ? new Date(p.paymentDate).toLocaleDateString("en-GB") : "—";
          msg += `   - Invoice ${inv.invoiceNo}: Paid LKR ${fmt(p.amount)} on ${pDate} (${p.method.toUpperCase()})\n`;
        });
      }
    });
  }

  const groupedChequesMap = new Map<string, { invoiceNos: string[]; date: string; chequeNo: string; amount: number; paid: number; balance: number; status: string; dayKey: string }>();

  rawInvoices.forEach((inv) => {
    if (inv.payments && inv.payments.length > 0) {
      inv.payments.forEach((p) => {
        if (p.method?.toLowerCase() === "cheque" || p.chequeNo) {
          const rawNo = (p.chequeNo || "").trim();
          const key = rawNo ? rawNo.toLowerCase() : `no_no_${p.id || Math.random()}`;
          const dateToUse = p.chequeDate || p.paymentDate;
          const pDate = dateToUse ? new Date(dateToUse).toLocaleDateString("en-GB") : "—";
          const bankDetail = p.bankName ? ` (${p.bankName}${p.bankCode ? ` - ${p.bankCode}` : ""})` : "";
          const chequeDisplay = rawNo ? `${rawNo}${bankDetail}` : "N/A";
          const status = (p.chequeStatus || "Pending").toUpperCase();
          const invDisplay = inv.manualInvoiceNo || inv.invoiceNo;
          const settle = settlement.byPayment.get(p);
          const paidBack = settle ? settle.paid : 0;
          const owed = settle ? settle.balance : p.amount;
          const chqAmount = Number(p.amount) + (isReturnedStatus(p.chequeStatus) ? Number(p.returnFee) || 0 : 0);

          if (groupedChequesMap.has(key)) {
            const ext = groupedChequesMap.get(key)!;
            ext.paid += paidBack;
            ext.balance += owed;
            if (invDisplay && !ext.invoiceNos.includes(invDisplay)) {
              ext.invoiceNos.push(invDisplay);
            }
            if (!ext.chequeNo.includes("(") && bankDetail) {
              ext.chequeNo = `${ext.chequeNo}${bankDetail}`;
            }
            ext.amount += chqAmount;
            if (["RETURNED", "BOUNCED"].includes(status)) ext.status = status;
          } else {
            groupedChequesMap.set(key, {
              invoiceNos: invDisplay ? [invDisplay] : [],
              date: pDate,
              chequeNo: chequeDisplay,
              amount: chqAmount,
              paid: paidBack,
              balance: owed,
              status,
              dayKey: toDayKey(dateToUse),
            });
          }
        }
      });
    }
  });

  const pendingWaCheques: string[] = [];
  const returnedWaCheques: string[] = [];
  const clearedWaCheques: string[] = [];

  const sortedWaCheques = Array.from(groupedChequesMap.values()).sort((a, b) =>
    a.dayKey.localeCompare(b.dayKey),
  );

  sortedWaCheques.forEach((chq) => {
    const s = chq.status.toUpperCase();
    const invList = chq.invoiceNos.join(", ") || "—";
    const line = `• Cheque #${chq.chequeNo} (Invoices: ${invList}): LKR ${fmt(chq.amount)} (${chq.date}) [${s}]`;
    if (["RETURNED", "BOUNCED"].includes(s)) {
      // Settled (fully paid back) returned cheques are listed only when asked for
      if (chq.balance > 0.009) {
        returnedWaCheques.push(
          chq.paid > 0
            ? `• Cheque #${chq.chequeNo} (Invoices: ${invList}): LKR ${fmt(chq.amount)} (${chq.date}) — Paid LKR ${fmt(chq.paid)}, *Balance LKR ${fmt(chq.balance)}*`
            : line
        );
      } else if (opts.includeSettledReturnedCheques) {
        returnedWaCheques.push(`• Cheque #${chq.chequeNo} (Invoices: ${invList}): LKR ${fmt(chq.amount)} (${chq.date}) — ✅ PAID BACK`);
      }
    } else if (s === "CLEARED") {
      clearedWaCheques.push(line);
    } else if (isTodayOrUpcoming(chq.dayKey)) {
      pendingWaCheques.push(line);
    }
  });

  if (showReturnedCheques && returnedWaCheques.length > 0) {
    msg += `\n*RETURN CHEQUES DETAILS (${returnedWaCheques.length}):*\n`;
    returnedWaCheques.forEach((chq) => {
      msg += `${chq}\n`;
    });
  }

  if (showPendingCheques && pendingWaCheques.length > 0) {
    msg += `\n*PENDING CHEQUES DETAILS (${pendingWaCheques.length}):*\n`;
    pendingWaCheques.forEach((chq) => {
      msg += `${chq}\n`;
    });
  }

  if (showClearedCheques && clearedWaCheques.length > 0) {
    msg += `\n*CLEARED CHEQUES DETAILS (${clearedWaCheques.length}):*\n`;
    clearedWaCheques.forEach((chq) => {
      msg += `${chq}\n`;
    });
  }

  if (options?.customNote) {
    msg += `\n*Note:* ${options.customNote}\n`;
  }

  msg += `\nPlease arrange payment at your earliest convenience. Thank you!`;

  const waUrl = `https://api.whatsapp.com/send?text=${encodeURIComponent(msg)}`;

  // Try Web Share API if PDF file sharing is supported
  const doc = buildDoc(customerName, rawInvoices, companyName, options);
  const blob = doc.output("blob");
  const safeName = customerName.replace(/[^a-zA-Z0-9_-]/g, "_");
  const file = new File([blob], `Statement_${safeName}.pdf`, { type: "application/pdf" });

  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({
        title: `Outstanding Statement - ${customerName}`,
        text: `Outstanding Statement for ${customerName} (Total Due: LKR ${fmt(totalDue)})`,
        files: [file],
      });
      toast.success("Statement shared successfully");
      return;
    } catch (e: any) {
      if (e.name !== "AbortError") {
        console.warn("File share failed, falling back to WhatsApp/Clipboard:", e);
      } else {
        return;
      }
    }
  }

  // Fallback: Open WhatsApp with full breakdown
  window.open(waUrl, "_blank");
  toast.success("Opened WhatsApp with invoice statement summary");
}

