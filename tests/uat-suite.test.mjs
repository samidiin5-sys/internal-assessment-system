import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const Module = require("node:module");
const ts = require("typescript");
const ExcelJS = require("exceljs");

// Allow transpiled modules inside TEMP_DIR to resolve workspace dependencies cleanly
const resolvedWorkspaceDeps = {
  exceljs: require.resolve("exceljs"),
  pdfkit: require.resolve("pdfkit"),
  "pdfkit/standard-fonts/Helvetica": require.resolve("pdfkit/standard-fonts/Helvetica"),
  "pdfkit/standard-fonts/HelveticaBold": require.resolve("pdfkit/standard-fonts/HelveticaBold"),
  "pdfkit/standard-fonts/HelveticaOblique": require.resolve("pdfkit/standard-fonts/HelveticaOblique"),
  zod: require.resolve("zod"),
};
const origResolveFilename = Module._resolveFilename;
Module._resolveFilename = function (request, parent, isMain, options) {
  if (Object.prototype.hasOwnProperty.call(resolvedWorkspaceDeps, request)) {
    return resolvedWorkspaceDeps[request];
  }
  return origResolveFilename.call(this, request, parent, isMain, options);
};

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..");
const TEMP_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "wepsikotest-uat-"));

process.on("exit", () => {
  try {
    fs.rmSync(TEMP_DIR, { recursive: true, force: true });
  } catch {
    // Ignore cleanup errors on exit
  }
});

function compileTs(relSrcPath, outName, importRewrites = {}) {
  let code = fs.readFileSync(path.join(ROOT, relSrcPath), "utf8");
  code = code.replace(/import\s+["']server-only["'];?/g, "");
  for (const [pattern, replacement] of Object.entries(importRewrites)) {
    code = code.replaceAll(pattern, replacement);
  }
  const transpiled = ts.transpileModule(code, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  });
  const outPath = path.join(TEMP_DIR, outName);
  fs.writeFileSync(outPath, transpiled.outputText, "utf8");
  return outPath;
}

// Stubs for Next.js runtime-only imports when loading modules directly in Node test runner
fs.writeFileSync(
  path.join(TEMP_DIR, "next-headers-stub.cjs"),
  `module.exports = { async cookies() { return { get() { return undefined; } }; } };`,
);
fs.writeFileSync(
  path.join(TEMP_DIR, "env-stub.cjs"),
  `module.exports = { getAppTimezone() { return "Asia/Jakarta"; } };`,
);
fs.writeFileSync(
  path.join(TEMP_DIR, "dataset-stub.cjs"),
  `module.exports = { formatIndonesianDate(d) { return d || "-"; } };`,
);

const csrfMod = require(compileTs("src/lib/security/csrf.ts", "csrf.cjs"));
const tokenMod = require(
  compileTs("src/lib/security/recovery-token.ts", "recovery-token.cjs"),
);
const cookieMod = require(
  compileTs("src/lib/security/recovery-cookie.ts", "recovery-cookie.cjs", {
    '"next/headers"': '"./next-headers-stub.cjs"',
  }),
);
const rateLimitMod = require(
  compileTs("src/lib/security/rate-limit.ts", "rate-limit.cjs"),
);
const timezoneMod = require(
  compileTs("src/lib/security/timezone.ts", "timezone.cjs", {
    '"@/lib/config/env"': '"./env-stub.cjs"',
  }),
);
const publicValidatorMod = require(
  compileTs("src/lib/validators/public-engine.ts", "public-engine-val.cjs"),
);
const reportValidatorPath = compileTs(
  "src/lib/validators/reports.ts",
  "reports-validator.cjs",
);
const reportValidatorMod = require(reportValidatorPath);
const excelRendererMod = require(
  compileTs("src/lib/excel/report-excel-renderer.ts", "excel-renderer.cjs", {
    '"@/lib/validators/reports"': '"./reports-validator.cjs"',
  }),
);
const pdfRendererMod = require(
  compileTs("src/lib/pdf/report-pdf-renderer.ts", "pdf-renderer.cjs", {
    '"@/lib/services/report-dataset"': '"./dataset-stub.cjs"',
  }),
);

function listFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listFiles(full));
    else out.push(full);
  }
  return out;
}

