/**
 * invoice-print.ts
 * Client-side print & download helpers.
 *
 * PDF generation is now done server-side via /api/invoices/[id]/pdf
 * (Puppeteer / headless Chromium) so the downloaded PDF is pixel-identical
 * to what the browser print engine produces — no more html2canvas differences.
 */
import { toast } from "sonner";
import {
  generateInvoiceHTML,
  generateHalfPageInvoiceHTML,
  generateReturnsSummaryHTML,
  generateCollectionSummaryHTML,
  getDocumentWrapper,
  getHalfPageDocumentWrapper,
  DIVISIONS,
} from "./invoice-html";

export type { DivisionConfig } from "./invoice-html";
export { DIVISIONS, generateInvoiceHTML, generateReturnsSummaryHTML, generateCollectionSummaryHTML };

// ── iframe print helper ─────────────────────────────────────────────────────
const printHTML = (htmlContent: string) => {
  const iframe = document.createElement("iframe");
  Object.assign(iframe.style, {
    position: "fixed",
    right: "0",
    bottom: "0",
    width: "0",
    height: "0",
    border: "0",
  });
  document.body.appendChild(iframe);
  const doc = iframe.contentWindow?.document;
  if (!doc) return;
  doc.open();
  doc.write(htmlContent);
  doc.close();
  setTimeout(() => {
    iframe.contentWindow?.focus();
    iframe.contentWindow?.print();
    setTimeout(() => document.body.removeChild(iframe), 2000);
  }, 500);
};

// ── Print format override ───────────────────────────────────────────────────
// "MRP"      → MRP | Disc % | Unit Price columns
// "STANDARD" → normal price bill
// Omitted    → whatever the invoice was saved with
export type InvoicePrintFormat = "MRP" | "STANDARD";

const applyPrintFormat = (data: any, format?: InvoicePrintFormat) => {
  if (!format || !data) return data;
  const notes = String(data.notes || "").replace(/\[PRINT_FORMAT:MRP\]/g, "").trim();
  return {
    ...data,
    printFormat: format,
    notes: format === "MRP" ? `${notes} [PRINT_FORMAT:MRP]`.trim() : notes,
  };
};

// ── Print ───────────────────────────────────────────────────────────────────
export const printInvoice = async (
  invoiceOrId: string | any,
  divisionKey: keyof typeof DIVISIONS = "distribution",
  format?: InvoicePrintFormat
) => {
  try {
    let data = invoiceOrId;
    if (typeof invoiceOrId === "string") {
      const tid = toast.loading("Loading invoice...");
      try {
        const res = await fetch(`/api/invoices/${invoiceOrId}`);
        if (!res.ok) throw new Error();
        data = await res.json();
        toast.dismiss(tid);
      } catch {
        toast.dismiss(tid);
        toast.error("Failed to load invoice for printing");
        return;
      }
    }
    if (!data) return;
    data = applyPrintFormat(data, format);
    printHTML(
      getDocumentWrapper(
        await generateInvoiceHTML(data, divisionKey),
        data.invoiceNo || "Invoice"
      )
    );
  } catch {
    toast.error("Failed to print invoice");
  }
};

// ── Half-page (A5) print ────────────────────────────────────────────────────
export const printHalfPageInvoice = async (
  invoiceOrId: string | any,
  divisionKey: keyof typeof DIVISIONS = "retail"
) => {
  try {
    let data = invoiceOrId;
    if (typeof invoiceOrId === "string") {
      const tid = toast.loading("Loading invoice...");
      try {
        const res = await fetch(`/api/invoices/${invoiceOrId}`);
        if (!res.ok) throw new Error();
        data = await res.json();
        toast.dismiss(tid);
      } catch {
        toast.dismiss(tid);
        toast.error("Failed to load invoice for printing");
        return;
      }
    }
    if (!data) return;
    printHTML(
      getHalfPageDocumentWrapper(
        await generateHalfPageInvoiceHTML(data, divisionKey),
        data.invoiceNo || "Invoice"
      )
    );
  } catch {
    toast.error("Failed to print invoice");
  }
};

