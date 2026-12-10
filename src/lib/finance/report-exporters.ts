"use client";

import { formatIdr } from "@/lib/finance/format";
import { hasReportSection, reportFileStem } from "@/lib/finance/reporting";
import { getTransactionKind, getTransactionTitle } from "@/lib/finance/transaction-labels";
import type { ReportOptions, ReportSection, ReportSnapshot } from "@/lib/finance/types";

type Text = Record<string, string>;

function words(locale: "id" | "en"): Text {
  return locale === "id" ? {
    report: "Laporan Keuangan", period: "Periode", generated: "Dibuat", noData: "Tidak ada data untuk periode ini.",
    summary: "Ringkasan", transactions: "Transaksi", categories: "Pengeluaran per Kategori", accounts: "Akun", debt: "Utang", financialPlan: "Rencana Keuangan", personalAssets: "Aset Pribadi", exitPlan: "Rencana Keluar",
    income: "Pemasukan", spending: "Total pengeluaran", savings: "Alokasi tabungan", borrowing: "Dana pinjaman", investmentProceeds: "Hasil investasi", remaining: "Sisa setelah alokasi", assets: "Total aset", liabilities: "Total utang", netWorth: "Kekayaan bersih",
    date: "Tanggal", name: "Nama", type: "Tipe", description: "Keterangan", account: "Akun", amount: "Nominal", category: "Kategori", balance: "Saldo", outstanding: "Sisa utang", monthlyPayment: "Cicilan bulanan", status: "Status", active: "Aktif", disposed: "Tidak dimiliki lagi", value: "Nilai", liquidation: "Estimasi likuidasi", cycle: "Siklus", expectedIncome: "Target pemasukan", outgoing: "Total kebutuhan", planRemaining: "Sisa rencana", debtPayment: "Pembayaran utang", planned: "Target", paid: "Sudah dibayar", unpaid: "Sisa target", exitBalance: "Saldo exit", projected: "Proyeksi", actual: "Aktual", incomeVsSpending: "Pemasukan vs Pengeluaran",
  } : {
    report: "Financial Report", period: "Period", generated: "Generated", noData: "No data for this period.",
    summary: "Summary", transactions: "Transactions", categories: "Expenses by Category", accounts: "Accounts", debt: "Debt", financialPlan: "Financial Plan", personalAssets: "Personal Assets", exitPlan: "Exit Plan",
    income: "Income", spending: "Total spending", savings: "Savings allocation", borrowing: "Borrowing proceeds", investmentProceeds: "Investment proceeds", remaining: "Remaining after allocation", assets: "Total assets", liabilities: "Total debt", netWorth: "Net worth",
    date: "Date", name: "Name", type: "Type", description: "Description", account: "Account", amount: "Amount", category: "Category", balance: "Balance", outstanding: "Outstanding", monthlyPayment: "Monthly payment", status: "Status", active: "Active", disposed: "No longer owned", value: "Value", liquidation: "Liquidation estimate", cycle: "Cycle", expectedIncome: "Expected income", outgoing: "Total outgoing", planRemaining: "Plan remaining", debtPayment: "Debt payment", planned: "Planned", paid: "Paid", unpaid: "Unpaid", exitBalance: "Exit balance", projected: "Projected", actual: "Actual", incomeVsSpending: "Income vs Spending",
  };
}