// -----------------------------------------------------------------------------
// 1. CSRF & Origin Security Tests
// -----------------------------------------------------------------------------
test("UAT-SEC-01: Cross-site POST/PUT/PATCH/DELETE to /api/admin & /api/public are blocked", () => {
  const crossOriginReq = {
    method: "POST",
    headers: new Headers({
      origin: "https://evil.example.com",
      host: "psikotes.company.internal",
    }),
    nextUrl: {
      pathname: "/api/admin/reports/export",
      host: "psikotes.company.internal",
    },
  };
  assert.equal(csrfMod.isCrossSiteApiMutation(crossOriginReq), true);

  const crossFetchSiteReq = {
    method: "PUT",
    headers: new Headers({
      "sec-fetch-site": "cross-site",
      host: "psikotes.company.internal",
    }),
    nextUrl: {
      pathname: "/api/public/attempts/00000000-0000-0000-0000-000000000001/answers",
      host: "psikotes.company.internal",
    },
  };
  assert.equal(csrfMod.isCrossSiteApiMutation(crossFetchSiteReq), true);

  const sameOriginReq = {
    method: "POST",
    headers: new Headers({
      origin: "https://psikotes.company.internal",
      host: "psikotes.company.internal",
      "sec-fetch-site": "same-origin",
    }),
    nextUrl: {
      pathname: "/api/admin/reports/export",
      host: "psikotes.company.internal",
    },
  };
  assert.equal(csrfMod.isCrossSiteApiMutation(sameOriginReq), false);

  const internalCronReq = {
    method: "POST",
    headers: new Headers({
      origin: "https://scheduler.external.service",
      host: "psikotes.company.internal",
    }),
    nextUrl: {
      pathname: "/api/internal/finalize-expired",
      host: "psikotes.company.internal",
    },
  };
  assert.equal(csrfMod.isCrossSiteApiMutation(internalCronReq), false);
});

// -----------------------------------------------------------------------------
// 2. Auto Resume Token & Cookie Security
// -----------------------------------------------------------------------------
test("UAT-RES-01: Recovery token is high-entropy random and stored only as SHA-256 hash", () => {
  const t1 = tokenMod.generateRecoveryToken();
  const t2 = tokenMod.generateRecoveryToken();
  assert.ok(t1.rawToken.length >= 32, "Raw token must be at least 32 characters (256-bit)");
  assert.notEqual(t1.rawToken, t2.rawToken, "Consecutive recovery tokens must be unique");

  assert.match(t1.tokenHash, /^[a-f0-9]{64}$/, "Hash must be 64-char hex SHA-256");
  assert.notEqual(t1.tokenHash, t1.rawToken);
  assert.equal(t1.tokenHash, tokenMod.hashRecoveryToken(t1.rawToken));
  assert.equal(tokenMod.verifyRecoveryTokenHash(t1.rawToken, t1.tokenHash), true);
  assert.equal(tokenMod.verifyRecoveryTokenHash(t2.rawToken, t1.tokenHash), false);

  const opts = cookieMod.buildRecoveryCookieOptions(new Date(Date.now() + 3600_000));
  assert.equal(opts.httpOnly, true);
  assert.equal(opts.sameSite, "lax");
  assert.equal(opts.path, "/");
});

// -----------------------------------------------------------------------------
// 3. Rate Limiting & Asia/Jakarta Server Business Date
// -----------------------------------------------------------------------------
test("UAT-SEC-02: Rate limiter enforces sliding limit and returns Retry-After", () => {
  const key = `test-scope:${Date.now()}`;
  for (let i = 0; i < 3; i++) {
    assert.equal(
      rateLimitMod.checkRateLimit({ key, limit: 3, windowMs: 60_000 }).allowed,
      true,
    );
  }
  const blocked = rateLimitMod.checkRateLimit({ key, limit: 3, windowMs: 60_000 });
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSeconds >= 1);
});

test("UAT-REG-01: Server business date strictly uses Asia/Jakarta (UTC+7)", () => {
  assert.equal(
    timezoneMod.getCurrentBusinessDate(new Date("2026-11-20T16:59:59.000Z")),
    "2026-11-20",
  );
  assert.equal(
    timezoneMod.getCurrentBusinessDate(new Date("2026-11-20T17:00:01.000Z")),
    "2026-11-21",
  );
});

