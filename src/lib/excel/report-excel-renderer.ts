import "server-only";

import ExcelJS from "exceljs";
import type {
  ReportAttemptRow,
  ReportDataset,
} from "@/lib/services/report-dataset";
import {
  REPORT_COLUMN_LABELS,
  sanitizeExcelCell,
  type ReportColumnKey,
} from "@/lib/validators/reports";

const NAVY_HEADER_ARGB = "FF142D50";
const SOFT_GRAY_ARGB = "FFF7F9FC";
const BORDER_COLOR_ARGB = "FFD9E2EC";
const SUBHEADER_BG_ARGB = "FFEAF0F7";
const AMBER_BG_ARGB = "FFFEF3C7";
const EMERALD_BG_ARGB = "FFD1FAE5";
const RED_TEXT_ARGB = "FFB91C1C";
const GREEN_TEXT_ARGB = "FF047857";
const NAVY_TEXT_ARGB = "FF142D50";

const THIN_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: "thin", color: { argb: BORDER_COLOR_ARGB } },
  left: { style: "thin", color: { argb: BORDER_COLOR_ARGB } },
  bottom: { style: "thin", color: { argb: BORDER_COLOR_ARGB } },
  right: { style: "thin", color: { argb: BORDER_COLOR_ARGB } },
};

function makeUniqueSheetName(rawTitle: string, usedNames: Set<string>): string {
  // Excel forbids \ / ? * [ ] : and limits names to 31 characters
  const cleaned = rawTitle
    .replace(/[\\/?*[\]:]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const base = (cleaned || "Assessment").slice(0, 31).trim();
  let candidate = base;
  let suffix = 2;
  while (usedNames.has(candidate.toLowerCase())) {
    const tag = ` (${suffix})`;
    candidate = `${base.slice(0, 31 - tag.length).trim()}${tag}`;
    suffix += 1;
  }
  usedNames.add(candidate.toLowerCase());
  return candidate;
}

function styleHeaderRow(row: ExcelJS.Row) {
  row.height = 26;
  row.eachCell((cell) => {
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: NAVY_HEADER_ARGB },
    };
    cell.font = {
      name: "Calibri",
      size: 10.5,
      bold: true,
      color: { argb: "FFFFFFFF" },
    };
    cell.alignment = {
      vertical: "middle",
      horizontal: "left",
      wrapText: true,
    };
    cell.border = THIN_BORDER;
  });
}

function styleDataRow(row: ExcelJS.Row, isStriped: boolean) {
  row.eachCell((cell) => {
    if (isStriped) {
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: SOFT_GRAY_ARGB },
      };
    }
    cell.font = {
      name: "Calibri",
      size: 10,
      color: { argb: "FF1E293B" },
    };
    cell.alignment = {
      vertical: "top",
      wrapText: true,
    };
    cell.border = THIN_BORDER;
  });
}

function getColumnWidth(col: ReportColumnKey): number {
  switch (col) {
    case "fullName":
      return 26;
    case "age":
      return 9;
    case "gender":
      return 15;
    case "jobPosition":
      return 24;
    case "testDate":
      return 14;
    case "assessmentTitle":
      return 26;
    case "versionNumber":
      return 14;
    case "status":
      return 20;
    case "totalQuestions":
      return 13;
    case "answeredCount":
      return 15;
    case "startedAt":
      return 22;
    case "completedAt":
      return 22;
    case "completionReason":
      return 22;
  }
}

function extractColumnCellValue(
  row: ReportAttemptRow,
  col: ReportColumnKey,
): string | number {
  switch (col) {
    case "fullName":
      return sanitizeExcelCell(row.fullName);
    case "age":
      return row.age;
    case "gender":
      return sanitizeExcelCell(row.gender);
    case "jobPosition":
      return sanitizeExcelCell(row.jobPosition);
    case "testDate":
      return row.testDate;
    case "assessmentTitle":
      return sanitizeExcelCell(row.assessmentTitle);
    case "versionNumber":
      return row.versionNumber ? `v${row.versionNumber}` : "—";
    case "status":
      return row.statusLabel;
    case "totalQuestions":
      return row.totalQuestions;
    case "answeredCount":
      return row.answeredCount;
    case "startedAt":
      return row.startedAtWib;
    case "completedAt":
      return row.completedAtWib;
    case "completionReason":
      return row.completionReasonLabel;
  }
}

/**
 * Generates an executive-ready Microsoft Excel (.xlsx) workbook using ExcelJS
 * from a normalized ReportDataset.
 *
 * Security & business guarantees:
 * - Neutralizes Excel formula injection on all user-sourced text cells.
 * - Never includes automated DISC scores, graphs, or personality classifications.
 * - Keeps unique participant counts distinct from attempt counts.
 */