function dateLabel(date: string, locale: "id" | "en") {
  return new Intl.DateTimeFormat(locale === "id" ? "id-ID" : "en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`));
}

function createdLabel(value: string, locale: "id" | "en") {
  return new Intl.DateTimeFormat(locale === "id" ? "id-ID" : "en-GB", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

export type ReportTable = { section: ReportSection; title: string; columns: string[]; rows: Array<Array<string | number>> };

function transactionKind(item: ReportSnapshot["transactions"][number], locale: "id" | "en") {
  const label = getTransactionKind(item);
  if (locale === "en") return label;
  return ({ Income: "Pemasukan", Expense: "Pengeluaran", Transfer: "Transfer", Investment: "Investasi", "Debt payment": "Pembayaran utang", Borrowing: "Pinjaman", "Buy investment": "Beli investasi", "Sell investment": "Jual investasi", "Investment redemption": "Pencairan investasi" } as Record<string, string>)[label] ?? label;
}
function accountType(value: string, locale: "id" | "en") { return locale === "id" ? value === "asset" ? "Aset" : "Kewajiban" : value; }

export function reportTables(snapshot: ReportSnapshot, options: ReportOptions): ReportTable[] {
  const text = words(snapshot.locale);
  const tables: ReportTable[] = [];
  if (hasReportSection(options, "transactions")) tables.push({ section: "transactions", title: text.transactions, columns: [text.date, text.type, text.description, text.account, text.amount], rows: snapshot.transactions.map((item) => [dateLabel(item.date, snapshot.locale), transactionKind(item, snapshot.locale), getTransactionTitle(item), item.accountLabel, item.amount]) });
  if (hasReportSection(options, "categories")) tables.push({ section: "categories", title: text.categories, columns: [text.category, text.amount], rows: snapshot.summary.expenseByCategory.map((item) => [item.category.name, item.amount]) });
  if (hasReportSection(options, "accounts")) tables.push({ section: "accounts", title: text.accounts, columns: [text.name, text.type, text.balance], rows: snapshot.accounts.map((item) => [item.name, accountType(item.type, snapshot.locale), item.currentBalance]) });
  if (hasReportSection(options, "debt")) tables.push({ section: "debt", title: text.debt, columns: [text.name, text.type, text.outstanding, text.monthlyPayment], rows: snapshot.debts.map((item) => [item.providerName, item.type.replaceAll("_", " "), item.outstanding, item.monthlyPayment ?? 0]) });
  if (hasReportSection(options, "financial-plan")) tables.push({ section: "financial-plan", title: text.financialPlan, columns: [text.cycle, text.expectedIncome, text.outgoing, text.planRemaining, text.debt, text.planned, text.paid, text.unpaid], rows: snapshot.financialPlanCycles.flatMap((item) => item.debtPayments.length ? item.debtPayments.map((payment) => [item.range.label, item.income, item.outgoingTotal, item.remaining, payment.debt.providerName, payment.plannedAmount, payment.actualAmount, payment.unpaidAmount]) : [[item.range.label, item.income, item.outgoingTotal, item.remaining, "—", 0, 0, 0]]) });
  if (hasReportSection(options, "personal-assets")) tables.push({ section: "personal-assets", title: text.personalAssets, columns: [text.name, text.type, text.status, text.value, text.liquidation], rows: snapshot.personalAssets.map((item) => [item.name, item.type, item.status === "active" ? text.active : text.disposed, item.marketValue, item.isLiquidatable ? item.liquidationValue : 0]) });
  if (hasReportSection(options, "exit-plan")) tables.push({ section: "exit-plan", title: text.exitPlan, columns: [text.cycle, text.debtPayment, text.outstanding, text.exitBalance], rows: snapshot.contractExitProjection.map((item) => [item.label, item.debtPayment, item.debtOutstanding, item.exitBalance]) });
  return tables;
}

function summaryRows(snapshot: ReportSnapshot) {
  const text = words(snapshot.locale); const summary = snapshot.summary;
  return [[text.income, summary.incomeTotal], [text.spending, summary.spendingTotal], [text.savings, summary.savingsAllocationTotal], [text.borrowing, summary.borrowingProceeds], [text.investmentProceeds, summary.investmentProceeds], [text.remaining, summary.incomeTotal + summary.borrowingProceeds + summary.investmentProceeds - summary.spendingTotal - summary.savingsAllocationTotal], [text.assets, summary.assetTotal], [text.liabilities, summary.liabilityTotal], [text.netWorth, summary.netWorth]] as Array<[string, number]>;
}

export function buildMarkdownReport(snapshot: ReportSnapshot, options: ReportOptions) {
  const text = words(snapshot.locale);
  const lines = [`# FinTrack — ${text.report}`, "", `**${snapshot.ownerName}**`, `- ${text.period}: ${snapshot.range.label}`, `- ${text.generated}: ${createdLabel(snapshot.createdAt, snapshot.locale)}`, ""];
  if (hasReportSection(options, "summary")) {
    lines.push(`## ${text.summary}`, "", "| Metric | Value |", "| --- | ---: |");
    lines.push(...summaryRows(snapshot).map(([label, value]) => `| ${label} | ${formatIdr(value)} |`), "");
  }
  for (const table of reportTables(snapshot, options)) {
    lines.push(`## ${table.title}`, "");
    if (!table.rows.length) { lines.push(text.noData, ""); continue; }
    lines.push(`| ${table.columns.join(" | ")} |`, `| ${table.columns.map(() => "---").join(" | ")} |`);
    lines.push(...table.rows.map((row) => `| ${row.map((cell) => typeof cell === "number" ? formatIdr(cell) : cell.replaceAll("|", "\\|")).join(" | ")} |`), "");
  }
  return lines.join("\n");
}

function download(content: BlobPart, filename: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a"); link.href = url; link.download = filename; link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 500);
}

export function downloadMarkdownReport(snapshot: ReportSnapshot, options: ReportOptions) {
  download(buildMarkdownReport(snapshot, options), `${reportFileStem(snapshot)}.md`, "text/markdown;charset=utf-8");
}

export async function downloadExcelReport(snapshot: ReportSnapshot, options: ReportOptions) {
  const { strToU8, zipSync } = await import("fflate"); const text = words(snapshot.locale);
  const summary = [["FinTrack", text.report], ["", ""], [text.period, snapshot.range.label], [text.generated, createdLabel(snapshot.createdAt, snapshot.locale)], ["", ""], ...summaryRows(snapshot)];
  const sheets: Array<{ name: string; rows: Array<Array<string | number>> }> = [{ name: "Summary", rows: summary }];
  for (const table of reportTables(snapshot, options)) {
    const name = ({ transactions: "Transactions", categories: "Categories", accounts: "Accounts", debt: "Debt", "financial-plan": "Financial Plan", "personal-assets": "Personal Assets", "exit-plan": "Exit Plan" } as Record<string, string>)[table.section];
    sheets.push({ name, rows: [table.columns, ...table.rows] });
  }
  const archive: Record<string, Uint8Array> = {
    "[Content_Types].xml": strToU8(contentTypes(sheets.length)),
    "_rels/.rels": strToU8(rootRelationships()),
    "xl/workbook.xml": strToU8(workbookXml(sheets)),
    "xl/_rels/workbook.xml.rels": strToU8(workbookRelationships(sheets.length)),
    "xl/styles.xml": strToU8(stylesXml()),
  };
  sheets.forEach((sheet, index) => { archive[`xl/worksheets/sheet${index + 1}.xml`] = strToU8(worksheetXml(sheet.rows)); });
  download(zipSync(archive, { level: 6 }), `${reportFileStem(snapshot)}.xlsx`, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
}

function xml(value: string) { return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&apos;"); }
function columnName(index: number) { let value = index + 1; let result = ""; while (value) { const rest = (value - 1) % 26; result = String.fromCharCode(65 + rest) + result; value = Math.floor((value - 1) / 26); } return result; }
function contentTypes(count: number) { return `<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${Array.from({ length: count }, (_, index) => `<Override PartName="/xl/worksheets/sheet${index + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}</Types>`; }
function rootRelationships() { return `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`; }
function workbookRelationships(count: number) { return `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${Array.from({ length: count }, (_, index) => `<Relationship Id="rId${index + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${index + 1}.xml"/>`).join("")}<Relationship Id="rId${count + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`; }
function workbookXml(sheets: Array<{ name: string }>) { return `<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets.map((sheet, index) => `<sheet name="${xml(sheet.name.slice(0, 31))}" sheetId="${index + 1}" r:id="rId${index + 1}"/>`).join("")}</sheets></workbook>`; }
function stylesXml() { return `<?xml version="1.0" encoding="UTF-8"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Aptos"/></font><font><b/><sz val="11"/><name val="Aptos"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf xfId="0"/><xf xfId="0" applyFont="1" fontId="1"/></cellXfs></styleSheet>`; }
function worksheetXml(rows: Array<Array<string | number>>) {
  const widths = Array.from({ length: Math.max(1, ...rows.map((row) => row.length)) }, (_, index) => Math.min(48, Math.max(14, ...rows.map((row) => String(row[index] ?? "").length + 2))));
  const cells = rows.map((row, rowIndex) => `<row r="${rowIndex + 1}">${row.map((value, columnIndex) => { const reference = `${columnName(columnIndex)}${rowIndex + 1}`; return typeof value === "number" ? `<c r="${reference}"${rowIndex === 0 ? " s=\"1\"" : ""}><v>${value}</v></c>` : `<c r="${reference}" t="inlineStr"${rowIndex === 0 ? " s=\"1\"" : ""}><is><t>${xml(String(value))}</t></is></c>`; }).join("")}</row>`).join("");
  return `<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cols>${widths.map((width, index) => `<col min="${index + 1}" max="${index + 1}" width="${width}" customWidth="1"/>`).join("")}</cols><sheetData>${cells}</sheetData></worksheet>`;
}

function money(value: number) { return formatIdr(value).replace("Rp ", "Rp "); }

export async function downloadPdfReport(snapshot: ReportSnapshot, options: ReportOptions) {
  const { jsPDF } = await import("jspdf"); const text = words(snapshot.locale); const doc = new jsPDF({ unit: "pt", format: "a4" });
  const width = doc.internal.pageSize.getWidth(); const height = doc.internal.pageSize.getHeight(); const margin = 42; let y = margin;
  const nextPage = (needed = 18) => { if (y + needed <= height - margin) return; doc.addPage(); y = margin; };
  const line = (value: string, size = 10, color: [number, number, number] = [51, 65, 85]) => { nextPage(size + 10); doc.setFontSize(size); doc.setTextColor(...color); const rows = doc.splitTextToSize(value, width - margin * 2); doc.text(rows, margin, y); y += rows.length * (size + 4); };
  const heading = (value: string) => { nextPage(36); y += 10; doc.setFontSize(15); doc.setTextColor(6, 78, 59); doc.setFont("helvetica", "bold"); doc.text(value, margin, y); y += 18; doc.setDrawColor(209, 250, 229); doc.line(margin, y, width - margin, y); y += 15; doc.setFont("helvetica", "normal"); };
  doc.setFillColor(6, 78, 59); doc.roundedRect(margin, y, width - margin * 2, 88, 14, 14, "F");
  doc.setTextColor(255, 255, 255); doc.setFont("helvetica", "bold"); doc.setFontSize(19); doc.text("FinTrack", margin + 18, y + 30); doc.setFontSize(11); doc.text(text.report, margin + 18, y + 49); doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.text(snapshot.ownerName, margin + 18, y + 69); doc.text(`${text.period}: ${snapshot.range.label}`, width - margin - 18, y + 69, { align: "right" }); y += 110;
  line(`${text.generated}: ${createdLabel(snapshot.createdAt, snapshot.locale)}`, 9, [100, 116, 139]);
  if (hasReportSection(options, "summary")) {
    heading(text.summary); const metrics = summaryRows(snapshot);
    for (let index = 0; index < metrics.length; index += 2) {
      nextPage(43); const pair = metrics.slice(index, index + 2); pair.forEach(([label, amount], offset) => { const x = margin + offset * ((width - margin * 2 + 10) / 2); doc.setFillColor(248, 250, 252); doc.roundedRect(x, y, (width - margin * 2 - 10) / 2, 38, 8, 8, "F"); doc.setTextColor(100, 116, 139); doc.setFontSize(8); doc.text(label, x + 10, y + 14); doc.setTextColor(15, 23, 42); doc.setFont("helvetica", "bold"); doc.setFontSize(10); doc.text(money(amount), x + 10, y + 29); doc.setFont("helvetica", "normal"); }); y += 45;
    }
    y += 3;
    drawIncomeChart(doc, snapshot, text, margin, width, height, () => y, (value) => { y = value; });
  }
  if (hasReportSection(options, "categories")) drawCategoryChart(doc, snapshot, text, margin, width, height, () => y, (value) => { y = value; });
  for (const table of reportTables(snapshot, options)) {
    heading(table.title);
    if (!table.rows.length) { line(text.noData); continue; }
    drawTable(doc, table.columns, table.rows, margin, width, height, () => y, (value) => { y = value; });
  }
  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page += 1) { doc.setPage(page); doc.setTextColor(148, 163, 184); doc.setFontSize(8); doc.text(`FinTrack · ${page}/${pages}`, width - margin, height - 20, { align: "right" }); }
  doc.save(`${reportFileStem(snapshot)}.pdf`);
}

function drawIncomeChart(doc: InstanceType<typeof import("jspdf")["jsPDF"]>, snapshot: ReportSnapshot, text: Text, margin: number, width: number, height: number, getY: () => number, setY: (value: number) => void) {
  let y = getY(); if (y + 120 > height - margin) { doc.addPage(); y = margin; }
  doc.setFont("helvetica", "bold"); doc.setTextColor(15, 23, 42); doc.setFontSize(11); doc.text(text.incomeVsSpending, margin, y + 12); doc.setFont("helvetica", "normal");
  const items: Array<[string, number, [number, number, number]]> = [[text.income, snapshot.summary.incomeTotal, [16, 185, 129]], [text.spending, snapshot.summary.spendingTotal, [251, 113, 133]]]; const max = Math.max(1, ...items.map((item) => item[1]));
  items.forEach(([label, amount, color], index) => { const top = y + 28 + index * 39; doc.setTextColor(71, 85, 105); doc.setFontSize(9); doc.text(label, margin, top); doc.setFillColor(241, 245, 249); doc.roundedRect(margin + 86, top - 8, width - margin * 2 - 170, 10, 5, 5, "F"); doc.setFillColor(...color); doc.roundedRect(margin + 86, top - 8, (width - margin * 2 - 170) * amount / max, 10, 5, 5, "F"); doc.setTextColor(15, 23, 42); doc.text(money(amount), width - margin, top, { align: "right" }); });
  setY(y + 105);
}

function drawCategoryChart(doc: InstanceType<typeof import("jspdf")["jsPDF"]>, snapshot: ReportSnapshot, text: Text, margin: number, width: number, height: number, getY: () => number, setY: (value: number) => void) {
  const entries = snapshot.summary.expenseByCategory.slice(0, 6); if (!entries.length) return; let y = getY(); if (y + 50 + entries.length * 27 > height - margin) { doc.addPage(); y = margin; }
  doc.setFont("helvetica", "bold"); doc.setTextColor(15, 23, 42); doc.setFontSize(11); doc.text(text.categories, margin, y + 12); doc.setFont("helvetica", "normal"); const max = Math.max(1, ...entries.map((item) => item.amount));
  entries.forEach((item, index) => { const top = y + 29 + index * 24; doc.setTextColor(71, 85, 105); doc.setFontSize(8); doc.text(item.category.name.slice(0, 19), margin, top); doc.setFillColor(236, 253, 245); doc.roundedRect(margin + 105, top - 7, width - margin * 2 - 195, 8, 4, 4, "F"); doc.setFillColor(16, 185, 129); doc.roundedRect(margin + 105, top - 7, (width - margin * 2 - 195) * item.amount / max, 8, 4, 4, "F"); doc.setTextColor(15, 23, 42); doc.text(money(item.amount), width - margin, top, { align: "right" }); }); setY(y + 45 + entries.length * 24);
}

function drawTable(doc: InstanceType<typeof import("jspdf")["jsPDF"]>, columns: string[], rows: Array<Array<string | number>>, margin: number, width: number, height: number, getY: () => number, setY: (value: number) => void) {
  let y = getY(); const usable = width - margin * 2; const columnWidth = usable / columns.length; const header = () => { if (y + 27 > height - margin) { doc.addPage(); y = margin; } doc.setFillColor(241, 245, 249); doc.rect(margin, y, usable, 21, "F"); doc.setFont("helvetica", "bold"); doc.setTextColor(71, 85, 105); doc.setFontSize(7); columns.forEach((column, index) => doc.text(column.slice(0, 19), margin + index * columnWidth + 4, y + 13)); doc.setFont("helvetica", "normal"); y += 21; };
  header(); rows.forEach((row) => { const cells = row.map((cell) => typeof cell === "number" ? money(cell) : cell); const cellLines = cells.map((cell) => doc.splitTextToSize(String(cell), columnWidth - 8)); const rowHeight = Math.max(18, ...cellLines.map((lines) => lines.length * 9 + 8)); if (y + rowHeight > height - margin) { doc.addPage(); y = margin; header(); } doc.setTextColor(51, 65, 85); doc.setFontSize(7.5); cellLines.forEach((lines, index) => doc.text(lines, margin + index * columnWidth + 4, y + 11)); doc.setDrawColor(241, 245, 249); doc.line(margin, y + rowHeight, width - margin, y + rowHeight); y += rowHeight; }); setY(y + 5);
}