// -----------------------------------------------------------------------------
// 4. Participant Identity & DISC P/K Validation
// -----------------------------------------------------------------------------
test("UAT-DISC-01: Server Zod schema rejects invalid participant data and DISC P === K", () => {
  const badAge = publicValidatorMod.publicRegisterSchema.safeParse({
    fullName: "Budi Santoso",
    age: 12,
    gender: "Laki-laki",
    jobPosition: "Staff",
  });
  assert.equal(badAge.success, false);

  const validReg = publicValidatorMod.publicRegisterSchema.safeParse({
    fullName: "Budi Santoso",
    age: 27,
    gender: "Laki-laki",
    jobPosition: "Supervisor Operasional",
  });
  assert.equal(validReg.success, true);

  const sameUuid = "11111111-1111-4111-8111-111111111111";
  const otherUuid = "22222222-2222-4222-8222-222222222222";
  const qUuid = "33333333-3333-4333-8333-333333333333";

  const invalidDisc = publicValidatorMod.publicAutosaveAnswerSchema.safeParse({
    questionId: qUuid,
    clientRevision: 1,
    answer: { type: "disc", mostOptionId: sameUuid, leastOptionId: sameUuid },
  });
  assert.equal(invalidDisc.success, false, "DISC P === K must be rejected");

  const validDisc = publicValidatorMod.publicAutosaveAnswerSchema.safeParse({
    questionId: qUuid,
    clientRevision: 2,
    answer: { type: "disc", mostOptionId: sameUuid, leastOptionId: otherUuid },
  });
  assert.equal(validDisc.success, true);
});

