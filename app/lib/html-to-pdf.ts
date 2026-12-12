/**
 * html-to-pdf.ts
 * Builds an A4 PDF in the browser from a full HTML document (html2canvas + jsPDF).
 *
 * Replaces the old server-side Puppeteer/Chromium routes, which made every
 * Vercel deployment ~70 MB bigger and used function CPU for each PDF.
 *
 * Each `.invoice-page` / `.a4-sheet` block becomes its own PDF page, so page
 * breaks fall exactly where the print layout puts them (no rows cut in half).
 * Documents without those blocks are captured whole and split at A4 height.
 */

const A4_PX_WIDTH = 794; // 210mm at 96dpi

/** Wait for every <img> in the document to finish (or fail) loading. */
const waitForImages = (doc: Document) =>
  Promise.all(
    Array.from(doc.images).map((img) =>
      img.complete
        ? Promise.resolve()
        : new Promise<void>((resolve) => {
            img.onload = () => resolve();
            img.onerror = () => resolve();
          })
    )
  );

export async function htmlToPdfBlob(fullHtml: string): Promise<Blob> {
  const iframe = document.createElement("iframe");
  iframe.style.cssText = `position:fixed;left:-10000px;top:0;width:${A4_PX_WIDTH}px;height:1123px;border:none;visibility:hidden;`;
  document.body.appendChild(iframe);

  try {
    const doc = iframe.contentDocument!;
    await new Promise<void>((resolve) => {
      iframe.onload = () => resolve();
      doc.open();
      doc.write(fullHtml);
      doc.close();
      // Some browsers don't fire onload for document.write content
      setTimeout(resolve, 1500);
    });
    await waitForImages(doc);
    try {
      await doc.fonts?.ready;
    } catch {
      /* fonts API unavailable — ignore */
    }
    // Let layout settle (flex footers, web fonts)
    await new Promise((r) => setTimeout(r, 150));

    const [{ default: html2canvas }, { default: jsPDF }] = await Promise.all([
      import("html2canvas"),
      import("jspdf"),
    ]);

    const body = doc.body;
    body.style.margin = "0";

    const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4", compress: true });
    const pageW = pdf.internal.pageSize.getWidth();
    const pageH = pdf.internal.pageSize.getHeight();

    // Top-level page blocks only (ignore any nested ones)
    const pageEls = Array.from(
      body.querySelectorAll<HTMLElement>(".invoice-page, .a4-sheet")
    ).filter((el) => !el.parentElement?.closest(".invoice-page, .a4-sheet"));
    const targets = pageEls.length > 0 ? pageEls : [body];

    let first = true;
    for (const el of targets) {
      const canvas = await html2canvas(el, {
        scale: 2,
        useCORS: true,
        logging: false,
        backgroundColor: "#ffffff",
        windowWidth: A4_PX_WIDTH,
      });
      if (canvas.width === 0 || canvas.height === 0) continue;

      const img = canvas.toDataURL("image/jpeg", 0.92);
      const imgH = (canvas.height * pageW) / canvas.width;

      if (imgH <= pageH * 1.04) {
        // One page block -> one PDF page (shrink slightly if a hair too tall)
        if (!first) pdf.addPage();
        first = false;
        if (imgH <= pageH) {
          pdf.addImage(img, "JPEG", 0, 0, pageW, imgH);
        } else {
          const w = (pageW * pageH) / imgH;
          pdf.addImage(img, "JPEG", (pageW - w) / 2, 0, w, pageH);
        }
      } else {
        // Taller than A4 (no page blocks): split at A4 height
        for (let y = 0; y < imgH; y += pageH) {
          if (!first) pdf.addPage();
          first = false;
          pdf.addImage(img, "JPEG", 0, -y, pageW, imgH);
        }
      }
    }

    return pdf.output("blob");
  } finally {
    document.body.removeChild(iframe);
  }
}
