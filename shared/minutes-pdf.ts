import { jsPDF } from "jspdf";
// Fixed metadata makes retries of an export byte-identical for Drive idempotency.
export function minutesPdf(title: string, text: string, year: string, updatedAt: string) {
  const doc = new jsPDF();
  doc.setCreationDate(new Date(Number.isFinite(Date.parse(updatedAt)) ? updatedAt : "2027-01-01T00:00:00Z"));
  doc.setFileId("00000000000000000000000000000001");
  const heading = () => { doc.setTextColor(78, 59, 145).setFont("helvetica", "bold").setFontSize(12); doc.text("AAACLP · Farol", 18, 20); doc.setTextColor(50).setFont("helvetica", "normal").setFontSize(9); doc.text(`Ata · Gestão ${year}`, 18, 27); doc.setDrawColor(180).line(18, 31, 192, 31); };
  heading(); let y = 42;
  doc.setFont("helvetica", "bold").setFontSize(15);
  for (const line of doc.splitTextToSize(title, 174) as string[]) { if (y > 270) { doc.addPage(); heading(); y = 42; doc.setFont("helvetica", "bold").setFontSize(15); } doc.text(line, 18, y); y += 7; }
  y += 5; doc.setFont("helvetica", "normal").setFontSize(11);
  const nextPage = () => { doc.addPage(); heading(); y = 42; doc.setFont("helvetica", "normal").setFontSize(11); };
  for (const paragraph of text.replaceAll("\r\n", "\n").split(/\n{2,}/)) {
    const lines = doc.splitTextToSize(paragraph, 174) as string[];
    // Keep short paragraphs together instead of leaving a continuation alone.
    if (lines.length <= 40 && y + lines.length * 5.5 > 270) nextPage();
    for (const line of lines) { if (y > 270) nextPage(); doc.text(line, 18, y); y += 5.5; }
    y += 3;
  }
  for (let p = 1; p <= doc.getNumberOfPages(); p++) { doc.setPage(p); doc.setFontSize(8).setTextColor(100); doc.text(`${p}/${doc.getNumberOfPages()} · Documento exportado do Farol`, 18, 286); }
  return new Uint8Array(doc.output("arraybuffer"));
}