// ── Bulk print ──────────────────────────────────────────────────────────────
export const printBulkInvoices = async (
  invoiceIds: string[],
  divisionKey: keyof typeof DIVISIONS = "distribution",
  extraHtml?: string,
  /** Printed BEFORE the invoices (e.g. the loading sheet collection summary). */
  leadingHtml?: string
) => {
  if (!invoiceIds?.length && !extraHtml && !leadingHtml) {
    toast.error("No items selected for printing");
    return;
  }
  const count = (invoiceIds?.length || 0) + (extraHtml ? 1 : 0) + (leadingHtml ? 1 : 0);
  const tid = toast.loading(`Preparing ${count} document(s)...`);
  try {
    let invoicesHtml = "";
    if (invoiceIds?.length) {
      const invoices = await Promise.all(
        invoiceIds.map((id) =>
          fetch(`/api/invoices/${id}`).then((r) => {
            if (!r.ok) throw new Error();
            return r.json();
          })
        )
      );
      invoicesHtml = (
        await Promise.all(
          invoices.map((inv) => generateInvoiceHTML(inv, divisionKey))
        )
      ).join("");
    }
    const fullHtml = (leadingHtml || "") + invoicesHtml + (extraHtml || "");
    printHTML(getDocumentWrapper(fullHtml, "Bulk Invoices"));
    toast.dismiss(tid);
    toast.success("Printing started");
  } catch (err) {
    console.error("printBulkInvoices error:", err);
    toast.dismiss(tid);
    toast.error("Failed to generate bulk print");
  }
};

// ── Generate PDF Blob (server Puppeteer → client-side fallback) ──────────────
// Tries the Puppeteer API first (best quality). If the server fails or times
// out (e.g. no Chrome on Vercel), falls back to html2canvas + jsPDF so the
// function always resolves.
export const generateInvoicePdfBlob = async (
  invoiceOrId: string | any,
  divisionKey: keyof typeof DIVISIONS = "admin"
): Promise<{ blob: Blob; filename: string }> => {
  const id =
    typeof invoiceOrId === "string"
      ? invoiceOrId
      : invoiceOrId.id || invoiceOrId._id;

  const disableServerPdf = process.env.NEXT_PUBLIC_DISABLE_SERVER_PDF === "true";

  // ── 1. Try server-side Puppeteer (if not disabled to save Vercel costs) ────
  if (!disableServerPdf) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      try {
        const res = await fetch(
          `/api/invoices/${id}/pdf?division=${divisionKey}`,
          { signal: controller.signal }
        );
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const disposition = res.headers.get("Content-Disposition") || "";
        const match = disposition.match(/filename="([^"]+)"/);
        const filename = match ? match[1] : `${id}.pdf`;
        const blob = await res.blob();
        return { blob, filename };
      } finally {
        clearTimeout(timer);
      }
    } catch {
      // Server unavailable or slow — fall through to fast client-side generation
    }
  }

  // ── 2. Client-side fallback: html2canvas + jsPDF ─────────────────────────
  let data: any;
  if (typeof invoiceOrId === "string") {
    const res = await fetch(`/api/invoices/${id}`);
    if (!res.ok) throw new Error("Failed to load invoice");
    data = await res.json();
  } else {
    data = invoiceOrId;
  }

  const invoiceNo = data.invoiceNo || data.invoice_no || id;
  const filename = `${invoiceNo}.pdf`;
  const html = await generateInvoiceHTML(data, divisionKey);
  const fullHtml = getDocumentWrapper(html, invoiceNo);

  const iframe = document.createElement("iframe");
  iframe.style.cssText =
    "position:fixed;left:-9999px;top:0;width:794px;height:1123px;border:none;visibility:hidden;";
  document.body.appendChild(iframe);

  try {
    await new Promise<void>((resolve) => {
      iframe.onload = () => resolve();
      iframe.contentDocument!.open();
      iframe.contentDocument!.write(fullHtml);
      iframe.contentDocument!.close();
    });
    await new Promise((r) => setTimeout(r, 400));

    const [{ default: html2canvas }, { default: jsPDF }] = await Promise.all([
      import("html2canvas"),
      import("jspdf"),
    ]);

    const body = iframe.contentDocument!.body;
    body.style.margin = "0";
    const canvas = await html2canvas(body, {
      scale: 2,
      useCORS: true,
      logging: false,
      backgroundColor: "#ffffff",
      windowWidth: 794,
    });

    const imgData = canvas.toDataURL("image/jpeg", 0.95);
    const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
    const pageW = pdf.internal.pageSize.getWidth();
    const pageH = pdf.internal.pageSize.getHeight();
    const imgH = (canvas.height * pageW) / canvas.width;

    let yOffset = 0;
    while (yOffset < imgH) {
      if (yOffset > 0) pdf.addPage();
      pdf.addImage(imgData, "JPEG", 0, -yOffset, pageW, imgH);
      yOffset += pageH;
    }

    return { blob: pdf.output("blob"), filename };
  } finally {
    document.body.removeChild(iframe);
  }
};

