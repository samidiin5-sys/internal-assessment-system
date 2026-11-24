import "server-only";

import PDFDocument from "pdfkit";
// Explicitly require pdfkit standard font CJS entrypoints so Next.js / Vercel
// Output File Tracing bundles standard-fonts/*.cjs and chunks into serverless functions
// (pdfkit.node.mjs loads ./standard-fonts/*.cjs via createRequire at runtime).
/* eslint-disable @typescript-eslint/no-require-imports */
void require("pdfkit/standard-fonts/Helvetica");
void require("pdfkit/standard-fonts/HelveticaBold");
void require("pdfkit/standard-fonts/HelveticaOblique");
/* eslint-enable @typescript-eslint/no-require-imports */
import type {
  ReportAttemptRow,
  ReportDataset,
  ReportDiscQuestionDetail,
  ReportOtherQuestionDetail,
} from "@/lib/services/report-dataset";
import { formatIndonesianDate } from "@/lib/services/report-dataset";

const COLORS = {
  navy: "#142D50",
  navyLight: "#2B4C7E",
  softGray: "#F7F9FC",
  cardBorder: "#D9E2EC",
  slateDark: "#1E293B",
  slateMuted: "#64748B",
  white: "#FFFFFF",
  amberBg: "#FEF3C7",
  amberText: "#78350F",
  emeraldBg: "#D1FAE5",
  emeraldText: "#065F46",
  redText: "#B91C1C",
  redBg: "#FEE2E2",
  badgeNeutralBg: "#E2E8F0",
};

const PAGE_MARGIN = 40;
const FOOTER_HEIGHT = 32;

/**
 * Strips characters outside standard WinAnsi range so built-in Helvetica
 * fonts never render corrupted glyphs or tofu boxes in Bahasa Indonesia text.
 */
function sanitizePdfText(input: string | null | undefined): string {
  if (!input) return "";
  return String(input)
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/\t/g, "  ")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2014/g, "-")
    .replace(/\u2013/g, "-")
    .replace(/\u2026/g, "...")
    .replace(/\u2022/g, "-")
    // Remove unsupported control characters & surrogate emoji pairs
    .replace(/[^\x20-\x7E\xA0-\xFF\n]/g, "");
}

/**
 * Draws a crisp vector checkmark (zero font glyph dependency).
 */
function drawVectorCheckmark(
  doc: PDFKit.PDFDocument,
  cx: number,
  cy: number,
  color: string,
) {
  doc
    .save()
    .lineWidth(1.8)
    .lineCap("round")
    .lineJoin("round")
    .strokeColor(color)
    .moveTo(cx - 4, cy + 0.5)
    .lineTo(cx - 1.2, cy + 3.5)
    .lineTo(cx + 4.5, cy - 3.2)
    .stroke()
    .restore();
}

function getUsableWidth(doc: PDFKit.PDFDocument): number {
  return doc.page.width - PAGE_MARGIN * 2;
}

function getBottomLimit(doc: PDFKit.PDFDocument): number {
  return doc.page.height - PAGE_MARGIN - FOOTER_HEIGHT;
}

function drawDocumentHeader(
  doc: PDFKit.PDFDocument,
  dataset: ReportDataset,
  subtitle: string,
): number {
  const usableWidth = getUsableWidth(doc);
  const startX = PAGE_MARGIN;
  let y = PAGE_MARGIN;

  // Top Navy accent bar
  doc.rect(startX, y, usableWidth, 4).fill(COLORS.navy);
  y += 12;

  let textStartX = startX;
  const logoSize = 38;
  if (dataset.branding.logoBuffer) {
    try {
      doc.image(dataset.branding.logoBuffer, startX, y, {
        fit: [logoSize, logoSize],
        align: "center",
        valign: "center",
      });
      textStartX = startX + logoSize + 12;
    } catch {
      // Ignore invalid logo buffer cleanly; text header still renders cleanly
    }
  }

  doc
    .font("Helvetica-Bold")
    .fontSize(10)
    .fillColor(COLORS.navyLight)
    .text(sanitizePdfText(dataset.branding.platformName), textStartX, y, {
      width: usableWidth - (textStartX - startX),
    });

  doc
    .font("Helvetica-Bold")
    .fontSize(16)
    .fillColor(COLORS.navy)
    .text(sanitizePdfText(subtitle), textStartX, y + 14, {
      width: usableWidth - (textStartX - startX),
    });

  doc
    .font("Helvetica")
    .fontSize(8.5)
    .fillColor(COLORS.slateMuted)
    .text(
      `Dibuat pada: ${sanitizePdfText(dataset.generatedAtWib)}`,
      textStartX,
      y + 34,
      {
        width: usableWidth - (textStartX - startX),
      },
    );

  y += 52;

  // Divider line
  doc
    .strokeColor(COLORS.cardBorder)
    .lineWidth(0.8)
    .moveTo(startX, y)
    .lineTo(startX + usableWidth, y)
    .stroke();

  return y + 12;
}

