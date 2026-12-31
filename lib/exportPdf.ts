import { monthLabel } from "./dates";

const MARGIN = 40;
const GAP = 14;
const LAYOUT_WIDTH = 700; // px; keeps text the same size from phones and laptops

/** Saves the element's children as an A4 PDF. A child is never split across two pages. */
export async function exportInsightsPdf(container: HTMLElement, month: string) {
  const [{ default: html2canvas }, { default: jsPDF }] = await Promise.all([
    import("html2canvas-pro"), // the "pro" version can read Tailwind 4 colors
    import("jspdf"),
  ]);
  const pdf = new jsPDF({ orientation: "p", unit: "pt", format: "a4", compress: true });
  const width = pdf.internal.pageSize.getWidth() - MARGIN * 2;
  const bottom = pdf.internal.pageSize.getHeight() - MARGIN;

  pdf.setFont("helvetica", "bold").setFontSize(18).text("FinWise Insights", MARGIN, MARGIN + 14);
  pdf.setFont("helvetica", "normal").setFontSize(11).text(monthLabel(month), MARGIN, MARGIN + 32);
  let y = MARGIN + 50;

  for (const block of Array.from(container.children) as HTMLElement[]) {
    const canvas = await html2canvas(block, {
      scale: 2,
      backgroundColor: "#ffffff",
      logging: false,
      onclone: (doc, clone) => {
        doc.documentElement.classList.remove("dark"); // paper is always white
        clone.style.width = `${LAYOUT_WIDTH}px`;
        clone.style.boxShadow = "none";
        // On screen, cards in a row share one height. In the PDF each keeps its own.
        clone.style.alignSelf = "start";
        // The canvas can't draw the wide version of the typeface.
        clone.querySelectorAll<HTMLElement>("h2").forEach((h) => Object.assign(h.style, { fontStretch: "100%", letterSpacing: "normal" }));
        clone.querySelectorAll("li").forEach((li) => (li.style.paddingLeft = "6px"));
      },
    });
    const scale = Math.min(width / canvas.width, (bottom - MARGIN) / canvas.height);
    const height = canvas.height * scale;
    if (y + height > bottom) {
      pdf.addPage();
      y = MARGIN;
    }
    pdf.addImage(canvas.toDataURL("image/png"), "PNG", MARGIN, y, canvas.width * scale, height);
    y += height + GAP;
  }
  pdf.save(`finwise-insights-${month}.pdf`);
}