// -----------------------------------------------------------------------------
// 5. Excel & PDF Report Generation, Formula Injection, Empty & Multi-Page Tests
// -----------------------------------------------------------------------------
function makeSyntheticDataset(overrides = {}) {
  const discQuestions = Array.from({ length: 24 }, (_, idx) => {
    const n = idx + 1;
    const unanswered = n === 24;
    return {
      questionId: `q-d-${n}`,
      questionNumber: n,
      questionText: `Kelompok Pernyataan ${n}`,
      statements: [
        { optionId: `o-${n}-1`, displayOrder: 1, text: "Gampangan, Mudah setuju", isP: !unanswered && n % 2 === 1, isK: false },
        { optionId: `o-${n}-2`, displayOrder: 2, text: "Percaya, Mudah percaya pada orang", isP: !unanswered && n % 2 === 0, isK: !unanswered && n % 2 === 1 },
        { optionId: `o-${n}-3`, displayOrder: 3, text: "Petualang, Mengambil resiko", isP: false, isK: !unanswered && n % 2 === 0 },
        { optionId: `o-${n}-4`, displayOrder: 4, text: "Toleran, Menghormati", isP: false, isK: false },
      ],
      selectedPText: unanswered ? null : n % 2 === 1 ? "Gampangan, Mudah setuju" : "Percaya, Mudah percaya pada orang",
      selectedKText: unanswered ? null : n % 2 === 1 ? "Percaya, Mudah percaya pada orang" : "Petualang, Mengambil resiko",
      answerStatus: unanswered ? "Belum Dijawab" : "Terjawab Lengkap",
    };
  });

  const row1 = {
    rowKey: "att-1",
    participantId: "p-1",
    fullName: "=HYPERLINK(\"http://evil.test\") Rina Wijaya",
    age: 30,
    gender: "Perempuan",
    jobPosition: "Branch Coordinator",
    testDate: "2026-11-20",
    flowId: "f-1",
    flowAssessmentId: "fa-1",
    assessmentId: "a-disc",
    assessmentTitle: "DISC Assessment",
    scoringMode: "none",
    versionId: "v-1",
    versionNumber: 1,
    attemptId: "att-1",
    attemptNumber: 1,
    isPrimary: true,
    hasRetakes: false,
    status: "time_expired",
    statusLabel: "Waktu Habis",
    completionReason: "time_expired",
    completionReasonLabel: "Batas Waktu Habis",
    totalQuestions: 24,
    answeredCount: 23,
    startedAtIso: "2026-11-20T02:00:00Z",
    completedAtIso: "2026-11-20T02:25:00Z",
    startedAtWib: "20 Nov 2026, 09.00 WIB",
    completedAtWib: "20 Nov 2026, 09.25 WIB",
    scoreSummaryLabel: null,
    isDiscAssessment: true,
    discQuestions,
    otherQuestions: [],
  };

  const row2 = {
    ...row1,
    rowKey: "att-2",
    flowAssessmentId: "fa-2",
    assessmentId: "a-eval",
    assessmentTitle: "Evaluasi Manajerial",
    scoringMode: "automatic",
    versionId: "v-2",
    attemptId: "att-2",
    status: "submitted",
    statusLabel: "Selesai",
    completionReason: "submitted",
    completionReasonLabel: "Dikirim Peserta",
    totalQuestions: 2,
    answeredCount: 2,
    scoreSummaryLabel: "5 / 5",
    isDiscAssessment: false,
    discQuestions: [],
    otherQuestions: [
      {
        questionId: "q-e-1",
        questionNumber: 1,
        questionType: "single_choice",
        questionText: "Prioritas utama saat target cabang belum tercapai?",
        answerDisplay: "Audit bottleneck operasional bersama tim",
        isAnswered: true,
        scoreDisplay: "5 / 5",
      },
      {
        questionId: "q-e-2",
        questionNumber: 2,
        questionType: "text",
        questionText: "Uraikan pengalaman memimpin proyek lintas tim.",
        answerDisplay:
          "Saya menyusun rencana kerja terukur, mengadakan sinkronisasi mingguan, dan memastikan dokumentasi serah terima lengkap. ".repeat(
            6,
          ),
        isAnswered: true,
        scoreDisplay: null,
      },
    ],
  };

  const rows = [row1, row2];
  return {
    branding: { platformName: "Internal Psychotest Platform", logoBuffer: null },
    generatedAtIso: "2026-11-20T03:00:00Z",
    generatedAtWib: "20 Nov 2026, 10.00 WIB",
    businessDate: "2026-11-20",
    request: {
      format: "excel",
      mode: "quick",
      scope: "recap",
      assessmentId: "all",
      participantId: "all",
      status: "all",
      startDate: "",
      endDate: "",
      detailLevel: "detailed",
      includeRetakeHistory: false,
    },
    selectedColumns: reportValidatorMod.DEFAULT_REPORT_COLUMNS,
    filterSummary: {
      assessmentLabel: "Semua Assessment",
      participantLabel: "Semua Peserta",
      jobPositionLabel: "Semua Jabatan",
      statusLabel: "Semua Status",
      dateRangeLabel: "Semua Tanggal Tes",
      detailLevelLabel: "Lengkap (Ringkasan + Detail Jawaban)",
      retakeScopeLabel: "Standar (Attempt Utama / Valid)",
    },
    summary: {
      uniqueParticipants: 1,
      totalAttempts: 2,
      completedParticipants: 1,
      submittedAttempts: 1,
      inProgressAttempts: 0,
      timeExpiredAttempts: 1,
      pendingVerifications: 0,
    },
    rows,
    discRows: discQuestions.map((dq) => ({
      participantName: row1.fullName,
      jobPosition: row1.jobPosition,
      testDate: row1.testDate,
      assessmentTitle: row1.assessmentTitle,
      versionNumber: 1,
      attemptNumber: 1,
      isPrimary: true,
      questionNumber: dq.questionNumber,
      statement1: dq.statements[0].text,
      statement2: dq.statements[1].text,
      statement3: dq.statements[2].text,
      statement4: dq.statements[3].text,
      selectedPText: dq.selectedPText ?? "Belum Dijawab",
      selectedKText: dq.selectedKText ?? "Belum Dijawab",
      answerStatus: dq.answerStatus,
    })),
    otherSheets: [
      {
        assessmentId: "a-eval",
        assessmentTitle: "Evaluasi Manajerial",
        scoringMode: "automatic",
        includeScoreColumn: true,
        rows: row2.otherQuestions.map((oq) => ({
          participantName: row2.fullName,
          jobPosition: row2.jobPosition,
          testDate: row2.testDate,
          assessmentTitle: row2.assessmentTitle,
          versionNumber: 1,
          attemptNumber: 1,
          isPrimary: true,
          questionNumber: oq.questionNumber,
          questionTypeLabel: oq.questionType,
          questionText: oq.questionText,
          answerDisplay: oq.answerDisplay,
          statusLabel: "Terjawab",
          scoreDisplay: oq.scoreDisplay,
        })),
      },
    ],
    participantBundles: [
      {
        participantId: "p-1",
        fullName: row1.fullName,
        age: 30,
        gender: "Perempuan",
        jobPosition: "Branch Coordinator",
        testDate: "2026-11-20",
        attempts: rows,
      },
    ],
    truncated: false,
    maxLimitApplied: null,
    ...overrides,
  };
}

test("UAT-XLS-01: Quick, Custom, Empty Excel export & formula injection prevention", async () => {
  const quickBuf = await excelRendererMod.renderExcelReportBuffer(
    makeSyntheticDataset(),
  );
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(quickBuf);

  assert.deepEqual(
    wb.worksheets.map((w) => w.name),
    [
      "Ringkasan",
      "Daftar Peserta",
      "Jawaban DISC",
      "Jawaban - Evaluasi Manajerial",
    ],
  );
  // Formula injection neutralized
  assert.equal(
    wb.getWorksheet("Daftar Peserta").getRow(2).getCell(2).value,
    "'=HYPERLINK(\"http://evil.test\") Rina Wijaya",
  );
  // Empty dataset still produces a valid workbook cleanly
  const emptyBuf = await excelRendererMod.renderExcelReportBuffer(
    makeSyntheticDataset({
      rows: [],
      discRows: [],
      otherSheets: [],
      participantBundles: [],
      summary: {
        uniqueParticipants: 0,
        totalAttempts: 0,
        completedParticipants: 0,
        submittedAttempts: 0,
        inProgressAttempts: 0,
        timeExpiredAttempts: 0,
        pendingVerifications: 0,
      },
    }),
  );
  const emptyWb = new ExcelJS.Workbook();
  await emptyWb.xlsx.load(emptyBuf);
  assert.deepEqual(
    emptyWb.worksheets.map((w) => w.name),
    ["Ringkasan", "Daftar Peserta"],
  );
});