// ── Share Invoice PDF ───────────────────────────────────────────────────────
// Handles iOS PWA (user-gesture loss after async), Android Chrome, and desktop.
// Strategy:
//   1. Try Web Share API with the PDF file
//   2. If share throws (iOS PWA gesture loss), open the blob URL in a new tab
//      so the user can share from the browser's native UI
//   3. On desktop (no share API), trigger download
export const shareInvoice = async (
  id: string,
  divisionKey: keyof typeof DIVISIONS,
  invoiceNo: string,
  onLoadingChange?: (loading: boolean) => void
) => {
  onLoadingChange?.(true);
  const tid = toast.loading("Generating PDF…");
  try {
    const { blob, filename } = await generateInvoicePdfBlob(id, divisionKey);
    toast.dismiss(tid);

    // Desktop fallback — no Share API
    if (!navigator.share) {
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      toast.success("PDF downloaded");
      return;
    }

    const file = new File([blob], filename, { type: "application/pdf" });
    const canShareFile = navigator.canShare?.({ files: [file] }) ?? false;

    try {
      if (canShareFile) {
        await navigator.share({ files: [file], title: filename });
      } else {
        await navigator.share({ title: filename, text: `Invoice ${invoiceNo}` });
      }
    } catch (shareErr: any) {
      if (shareErr?.name === "AbortError") return; // User cancelled — not an error

      // iOS PWA: gesture context lost after async PDF fetch — open PDF in new tab
      // so the user can share from Safari's native share button
      const blobUrl = URL.createObjectURL(blob);
      window.open(blobUrl, "_blank");
      setTimeout(() => URL.revokeObjectURL(blobUrl), 30000);
      toast.info("PDF opened — use your browser's share button to send it");
    }
  } catch (err: any) {
    toast.dismiss(tid);
    toast.error("Failed to generate PDF");
  } finally {
    onLoadingChange?.(false);
  }
};

// ── Share several invoice PDFs at once ──────────────────────────────────────
// Builds one PDF per invoice and opens the native share sheet with all files.
// If the browser lost the tap "gesture" while the PDFs were being built
// (iOS / some Android), a toast button lets the user open the share sheet again.
// Without the Share API (desktop), each PDF is downloaded.
export const shareBulkInvoices = async (
  invoiceIds: string[],
  divisionKey: keyof typeof DIVISIONS = "distribution",
  onLoadingChange?: (loading: boolean) => void
) => {
  if (!invoiceIds?.length) {
    toast.error("Select invoices to share");
    return;
  }
  onLoadingChange?.(true);
  const tid = toast.loading(`Generating ${invoiceIds.length} PDF(s)…`);
  try {
    // A few at a time so the server PDF route isn't flooded
    const results: { blob: Blob; filename: string }[] = [];
    for (let i = 0; i < invoiceIds.length; i += 4) {
      const chunk = await Promise.all(
        invoiceIds.slice(i, i + 4).map((id) => generateInvoicePdfBlob(id, divisionKey))
      );
      results.push(...chunk);
      toast.loading(`Generating PDFs… ${results.length}/${invoiceIds.length}`, { id: tid });
    }
    toast.dismiss(tid);

    const files = results.map(
      ({ blob, filename }) => new File([blob], filename, { type: "application/pdf" })
    );

    const downloadAll = () => {
      results.forEach(({ blob, filename }, idx) => {
        setTimeout(() => {
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = filename;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          setTimeout(() => URL.revokeObjectURL(url), 5000);
        }, idx * 300);
      });
      toast.success(`${results.length} PDF(s) downloaded`);
    };

    const canShareFiles = !!navigator.share && (navigator.canShare?.({ files }) ?? false);
    if (!canShareFiles) {
      downloadAll();
      return;
    }

    const doShare = async () => {
      await navigator.share({ files, title: `${files.length} Invoices` });
    };

    try {
      await doShare();
    } catch (err: any) {
      if (err?.name === "AbortError") return; // user cancelled
      // Gesture lost after the async PDF build — ask for one more tap
      toast("PDFs ready", {
        description: `${files.length} invoice PDF(s) ready to share`,
        duration: 20000,
        action: {
          label: "Share",
          onClick: () => {
            doShare().catch((e: any) => {
              if (e?.name !== "AbortError") downloadAll();
            });
          },
        },
      });
    }
  } catch (err) {
    console.error("shareBulkInvoices error:", err);
    toast.dismiss(tid);
    toast.error("Failed to generate invoice PDFs");
  } finally {
    onLoadingChange?.(false);
  }
};

// ── Download — auto-saves PDF, pixel-identical to Print ────────────────────
export const downloadInvoice = async (
  invoiceOrId: string | any,
  divisionKey: keyof typeof DIVISIONS = "distribution"
) => {
  const tid = toast.loading("Generating PDF...");
  try {
    const { blob, filename } = await generateInvoicePdfBlob(
      invoiceOrId,
      divisionKey
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast.dismiss(tid);
    toast.success(`${filename} downloaded`);
  } catch (err: any) {
    console.error("downloadInvoice error:", err);
    toast.dismiss(tid);
    toast.error("Failed to download invoice");
  }
};
