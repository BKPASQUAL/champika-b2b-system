/**
 * quotation-print.ts
 * Client-side print & download helpers for quotations.
 */
import { toast } from "sonner";
import { htmlToPdfBlob } from "./html-to-pdf";
import {
  generateQuotationHTML,
  generateHalfPageQuotationHTML,
} from "./quotation-html";
import { getDocumentWrapper, getHalfPageDocumentWrapper, DIVISIONS } from "./invoice-html";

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

// ── Print A4 ───────────────────────────────────────────────────────────────────
export const printQuotation = async (
  quotationOrId: string | any,
  divisionKey: keyof typeof DIVISIONS = "retail",
  showBranding: boolean = true
) => {
  try {
    let data = quotationOrId;
    if (typeof quotationOrId === "string") {
      const tid = toast.loading("Loading quotation...");
      try {
        const res = await fetch(`/api/quotations/${quotationOrId}`);
        if (!res.ok) throw new Error();
        data = await res.json();
        toast.dismiss(tid);
      } catch {
        toast.dismiss(tid);
        toast.error("Failed to load quotation for printing");
        return;
      }
    }
    if (!data) return;
    printHTML(
      getDocumentWrapper(
        await generateQuotationHTML(data, divisionKey, "", showBranding),
        data.quotationNo || "Quotation"
      )
    );
  } catch {
    toast.error("Failed to print quotation");
  }
};

// ── Print A5 (Half-page) ────────────────────────────────────────────────────
export const printHalfPageQuotation = async (
  quotationOrId: string | any,
  divisionKey: keyof typeof DIVISIONS = "retail",
  showBranding: boolean = true
) => {
  try {
    let data = quotationOrId;
    if (typeof quotationOrId === "string") {
      const tid = toast.loading("Loading quotation...");
      try {
        const res = await fetch(`/api/quotations/${quotationOrId}`);
        if (!res.ok) throw new Error();
        data = await res.json();
        toast.dismiss(tid);
      } catch {
        toast.dismiss(tid);
        toast.error("Failed to load quotation for printing");
        return;
      }
    }
    if (!data) return;
    printHTML(
      getHalfPageDocumentWrapper(
        await generateHalfPageQuotationHTML(data, divisionKey, "", showBranding),
        data.quotationNo || "Quotation"
      )
    );
  } catch {
    toast.error("Failed to print quotation");
  }
};

// ── Generate PDF Blob ───────────────────────────────────────────────────────
export const generateQuotationPdfBlob = async (
  quotationOrId: string | any,
  divisionKey: keyof typeof DIVISIONS = "retail",
  showBranding: boolean = true
): Promise<{ blob: Blob; filename: string }> => {
  const id =
    typeof quotationOrId === "string"
      ? quotationOrId
      : quotationOrId.id || quotationOrId._id;

  // Built in the browser (html2canvas + jsPDF) — no server/Chromium involved
  let data: any;
  if (typeof quotationOrId === "string") {
    const res = await fetch(`/api/quotations/${id}`);
    if (!res.ok) throw new Error("Failed to load quotation");
    data = await res.json();
  } else {
    data = quotationOrId;
  }

  const quotationNo = data.quotationNo || data.quotation_no || id;
  const html = await generateQuotationHTML(data, divisionKey, "", showBranding);
  const blob = await htmlToPdfBlob(getDocumentWrapper(html, quotationNo));
  return { blob, filename: `${quotationNo}.pdf` };
};

// ── Share Quotation PDF ─────────────────────────────────────────────────────
export const shareQuotation = async (
  id: string,
  divisionKey: keyof typeof DIVISIONS = "retail",
  quotationNo: string,
  onLoadingChange?: (loading: boolean) => void,
  showBranding: boolean = true,
  /** Text sent with the PDF (e.g. WhatsApp caption with the total). */
  message?: string
) => {
  onLoadingChange?.(true);
  const tid = toast.loading("Generating PDF…");
  const copyMessage = async () => {
    if (!message) return false;
    try {
      await navigator.clipboard.writeText(message);
      return true;
    } catch {
      return false;
    }
  };
  try {
    const { blob, filename } = await generateQuotationPdfBlob(id, divisionKey, showBranding);
    toast.dismiss(tid);

    // Desktop fallback
    if (!navigator.share) {
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      toast.success((await copyMessage()) ? "PDF downloaded · message with the total copied — paste it in WhatsApp" : "PDF downloaded");
      return;
    }

    const file = new File([blob], filename, { type: "application/pdf" });
    const canShareFile = navigator.canShare?.({ files: [file] }) ?? false;

    try {
      if (canShareFile) {
        await navigator.share({ files: [file], title: filename, ...(message ? { text: message } : {}) });
      } else {
        await navigator.share({ title: filename, text: message || `Quotation ${quotationNo}` });
      }
    } catch (shareErr: any) {
      if (shareErr?.name === "AbortError") return;
      const blobUrl = URL.createObjectURL(blob);
      window.open(blobUrl, "_blank");
      setTimeout(() => URL.revokeObjectURL(blobUrl), 30000);
      const copied = await copyMessage();
      toast.info(copied ? "PDF opened — message with the total copied, paste it when you send" : "PDF opened — use your browser's share button to send it");
    }
  } catch (err: any) {
    toast.dismiss(tid);
    toast.error("Failed to generate PDF");
  } finally {
    onLoadingChange?.(false);
  }
};

// ── Download PDF ────────────────────────────────────────────────────────────
export const downloadQuotation = async (
  quotationOrId: string | any,
  divisionKey: keyof typeof DIVISIONS = "retail",
  showBranding: boolean = true
) => {
  const tid = toast.loading("Generating PDF...");
  try {
    const { blob, filename } = await generateQuotationPdfBlob(
      quotationOrId,
      divisionKey,
      showBranding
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
    console.error("downloadQuotation error:", err);
    toast.dismiss(tid);
    toast.error("Failed to download quotation");
  }
};