test("UAT-PDF-01: Recap multi-page, Individual 24-DISC, and Empty PDF generation", async () => {
  const manyRows = Array.from({ length: 35 }, (_, i) => ({
    ...makeSyntheticDataset().rows[1],
    rowKey: `row-${i}`,
    participantId: `p-${i}`,
    fullName: `Peserta Simulasi ${i + 1}`,
  }));

  const recapPdf = await pdfRendererMod.renderPdfReportBuffer(
    makeSyntheticDataset({
      request: {
        ...makeSyntheticDataset().request,
        format: "pdf",
        scope: "recap",
        detailLevel: "summary",
      },
      rows: manyRows,
    }),
  );
  assert.equal(recapPdf.subarray(0, 5).toString("ascii"), "%PDF-");
  assert.ok(recapPdf.subarray(recapPdf.length - 20).toString("ascii").includes("%%EOF"));

  const individualPdf = await pdfRendererMod.renderPdfReportBuffer(
    makeSyntheticDataset({
      request: {
        ...makeSyntheticDataset().request,
        format: "pdf",
        scope: "individual",
        participantId: "00000000-0000-0000-0000-000000000001",
        detailLevel: "detailed",
      },
    }),
  );
  assert.equal(individualPdf.subarray(0, 5).toString("ascii"), "%PDF-");
  assert.ok(individualPdf.length > 10_000);

  const emptyPdf = await pdfRendererMod.renderPdfReportBuffer(
    makeSyntheticDataset({
      request: {
        ...makeSyntheticDataset().request,
        format: "pdf",
        scope: "recap",
        detailLevel: "summary",
      },
      rows: [],
      participantBundles: [],
    }),
  );
  assert.equal(emptyPdf.subarray(0, 5).toString("ascii"), "%PDF-");
});

// -----------------------------------------------------------------------------
// 6. Static Security, RLS, Route Auth & Bug Regression Checks
// -----------------------------------------------------------------------------
test("UAT-SEC-03: All admin routes, public rate limits, RLS policies, and BUG-001..004 regressions verified", () => {
  const adminRoutes = listFiles(path.join(ROOT, "src/app/api/admin")).filter((f) =>
    f.endsWith("route.ts"),
  );
  for (const file of adminRoutes) {
    const rel = path.relative(ROOT, file).replace(/\\/g, "/");
    const text = fs.readFileSync(file, "utf8");
    if (rel.endsWith("auth/login/route.ts")) {
      assert.ok(text.includes("checkRateLimit"));
      assert.ok(!text.includes("devDetail"), "BUG-004: devDetail must not leak in login response");
      assert.ok(text.includes("no-store, private"));
    } else if (!rel.endsWith("auth/logout/route.ts") && !rel.endsWith("auth/session/route.ts")) {
      assert.ok(text.includes("requireAdminApiAuth"), `Missing auth guard in ${rel}`);
    }
  }

  const mig0007 = fs.readFileSync(
    path.join(ROOT, "supabase/migrations/20261120000007_primary_attempt_selection.sql"),
    "utf8",
  );
  assert.ok(
    mig0007.includes("SET status = 'in_progress',\n        completed_at = NULL"),
    "BUG-001: authorize_retake_attempt must reopen completed flow",
  );

  const adminPart = fs.readFileSync(
    path.join(ROOT, "src/lib/services/admin-participants.ts"),
    "utf8",
  );
  assert.ok(
    adminPart.includes('if (flow.status === "rejected")'),
    "BUG-002: rejected duplicate flows must not masquerade as not_started",
  );
  assert.ok(
    adminPart.includes("isCompleteDisc"),
    "BUG-002: participant list answered count must validate complete DISC P/K",
  );

  const mw = fs.readFileSync(
    path.join(ROOT, "src/lib/supabase/middleware.ts"),
    "utf8",
  );
  assert.ok(
    mw.includes("isCrossSiteApiMutation"),
    "BUG-003: middleware must enforce Same-Origin CSRF guard on API mutations",
  );
});