function drawFilterBanner(
  doc: PDFKit.PDFDocument,
  dataset: ReportDataset,
  startY: number,
): number {
  const usableWidth = getUsableWidth(doc);
  const x = PAGE_MARGIN;
  const f = dataset.filterSummary;

  const line1 = `Assessment: ${f.assessmentLabel}   |   Jabatan: ${f.jobPositionLabel}   |   Peserta: ${f.participantLabel}   |   Status: ${f.statusLabel}`;
  const line2 = `Rentang Tanggal: ${f.dateRangeLabel}   |   Detail: ${f.detailLevelLabel}   |   Cakupan: ${f.retakeScopeLabel}`;

  const textWidth = usableWidth - 20;
  doc.font("Helvetica").fontSize(8);
  const h1 = doc.heightOfString(sanitizePdfText(line1), { width: textWidth });
  const h2 = doc.heightOfString(sanitizePdfText(line2), { width: textWidth });
  const boxHeight = Math.max(34, h1 + h2 + 14);

  doc
    .roundedRect(x, startY, usableWidth, boxHeight, 4)
    .fillAndStroke(COLORS.softGray, COLORS.cardBorder);

  doc
    .font("Helvetica")
    .fontSize(8)
    .fillColor(COLORS.slateDark)
    .text(sanitizePdfText(line1), x + 10, startY + 7, { width: textWidth });

  doc
    .font("Helvetica")
    .fontSize(8)
    .fillColor(COLORS.slateMuted)
    .text(sanitizePdfText(line2), x + 10, startY + 9 + h1, {
      width: textWidth,
    });

  return startY + boxHeight + 12;
}

function drawSummaryCards(
  doc: PDFKit.PDFDocument,
  dataset: ReportDataset,
  startY: number,
): number {
  const usableWidth = getUsableWidth(doc);
  const x = PAGE_MARGIN;
  const gap = 8;

  const cards = [
    { label: "Peserta Unik", value: String(dataset.summary.uniqueParticipants) },
    { label: "Total Pengerjaan", value: String(dataset.summary.totalAttempts) },
    { label: "Selesai Normal", value: String(dataset.summary.submittedAttempts) },
    {
      label: "Sedang Mengerjakan",
      value: String(dataset.summary.inProgressAttempts),
    },
    { label: "Waktu Habis", value: String(dataset.summary.timeExpiredAttempts) },
    {
      label: "Menunggu Verifikasi",
      value: String(dataset.summary.pendingVerifications),
    },
  ];

  const cardWidth = (usableWidth - gap * (cards.length - 1)) / cards.length;
  const cardHeight = 46;

  cards.forEach((card, idx) => {
    const cx = x + idx * (cardWidth + gap);
    doc
      .roundedRect(cx, startY, cardWidth, cardHeight, 4)
      .fillAndStroke(COLORS.white, COLORS.cardBorder);

    doc
      .font("Helvetica")
      .fontSize(7.5)
      .fillColor(COLORS.slateMuted)
      .text(sanitizePdfText(card.label), cx + 8, startY + 8, {
        width: cardWidth - 16,
      });

    doc
      .font("Helvetica-Bold")
      .fontSize(14)
      .fillColor(COLORS.navy)
      .text(card.value, cx + 8, startY + 23, {
        width: cardWidth - 16,
      });
  });

  return startY + cardHeight + 14;
}