export async function renderExcelReportBuffer(
  dataset: ReportDataset,
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = dataset.branding.platformName;
  workbook.created = new Date(dataset.generatedAtIso);
  workbook.modified = new Date(dataset.generatedAtIso);

  const usedSheetNames = new Set<string>();

  // ===========================================================================
  // SHEET 1: Ringkasan
  // ===========================================================================
  const summarySheetName = makeUniqueSheetName("Ringkasan", usedSheetNames);
  const summarySheet = workbook.addWorksheet(summarySheetName, {
    views: [{ showGridLines: true }],
  });

  summarySheet.columns = [
    { key: "label", width: 36 },
    { key: "value", width: 46 },
  ];

  // Title banner
  summarySheet.mergeCells("A1:B1");
  const titleCell = summarySheet.getCell("A1");
  titleCell.value = sanitizeExcelCell(
    `${dataset.branding.platformName} — Laporan Hasil Assessment`,
  );
  titleCell.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: NAVY_HEADER_ARGB },
  };
  titleCell.font = {
    name: "Calibri",
    size: 14,
    bold: true,
    color: { argb: "FFFFFFFF" },
  };
  titleCell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  summarySheet.getRow(1).height = 34;

  summarySheet.mergeCells("A2:B2");
  const subCell = summarySheet.getCell("A2");
  subCell.value = "Dokumen Internal Perusahaan — Rahasia";
  subCell.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: SUBHEADER_BG_ARGB },
  };
  subCell.font = {
    name: "Calibri",
    size: 9.5,
    italic: true,
    color: { argb: NAVY_TEXT_ARGB },
  };
  subCell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  summarySheet.getRow(2).height = 20;

  summarySheet.addRow([]);

  const metaHeader = summarySheet.addRow(["Informasi Laporan", "Detail"]);
  styleHeaderRow(metaHeader);

  const metaEntries: Array<[string, string]> = [
    ["Nama Platform", sanitizeExcelCell(dataset.branding.platformName)],
    ["Tanggal Pembuatan Laporan", dataset.generatedAtWib],
    ["Jenis Assessment", sanitizeExcelCell(dataset.filterSummary.assessmentLabel)],
    ["Cakupan Peserta", sanitizeExcelCell(dataset.filterSummary.participantLabel)],
    ["Filter Jabatan", sanitizeExcelCell(dataset.filterSummary.jobPositionLabel)],
    ["Filter Status", dataset.filterSummary.statusLabel],
    ["Rentang Tanggal Tes", dataset.filterSummary.dateRangeLabel],
    ["Tingkat Detail", dataset.filterSummary.detailLevelLabel],
    ["Cakupan Retake", dataset.filterSummary.retakeScopeLabel],
  ];

  metaEntries.forEach(([label, val], idx) => {
    const r = summarySheet.addRow([label, val]);
    styleDataRow(r, idx % 2 === 1);
    r.getCell(1).font = {
      name: "Calibri",
      size: 10,
      bold: true,
      color: { argb: NAVY_TEXT_ARGB },
    };
  });

  summarySheet.addRow([]);

  const statsHeader = summarySheet.addRow([
    "Ringkasan Metrik (Sumber Konsisten)",
    "Jumlah",
  ]);
  styleHeaderRow(statsHeader);
  statsHeader.getCell(2).alignment = { vertical: "middle", horizontal: "right" };

  const statsEntries: Array<[string, number]> = [
    ["Total Peserta Unik", dataset.summary.uniqueParticipants],
    ["Total Pengerjaan (Attempt)", dataset.summary.totalAttempts],
    ["Total Peserta Selesai", dataset.summary.completedParticipants],
    ["Total Pengerjaan Selesai (Normal)", dataset.summary.submittedAttempts],
    ["Total Pengerjaan Sedang Berlangsung", dataset.summary.inProgressAttempts],
    ["Total Pengerjaan Waktu Habis", dataset.summary.timeExpiredAttempts],
    ["Total Permintaan Verifikasi Tertunda", dataset.summary.pendingVerifications],
  ];

  statsEntries.forEach(([label, count], idx) => {
    const r = summarySheet.addRow([label, count]);
    styleDataRow(r, idx % 2 === 1);
    r.getCell(1).font = {
      name: "Calibri",
      size: 10,
      bold: idx < 2,
      color: { argb: NAVY_TEXT_ARGB },
    };
    r.getCell(2).alignment = { vertical: "middle", horizontal: "right" };
    r.getCell(2).numFmt = "#,##0";
    r.getCell(2).font = {
      name: "Calibri",
      size: 10.5,
      bold: true,
      color: { argb: NAVY_TEXT_ARGB },
    };
  });

  if (dataset.truncated && dataset.maxLimitApplied) {
    summarySheet.addRow([]);
    const warnRow = summarySheet.addRow([
      "Catatan Batas Volume",
      `Dataset dibatasi maksimal ${dataset.maxLimitApplied} baris pengerjaan dalam satu file export. Gunakan filter rentang tanggal atau assessment untuk mengekspor sebagian data.`,
    ]);
    styleDataRow(warnRow, false);
  }

  // ===========================================================================
  // SHEET 2: Daftar Peserta
  // ===========================================================================
  const participantsSheetName = makeUniqueSheetName(
    "Daftar Peserta",
    usedSheetNames,
  );
  const participantsSheet = workbook.addWorksheet(participantsSheetName, {
    views: [{ state: "frozen", ySplit: 1 }],
  });

  const includeRetakeCols = dataset.request.includeRetakeHistory;
  const participantColumns: Array<Partial<ExcelJS.Column>> = [
    { header: "No.", key: "no", width: 7 },
    ...dataset.selectedColumns.map((colKey) => ({
      header: REPORT_COLUMN_LABELS[colKey],
      key: colKey,
      width: getColumnWidth(colKey),
    })),
  ];

  if (includeRetakeCols) {
    participantColumns.push(
      { header: "Attempt Ke", key: "attemptNumber", width: 12 },
      { header: "Status Attempt", key: "attemptPrimaryLabel", width: 18 },
    );
  }

  participantsSheet.columns = participantColumns;
  styleHeaderRow(participantsSheet.getRow(1));

  dataset.rows.forEach((row, index) => {
    const record: Record<string, string | number> = {
      no: index + 1,
    };
    for (const colKey of dataset.selectedColumns) {
      record[colKey] = extractColumnCellValue(row, colKey);
    }
    if (includeRetakeCols) {
      record.attemptNumber = row.attemptNumber ?? "—";
      record.attemptPrimaryLabel = row.isPrimary
        ? "Attempt Utama"
        : "Riwayat Retake";
    }

    const added = participantsSheet.addRow(record);
    styleDataRow(added, index % 2 === 1);
    added.getCell("no").alignment = { vertical: "top", horizontal: "center" };

    if (dataset.selectedColumns.includes("status")) {
      const statusCell = added.getCell("status");
      if (row.status === "submitted") {
        statusCell.font = {
          name: "Calibri",
          size: 10,
          bold: true,
          color: { argb: GREEN_TEXT_ARGB },
        };
      } else if (row.status === "time_expired") {
        statusCell.font = {
          name: "Calibri",
          size: 10,
          bold: true,
          color: { argb: RED_TEXT_ARGB },
        };
      }
    }
  });

  if (participantsSheet.columnCount > 0) {
    participantsSheet.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: 1, column: participantsSheet.columnCount },
    };
  }

  // ===========================================================================
  // SHEET 3: Jawaban DISC (Tanpa Skor Otomatis)
  // ===========================================================================
  const shouldIncludeDiscSheet =
    dataset.request.detailLevel === "detailed" &&
    (dataset.discRows.length > 0 ||
      dataset.rows.some((r) => r.isDiscAssessment));

  if (shouldIncludeDiscSheet) {
    const discSheetName = makeUniqueSheetName("Jawaban DISC", usedSheetNames);
    const discSheet = workbook.addWorksheet(discSheetName, {
      views: [{ state: "frozen", ySplit: 1 }],
    });

    discSheet.columns = [
      { header: "Nama Peserta", key: "participantName", width: 24 },
      { header: "Jabatan", key: "jobPosition", width: 20 },
      { header: "Tanggal Tes", key: "testDate", width: 14 },
      { header: "Nama Assessment", key: "assessmentTitle", width: 22 },
      { header: "Versi", key: "versionNumber", width: 9 },
      ...(includeRetakeCols
        ? [{ header: "Attempt", key: "attemptLabel", width: 16 }]
        : []),
      { header: "No. Soal", key: "questionNumber", width: 10 },
      { header: "Pernyataan 1", key: "statement1", width: 28 },
      { header: "Pernyataan 2", key: "statement2", width: 28 },
      { header: "Pernyataan 3", key: "statement3", width: 28 },
      { header: "Pernyataan 4", key: "statement4", width: 28 },
      { header: "Pilihan P (Paling Menggambarkan)", key: "selectedPText", width: 30 },
      { header: "Pilihan K (Paling Tidak Menggambarkan)", key: "selectedKText", width: 30 },
      { header: "Status Jawaban", key: "answerStatus", width: 18 },
    ];

    styleHeaderRow(discSheet.getRow(1));

    dataset.discRows.forEach((dRow, idx) => {
      const added = discSheet.addRow({
        participantName: sanitizeExcelCell(dRow.participantName),
        jobPosition: sanitizeExcelCell(dRow.jobPosition),
        testDate: dRow.testDate,
        assessmentTitle: sanitizeExcelCell(dRow.assessmentTitle),
        versionNumber: `v${dRow.versionNumber}`,
        ...(includeRetakeCols
          ? {
              attemptLabel: `#${dRow.attemptNumber}${dRow.isPrimary ? " (Utama)" : ""}`,
            }
          : {}),
        questionNumber: dRow.questionNumber,
        statement1: sanitizeExcelCell(dRow.statement1),
        statement2: sanitizeExcelCell(dRow.statement2),
        statement3: sanitizeExcelCell(dRow.statement3),
        statement4: sanitizeExcelCell(dRow.statement4),
        selectedPText: sanitizeExcelCell(dRow.selectedPText),
        selectedKText: sanitizeExcelCell(dRow.selectedKText),
        answerStatus: dRow.answerStatus,
      });

      styleDataRow(added, idx % 2 === 1);
      added.getCell("questionNumber").alignment = {
        vertical: "top",
        horizontal: "center",
      };
      added.getCell("selectedPText").fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: AMBER_BG_ARGB },
      };
      added.getCell("selectedKText").fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: EMERALD_BG_ARGB },
      };
    });

    if (discSheet.columnCount > 0) {
      discSheet.autoFilter = {
        from: { row: 1, column: 1 },
        to: { row: 1, column: discSheet.columnCount },
      };
    }
  }

  // ===========================================================================
  // SHEET TAMBAHAN: Assessment Lain
  // ===========================================================================
  if (dataset.request.detailLevel === "detailed") {
    for (const other of dataset.otherSheets) {
      const sheetName = makeUniqueSheetName(
        `Jawaban - ${other.assessmentTitle}`,
        usedSheetNames,
      );
      const sheet = workbook.addWorksheet(sheetName, {
        views: [{ state: "frozen", ySplit: 1 }],
      });

      const cols: Array<Partial<ExcelJS.Column>> = [
        { header: "Nama Peserta", key: "participantName", width: 24 },
        { header: "Jabatan", key: "jobPosition", width: 20 },
        { header: "Tanggal Tes", key: "testDate", width: 14 },
        { header: "Versi", key: "versionNumber", width: 9 },
        ...(includeRetakeCols
          ? [{ header: "Attempt", key: "attemptLabel", width: 16 }]
          : []),
        { header: "No. Soal", key: "questionNumber", width: 10 },
        { header: "Jenis Soal", key: "questionTypeLabel", width: 16 },
        { header: "Pertanyaan", key: "questionText", width: 42 },
        { header: "Jawaban Peserta", key: "answerDisplay", width: 42 },
        { header: "Status Jawaban", key: "statusLabel", width: 16 },
      ];

      if (other.includeScoreColumn) {
        cols.push({ header: "Skor", key: "scoreDisplay", width: 14 });
      }

      sheet.columns = cols;
      styleHeaderRow(sheet.getRow(1));

      other.rows.forEach((oRow, idx) => {
        const added = sheet.addRow({
          participantName: sanitizeExcelCell(oRow.participantName),
          jobPosition: sanitizeExcelCell(oRow.jobPosition),
          testDate: oRow.testDate,
          versionNumber: `v${oRow.versionNumber}`,
          ...(includeRetakeCols
            ? {
                attemptLabel: `#${oRow.attemptNumber}${oRow.isPrimary ? " (Utama)" : ""}`,
              }
            : {}),
          questionNumber: oRow.questionNumber,
          questionTypeLabel: oRow.questionTypeLabel,
          questionText: sanitizeExcelCell(oRow.questionText),
          answerDisplay: sanitizeExcelCell(oRow.answerDisplay),
          statusLabel: oRow.statusLabel,
          ...(other.includeScoreColumn
            ? { scoreDisplay: oRow.scoreDisplay ?? "—" }
            : {}),
        });

        styleDataRow(added, idx % 2 === 1);
        added.getCell("questionNumber").alignment = {
          vertical: "top",
          horizontal: "center",
        };
      });

      if (sheet.columnCount > 0) {
        sheet.autoFilter = {
          from: { row: 1, column: 1 },
          to: { row: 1, column: sheet.columnCount },
        };
      }
    }
  }

  const raw = await workbook.xlsx.writeBuffer();
  return Buffer.from(raw);
}