function drawRecapTable(
  doc: PDFKit.PDFDocument,
  dataset: ReportDataset,
  startY: number,
): number {
  const usableWidth = getUsableWidth(doc);
  const x = PAGE_MARGIN;
  const bottomLimit = getBottomLimit(doc);

  const colDefs = [
    { label: "No.", width: 32, align: "center" as const },
    { label: "Nama Peserta", width: 155, align: "left" as const },
    { label: "Jabatan", width: 120, align: "left" as const },
    { label: "Tanggal Tes", width: 78, align: "center" as const },
    { label: "Assessment & Versi", width: 155, align: "left" as const },
    { label: "Status", width: 112, align: "left" as const },
    {
      label: "Progres",
      width: usableWidth - (32 + 155 + 120 + 78 + 155 + 112),
      align: "center" as const,
    },
  ];

  const drawTableHeader = (yPos: number): number => {
    const headerHeight = 24;
    doc.rect(x, yPos, usableWidth, headerHeight).fill(COLORS.navy);

    let cursorX = x;
    doc.font("Helvetica-Bold").fontSize(8.5).fillColor(COLORS.white);
    for (const col of colDefs) {
      doc.text(col.label, cursorX + 5, yPos + 7, {
        width: col.width - 10,
        align: col.align,
      });
      cursorX += col.width;
    }
    return yPos + headerHeight;
  };

  let y = startY;
  doc
    .font("Helvetica-Bold")
    .fontSize(11)
    .fillColor(COLORS.navy)
    .text("Daftar Rekap Peserta & Pengerjaan", x, y);
  y += 16;

  if (dataset.rows.length === 0) {
    doc
      .roundedRect(x, y, usableWidth, 42, 4)
      .fillAndStroke(COLORS.softGray, COLORS.cardBorder);
    doc
      .font("Helvetica")
      .fontSize(9)
      .fillColor(COLORS.slateMuted)
      .text(
        "Tidak ada data peserta yang cocok dengan filter laporan yang dipilih.",
        x + 12,
        y + 15,
        { width: usableWidth - 24 },
      );
    return y + 52;
  }

  y = drawTableHeader(y);

  dataset.rows.forEach((row, idx) => {
    const assessmentText = row.versionNumber
      ? `${row.assessmentTitle} (v${row.versionNumber}${
          dataset.request.includeRetakeHistory && row.attemptNumber
            ? ` - Att #${row.attemptNumber}${row.isPrimary ? " Utama" : ""}`
            : ""
        })`
      : row.assessmentTitle;

    const progressText =
      row.totalQuestions > 0
        ? `${row.answeredCount} / ${row.totalQuestions}`
        : "-";

    const cells = [
      String(idx + 1),
      sanitizePdfText(row.fullName),
      sanitizePdfText(row.jobPosition),
      formatIndonesianDate(row.testDate),
      sanitizePdfText(assessmentText),
      sanitizePdfText(row.statusLabel),
      progressText,
    ];

    doc.font("Helvetica").fontSize(8.5);
    let maxHeight = 16;
    cells.forEach((val, cIdx) => {
      const h = doc.heightOfString(val, {
        width: colDefs[cIdx]!.width - 10,
      });
      if (h > maxHeight) maxHeight = h;
    });

    const rowHeight = Math.max(22, maxHeight + 10);

    if (y + rowHeight > bottomLimit) {
      doc.addPage();
      y = PAGE_MARGIN;
      y = drawTableHeader(y);
    }

    if (idx % 2 === 1) {
      doc.rect(x, y, usableWidth, rowHeight).fill(COLORS.softGray);
    }

    doc
      .strokeColor(COLORS.cardBorder)
      .lineWidth(0.5)
      .rect(x, y, usableWidth, rowHeight)
      .stroke();

    let cursorX = x;
    cells.forEach((val, cIdx) => {
      const col = colDefs[cIdx]!;
      const isStatusCol = cIdx === 5;
      let textColor = COLORS.slateDark;
      if (isStatusCol) {
        if (row.status === "submitted") textColor = COLORS.emeraldText;
        else if (row.status === "time_expired") textColor = COLORS.redText;
        else if (row.status === "pending_verification")
          textColor = COLORS.amberText;
      }

      doc
        .font(cIdx === 1 || isStatusCol ? "Helvetica-Bold" : "Helvetica")
        .fontSize(8.5)
        .fillColor(textColor)
        .text(val, cursorX + 5, y + 5, {
          width: col.width - 10,
          align: col.align,
        });
      cursorX += col.width;
    });

    y += rowHeight;
  });

  return y + 14;
}

function drawDiscQuestionBlock(
  doc: PDFKit.PDFDocument,
  dq: ReportDiscQuestionDetail,
  startY: number,
): number {
  const usableWidth = getUsableWidth(doc);
  const x = PAGE_MARGIN;
  const bottomLimit = getBottomLimit(doc);

  const noColW = 34;
  const pColW = 36;
  const kColW = 36;
  const stmtColW = usableWidth - noColW - pColW - kColW;

  // Estimate full 4-row block height so a single DISC question group never splits awkwardly across pages
  doc.font("Helvetica").fontSize(8.5);
  const rowHeights = dq.statements.map((st) => {
    const h = doc.heightOfString(sanitizePdfText(st.text), {
      width: stmtColW - 14,
    });
    return Math.max(20, h + 9);
  });
  const totalRowsHeight = rowHeights.reduce((sum, h) => sum + h, 0);
  const headerH = 20;
  const titleH = 16;
  const totalBlockHeight = titleH + headerH + totalRowsHeight + 10;

  let y = startY;
  if (y + totalBlockHeight > bottomLimit) {
    doc.addPage();
    y = PAGE_MARGIN;
  }

  // Question sub-heading + status badge
  doc
    .font("Helvetica-Bold")
    .fontSize(9)
    .fillColor(COLORS.navy)
    .text(`Soal ${dq.questionNumber}`, x, y);

  if (dq.answerStatus !== "Terjawab Lengkap") {
    doc
      .font("Helvetica-Bold")
      .fontSize(8)
      .fillColor(COLORS.redText)
      .text(`Status: ${dq.answerStatus}`, x + 70, y + 0.5);
  }
  y += titleH;

  // Table header: No. | P | K | Gambaran Diri
  doc.rect(x, y, noColW, headerH).fill(COLORS.navy);
  doc.rect(x + noColW, y, pColW, headerH).fill(COLORS.amberBg);
  doc.rect(x + noColW + pColW, y, kColW, headerH).fill(COLORS.emeraldBg);
  doc
    .rect(x + noColW + pColW + kColW, y, stmtColW, headerH)
    .fill(COLORS.navy);

  doc
    .font("Helvetica-Bold")
    .fontSize(8)
    .fillColor(COLORS.white)
    .text("No.", x, y + 6, { width: noColW, align: "center" });
  doc
    .fillColor(COLORS.amberText)
    .text("P", x + noColW, y + 6, { width: pColW, align: "center" });
  doc
    .fillColor(COLORS.emeraldText)
    .text("K", x + noColW + pColW, y + 6, { width: kColW, align: "center" });
  doc
    .fillColor(COLORS.white)
    .text("Gambaran Diri", x + noColW + pColW + kColW + 7, y + 6, {
      width: stmtColW - 14,
    });

  const rowsStartY = y + headerH;

  // Left merged No. cell
  doc
    .rect(x, rowsStartY, noColW, totalRowsHeight)
    .fillAndStroke(COLORS.softGray, COLORS.cardBorder);
  doc
    .font("Helvetica-Bold")
    .fontSize(10)
    .fillColor(COLORS.navy)
    .text(
      String(dq.questionNumber),
      x,
      rowsStartY + totalRowsHeight / 2 - 5,
      { width: noColW, align: "center" },
    );

  let rowY = rowsStartY;
  dq.statements.forEach((st, idx) => {
    const rh = rowHeights[idx]!;
    const pX = x + noColW;
    const kX = pX + pColW;
    const sX = kX + kColW;

    // P cell
    doc
      .rect(pX, rowY, pColW, rh)
      .fillAndStroke(st.isP ? COLORS.amberBg : COLORS.white, COLORS.cardBorder);
    if (st.isP) {
      drawVectorCheckmark(doc, pX + pColW / 2, rowY + rh / 2, COLORS.navy);
    }

    // K cell
    doc
      .rect(kX, rowY, kColW, rh)
      .fillAndStroke(
        st.isK ? COLORS.emeraldBg : COLORS.white,
        COLORS.cardBorder,
      );
    if (st.isK) {
      drawVectorCheckmark(
        doc,
        kX + kColW / 2,
        rowY + rh / 2,
        COLORS.emeraldText,
      );
    }

    // Statement cell
    doc
      .rect(sX, rowY, stmtColW, rh)
      .fillAndStroke(
        st.isP || st.isK ? COLORS.softGray : COLORS.white,
        COLORS.cardBorder,
      );

    doc
      .font(st.isP || st.isK ? "Helvetica-Bold" : "Helvetica")
      .fontSize(8.5)
      .fillColor(COLORS.slateDark)
      .text(sanitizePdfText(st.text), sX + 7, rowY + 5, {
        width: stmtColW - 14,
      });

    rowY += rh;
  });

  return rowY + 10;
}

function drawOtherQuestionBlock(
  doc: PDFKit.PDFDocument,
  oq: ReportOtherQuestionDetail,
  startY: number,
): number {
  const usableWidth = getUsableWidth(doc);
  const x = PAGE_MARGIN;
  const bottomLimit = getBottomLimit(doc);

  const qTitle = `${oq.questionNumber}. ${sanitizePdfText(oq.questionText)}`;
  const answerText = sanitizePdfText(oq.answerDisplay);
  const innerW = usableWidth - 18;

  doc.font("Helvetica-Bold").fontSize(8.8);
  const qH = doc.heightOfString(qTitle, { width: innerW });
  doc.font("Helvetica").fontSize(8.5);
  const aH = doc.heightOfString(answerText, { width: innerW });
  const scoreH = oq.scoreDisplay ? 14 : 0;
  const boxH = qH + aH + scoreH + 22;

  let y = startY;
  if (y + boxH > bottomLimit) {
    doc.addPage();
    y = PAGE_MARGIN;
  }

  doc
    .roundedRect(x, y, usableWidth, boxH, 4)
    .fillAndStroke(COLORS.white, COLORS.cardBorder);

  doc
    .font("Helvetica-Bold")
    .fontSize(8.8)
    .fillColor(COLORS.navy)
    .text(qTitle, x + 9, y + 7, { width: innerW });

  doc
    .font("Helvetica")
    .fontSize(8.5)
    .fillColor(oq.isAnswered ? COLORS.slateDark : COLORS.redText)
    .text(`Jawaban: ${answerText}`, x + 9, y + 11 + qH, { width: innerW });

  if (oq.scoreDisplay) {
    doc
      .font("Helvetica-Bold")
      .fontSize(8)
      .fillColor(COLORS.navyLight)
      .text(`Skor: ${sanitizePdfText(oq.scoreDisplay)}`, x + 9, y + 14 + qH + aH, {
        width: innerW,
      });
  }

  return y + boxH + 7;
}

function drawAttemptSection(
  doc: PDFKit.PDFDocument,
  attempt: ReportAttemptRow,
  startY: number,
): number {
  const usableWidth = getUsableWidth(doc);
  const x = PAGE_MARGIN;
  const bottomLimit = getBottomLimit(doc);

  let y = startY;
  if (y + 84 > bottomLimit) {
    doc.addPage();
    y = PAGE_MARGIN;
  }

  // Attempt Metadata Card
  const metaHeight = attempt.scoreSummaryLabel ? 68 : 54;
  doc
    .roundedRect(x, y, usableWidth, metaHeight, 4)
    .fillAndStroke(COLORS.softGray, COLORS.cardBorder);

  const titleLine = `${attempt.assessmentTitle}${
    attempt.versionNumber ? ` (Versi v${attempt.versionNumber})` : ""
  }${attempt.attemptNumber ? ` - Attempt #${attempt.attemptNumber}` : ""}${
    attempt.hasRetakes
      ? attempt.isPrimary
        ? " [Attempt Utama]"
        : " [Riwayat Retake]"
      : ""
  }`;

  doc
    .font("Helvetica-Bold")
    .fontSize(10.5)
    .fillColor(COLORS.navy)
    .text(sanitizePdfText(titleLine), x + 10, y + 8, {
      width: usableWidth - 20,
    });

  const colW = (usableWidth - 20) / 3;
  doc.font("Helvetica").fontSize(8).fillColor(COLORS.slateDark);
  doc.text(`Status: ${sanitizePdfText(attempt.statusLabel)}`, x + 10, y + 24, {
    width: colW,
  });
  doc.text(
    `Progres: ${attempt.answeredCount} / ${attempt.totalQuestions} soal`,
    x + 10 + colW,
    y + 24,
    { width: colW },
  );
  doc.text(
    `Finalisasi: ${sanitizePdfText(attempt.completionReasonLabel)}`,
    x + 10 + colW * 2,
    y + 24,
    { width: colW },
  );

  doc.fillColor(COLORS.slateMuted);
  doc.text(`Mulai: ${sanitizePdfText(attempt.startedAtWib)}`, x + 10, y + 38, {
    width: colW * 1.5,
  });
  doc.text(
    `Selesai: ${sanitizePdfText(attempt.completedAtWib)}`,
    x + 10 + colW * 1.5,
    y + 38,
    { width: colW * 1.5 },
  );

  if (attempt.scoreSummaryLabel) {
    doc
      .font("Helvetica-Bold")
      .fontSize(8.5)
      .fillColor(COLORS.navyLight)
      .text(
        `Status Penilaian: ${sanitizePdfText(attempt.scoreSummaryLabel)}`,
        x + 10,
        y + 52,
        { width: usableWidth - 20 },
      );
  }

  y += metaHeight + 10;

  if (attempt.discQuestions.length > 0) {
    doc
      .font("Helvetica-Oblique")
      .fontSize(8)
      .fillColor(COLORS.slateMuted)
      .text(
        "Catatan DISC: Laporan ini menampilkan pilihan mentah P (Paling Menggambarkan) dan K (Paling Tidak Menggambarkan) tanpa skor atau interpretasi otomatis. Penilaian dilakukan secara manual oleh HRD/atasan.",
        x,
        y,
        { width: usableWidth },
      );
    y += 22;

    for (const dq of attempt.discQuestions) {
      y = drawDiscQuestionBlock(doc, dq, y);
    }
  }

  if (attempt.otherQuestions.length > 0) {
    for (const oq of attempt.otherQuestions) {
      y = drawOtherQuestionBlock(doc, oq, y);
    }
  }

  return y + 8;
}

function drawParticipantIdentityBox(
  doc: PDFKit.PDFDocument,
  participant: {
    fullName: string;
    age: number;
    gender: string;
    jobPosition: string;
    testDate: string;
  },
  startY: number,
): number {
  const usableWidth = getUsableWidth(doc);
  const x = PAGE_MARGIN;
  const boxH = 66;

  doc
    .roundedRect(x, startY, usableWidth, boxH, 4)
    .fillAndStroke(COLORS.white, COLORS.cardBorder);

  doc
    .font("Helvetica-Bold")
    .fontSize(9.5)
    .fillColor(COLORS.navy)
    .text("Identitas Resmi Peserta", x + 10, startY + 8);

  const fields = [
    { label: "Nama Lengkap", value: sanitizePdfText(participant.fullName) },
    { label: "Usia", value: `${participant.age} tahun` },
    { label: "Jenis Kelamin", value: sanitizePdfText(participant.gender) },
    { label: "Jabatan", value: sanitizePdfText(participant.jobPosition) },
    { label: "Tanggal Tes", value: formatIndonesianDate(participant.testDate) },
  ];

  const colW = (usableWidth - 20) / 5;
  fields.forEach((f, idx) => {
    const fx = x + 10 + idx * colW;
    doc
      .font("Helvetica")
      .fontSize(7.5)
      .fillColor(COLORS.slateMuted)
      .text(f.label, fx, startY + 25, { width: colW - 6 });

    doc
      .font("Helvetica-Bold")
      .fontSize(8.8)
      .fillColor(COLORS.slateDark)
      .text(f.value, fx, startY + 37, { width: colW - 6 });
  });

  return startY + boxH + 14;
}

/**
 * Renders a print-ready, corporate PDF report (A4 Portrait for Individual Reports,
 * A4 Landscape for Recap Reports) using PDFKit on the server.
 */
export async function renderPdfReportBuffer(
  dataset: ReportDataset,
): Promise<Buffer> {
  const isIndividual = dataset.request.scope === "individual";
  const layout = isIndividual ? "portrait" : "landscape";

  const doc = new PDFDocument({
    size: "A4",
    layout,
    margin: PAGE_MARGIN,
    bufferPages: true,
    info: {
      Title: `${dataset.branding.platformName} - Laporan Hasil Assessment`,
      Author: dataset.branding.platformName,
      Subject: isIndividual
        ? "Laporan Individual Hasil Assessment Peserta"
        : "Laporan Rekap Hasil Assessment",
    },
  });

  const chunks: Buffer[] = [];
  doc.on("data", (chunk: Buffer) => chunks.push(chunk));

  const bufferPromise = new Promise<Buffer>((resolve, reject) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });

  if (isIndividual) {
    const bundle = dataset.participantBundles[0];
    let y = drawDocumentHeader(
      doc,
      dataset,
      "Laporan Individual Hasil Assessment",
    );

    if (!bundle) {
      doc
        .font("Helvetica")
        .fontSize(10)
        .fillColor(COLORS.slateMuted)
        .text("Data peserta tidak ditemukan untuk kriteria yang dipilih.", PAGE_MARGIN, y);
    } else {
      y = drawParticipantIdentityBox(doc, bundle, y);

      if (bundle.attempts.length === 0) {
        doc
          .font("Helvetica")
          .fontSize(9.5)
          .fillColor(COLORS.slateMuted)
          .text("Belum ada pengerjaan assessment tercatat untuk peserta ini.", PAGE_MARGIN, y);
      } else {
        for (const attempt of bundle.attempts) {
          y = drawAttemptSection(doc, attempt, y);
        }
      }
    }
  } else {
    // Recap Report (A4 Landscape)
    let y = drawDocumentHeader(doc, dataset, "Laporan Hasil Assessment");
    y = drawFilterBanner(doc, dataset, y);
    y = drawSummaryCards(doc, dataset, y);
    y = drawRecapTable(doc, dataset, y);

    if (dataset.truncated && dataset.maxLimitApplied) {
      const bottomLimit = getBottomLimit(doc);
      if (y + 30 > bottomLimit) {
        doc.addPage();
        y = PAGE_MARGIN;
      }
      doc
        .font("Helvetica-Oblique")
        .fontSize(8)
        .fillColor(COLORS.redText)
        .text(
          `Catatan: Laporan PDF dibatasi maksimal ${dataset.maxLimitApplied} data pengerjaan per unduhan. Gunakan filter untuk membagi periode laporan.`,
          PAGE_MARGIN,
          y,
          { width: getUsableWidth(doc) },
        );
      y += 20;
    }

    // Detailed Recap Mode: append per-participant raw answers on fresh pages
    if (
      dataset.request.detailLevel === "detailed" &&
      dataset.participantBundles.length > 0
    ) {
      for (const bundle of dataset.participantBundles) {
        const attemptsWithDetails = bundle.attempts.filter(
          (a) => a.discQuestions.length > 0 || a.otherQuestions.length > 0,
        );
        if (attemptsWithDetails.length === 0) continue;

        doc.addPage();
        let detailY = PAGE_MARGIN;
        detailY = drawParticipantIdentityBox(doc, bundle, detailY);
        for (const attempt of attemptsWithDetails) {
          detailY = drawAttemptSection(doc, attempt, detailY);
        }
      }
    }
  }

  // Stamp confidential corporate footer & page numbers across every buffered page
  const pageRange = doc.bufferedPageRange();
  const totalPages = pageRange.count;
  for (let i = 0; i < totalPages; i++) {
    doc.switchToPage(pageRange.start + i);
    const footerY = doc.page.height - PAGE_MARGIN - 12;
    const usableWidth = getUsableWidth(doc);

    doc
      .strokeColor(COLORS.cardBorder)
      .lineWidth(0.6)
      .moveTo(PAGE_MARGIN, footerY - 6)
      .lineTo(PAGE_MARGIN + usableWidth, footerY - 6)
      .stroke();

    doc
      .font("Helvetica")
      .fontSize(7.5)
      .fillColor(COLORS.slateMuted)
      .text(
        "Dokumen Internal Perusahaan - Rahasia",
        PAGE_MARGIN,
        footerY,
        { width: usableWidth / 2, align: "left", lineBreak: false },
      );

    doc
      .font("Helvetica")
      .fontSize(7.5)
      .fillColor(COLORS.slateMuted)
      .text(
        `Halaman ${i + 1} dari ${totalPages}`,
        PAGE_MARGIN + usableWidth / 2,
        footerY,
        { width: usableWidth / 2, align: "right", lineBreak: false },
      );
  }

  doc.end();
  return bufferPromise;
}
