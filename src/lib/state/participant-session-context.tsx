"use client";

import * as React from "react";
import type {
  AnswerValue,
  AssessmentAttemptState,
  AssessmentDefinition,
  AutosaveStatus,
  ParticipantFlowState,
  ParticipantIdentity,
} from "@/types/assessment";
import type { ParticipantSessionPayload } from "@/lib/services/participant-engine";
import type { AssessmentFlowStatus } from "@/types/database";

export interface ExtendedAttemptState extends AssessmentAttemptState {
  attemptId: string;
  attemptNumber: number;
  flowAssessmentId: string;
}

export interface CompletedSummarySnapshot {
  participantName: string;
  assessments: Array<{
    id: string;
    title: string;
    status: "submitted" | "time_expired";
  }>;
}

export interface RegisterActionResult {
  ok: boolean;
  targetPath?: string;
  flowStatus?: "in_progress" | "pending_verification";
  code?: string;
  error?: string;
}

export interface SubmitActionResult {
  ok: boolean;
  allFlowCompleted?: boolean;
  hasNextAssessment?: boolean;
  completionReason?: "submitted" | "time_expired" | null;
  error?: string;
  missingOrders?: number[];
}

interface ParticipantSessionContextValue {
  isHydrated: boolean;
  sessionStatus: "loading" | "ready" | "unauthenticated" | "error";
  sessionError: string | null;
  flowId: string | null;
  flowStatus: AssessmentFlowStatus | null;
  assessments: AssessmentDefinition[];
  flow: ParticipantFlowState;
  attemptsByVersionId: Record<string, ExtendedAttemptState>;
  activeAssessment: AssessmentDefinition | null;
  activeAttempt: ExtendedAttemptState | null;
  allAssessmentsCompleted: boolean;
  hasNextAssessment: boolean;
  autosaveStatus: AutosaveStatus;
  autosaveError: string | null;
  hasUnsavedChanges: boolean;
  completedSummary: CompletedSummarySnapshot | null;
  refreshSession: () => Promise<ParticipantSessionPayload | null>;
  registerParticipant: (
    values: Omit<ParticipantIdentity, "testDate">,
    idempotencyKey: string,
  ) => Promise<RegisterActionResult>;
  startActiveAttempt: (
    assessmentVersionId: string,
  ) => Promise<{ ok: boolean; error?: string }>;
  setCurrentQuestionIndex: (assessmentVersionId: string, index: number) => void;
  saveAnswer: (
    assessmentVersionId: string,
    questionId: string,
    answer: AnswerValue,
    options?: { debounceMs?: number },
  ) => void;
  retryFailedAutosaves: () => Promise<boolean>;
  flushPendingAutosaves: () => Promise<boolean>;
  submitActiveAttempt: (
    assessmentVersionId: string,
  ) => Promise<SubmitActionResult>;
  advanceToNextAssessment: () => boolean;
  tickTimer: (assessmentVersionId: string) => void;
  clearClientSessionState: () => void;
}

const ParticipantSessionContext =
  React.createContext<ParticipantSessionContextValue | null>(null);

interface PendingSaveEntry {
  attemptId: string;
  assessmentVersionId: string;
  questionId: string;
  answer: AnswerValue;
  revision: number;
}

function mapPayloadToAttempts(
  payload: ParticipantSessionPayload,
  clockOffsetMs: number,
  prevIndices: Record<string, number>,
): Record<string, ExtendedAttemptState> {
  const result: Record<string, ExtendedAttemptState> = {};
  const serverNowMs = Date.now() + clockOffsetMs;

  for (const assessment of payload.assessments) {
    const snap = payload.attemptsByVersionId[assessment.id];
    if (!snap) continue;

    let remainingSeconds: number | null = null;
    if (snap.deadlineAt) {
      remainingSeconds = Math.max(
        0,
        Math.floor((new Date(snap.deadlineAt).getTime() - serverNowMs) / 1000),
      );
    }

    const mappedStatus: AssessmentAttemptState["status"] =
      snap.status === "completed"
        ? snap.completionReason === "time_expired"
          ? "time_expired"
          : "submitted"
        : snap.status;

    result[assessment.id] = {
      attemptId: snap.attemptId,
      attemptNumber: snap.attemptNumber,
      flowAssessmentId: snap.flowAssessmentId,
      assessmentId: assessment.id,
      status: mappedStatus,
      instructionsAcknowledged: snap.status !== "not_started",
      currentQuestionIndex:
        prevIndices[assessment.id] ?? snap.firstUnansweredIndex,
      answers: snap.answers,
      remainingSeconds,
      startedAt: snap.startedAt,
      deadlineAt: snap.deadlineAt,
      completedAt: snap.completedAt,
      completionReason:
        snap.completionReason === "time_expired"
          ? "time_expired"
          : snap.completionReason === "submitted"
            ? "manual_submit"
            : null,
    };
  }

  return result;
}

export function ParticipantSessionProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [sessionStatus, setSessionStatus] = React.useState<
    "loading" | "ready" | "unauthenticated" | "error"
  >("loading");
  const [sessionError, setSessionError] = React.useState<string | null>(null);
  const [flowId, setFlowId] = React.useState<string | null>(null);
  const [flowStatus, setFlowStatus] =
    React.useState<AssessmentFlowStatus | null>(null);
  const [assessments, setAssessments] = React.useState<AssessmentDefinition[]>(
    [],
  );
  const [identity, setIdentity] = React.useState<ParticipantIdentity | null>(
    null,
  );
  const [activeAssessmentIndex, setActiveAssessmentIndex] = React.useState(0);
  const [attemptsByVersionId, setAttemptsByVersionId] = React.useState<
    Record<string, ExtendedAttemptState>
  >({});
  const [completedSummary, setCompletedSummary] =
    React.useState<CompletedSummarySnapshot | null>(null);

  const [autosaveStatus, setAutosaveStatus] =
    React.useState<AutosaveStatus>("idle");
  const [autosaveError, setAutosaveError] = React.useState<string | null>(null);
  const [pendingCount, setPendingCount] = React.useState(0);

  const clockOffsetMsRef = React.useRef(0);
  const revisionCounterRef = React.useRef(0);
  const questionIndexRef = React.useRef<Record<string, number>>({});
  const debounceTimersRef = React.useRef<
    Map<string, ReturnType<typeof setTimeout>>
  >(new Map());
  const queuedEntriesRef = React.useRef<Map<string, PendingSaveEntry>>(
    new Map(),
  );
  const failedEntriesRef = React.useRef<Map<string, PendingSaveEntry>>(
    new Map(),
  );
  const inFlightPromisesRef = React.useRef<Set<Promise<boolean>>>(new Set());
  const latestRevisionByKeyRef = React.useRef<Map<string, number>>(new Map());
  const expirySyncTriggeredRef = React.useRef<Set<string>>(new Set());

  const updatePendingCount = React.useCallback(() => {
    setPendingCount(
      queuedEntriesRef.current.size +
        failedEntriesRef.current.size +
        inFlightPromisesRef.current.size,
    );
  }, []);

  const refreshSession =
    React.useCallback(async (): Promise<ParticipantSessionPayload | null> => {
      try {
        const res = await fetch("/api/public/session", {
          method: "GET",
          credentials: "same-origin",
          cache: "no-store",
        });

        if (res.status === 401) {
          setSessionStatus("unauthenticated");
          setSessionError(null);
          setFlowId(null);
          setFlowStatus(null);
          setAssessments([]);
          setIdentity(null);
          setAttemptsByVersionId({});
          return null;
        }

        if (!res.ok) {
          const data = (await res.json().catch(() => ({}))) as {
            error?: string;
          };
          setSessionStatus("error");
          setSessionError(data.error ?? "Gagal memuat sesi pengerjaan.");
          return null;
        }

        const payload = (await res.json()) as ParticipantSessionPayload;
        const offset = new Date(payload.serverNow).getTime() - Date.now();
        clockOffsetMsRef.current = offset;

        const mappedAttempts = mapPayloadToAttempts(
          payload,
          offset,
          questionIndexRef.current,
        );

        setFlowId(payload.flowId);
        setFlowStatus(payload.flowStatus);
        setIdentity(payload.identity);
        setAssessments(payload.assessments);
        setAttemptsByVersionId(mappedAttempts);
        setActiveAssessmentIndex(payload.activeAssessmentIndex);
        setSessionStatus("ready");
        setSessionError(null);

        if (payload.allCompleted) {
          setCompletedSummary({
            participantName: payload.identity.fullName,
            assessments: payload.assessments.map((a) => ({
              id: a.id,
              title: a.title,
              status:
                mappedAttempts[a.id]?.status === "time_expired"
                  ? "time_expired"
                  : "submitted",
            })),
          });
        }

        return payload;
      } catch {
        setSessionStatus("error");
        setSessionError(
          "Koneksi terputus saat menghubungi server. Periksa jaringan Anda.",
        );
        return null;
      }
    }, []);

  React.useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

  const sendAutosaveEntry = React.useCallback(
    async (entry: PendingSaveEntry): Promise<boolean> => {
      const key = `${entry.attemptId}:${entry.questionId}`;
      setAutosaveStatus("saving");
      setAutosaveError(null);

      const promise = (async (): Promise<boolean> => {
        try {
          const res = await fetch(
            `/api/public/attempts/${entry.attemptId}/answers`,
            {
              method: "PUT",
              credentials: "same-origin",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                questionId: entry.questionId,
                clientRevision: entry.revision,
                answer: entry.answer,
              }),
            },
          );

          const data = (await res.json().catch(() => ({}))) as {
            code?: string;
            error?: string;
          };

          if (!res.ok) {
            // If server says attempt expired or locked, immediately reconcile state
            if (
              res.status === 409 &&
              (data.code === "ATTEMPT_EXPIRED" ||
                data.code === "ATTEMPT_LOCKED")
            ) {
              failedEntriesRef.current.delete(key);
              setAutosaveError(data.error ?? "Pengerjaan sudah terkunci.");
              await refreshSession();
              return false;
            }

            // Only mark failed if no newer revision has superseded this one
            if ((latestRevisionByKeyRef.current.get(key) ?? 0) <= entry.revision) {
              failedEntriesRef.current.set(key, entry);
              setAutosaveStatus("error");
              setAutosaveError(
                data.error ?? "Gagal menyimpan jawaban. Silakan coba lagi.",
              );
            }
            return false;
          }

          failedEntriesRef.current.delete(key);
          return true;
        } catch {
          if ((latestRevisionByKeyRef.current.get(key) ?? 0) <= entry.revision) {
            failedEntriesRef.current.set(key, entry);
            setAutosaveStatus("error");
            setAutosaveError(
              "Koneksi internet terputus. Perubahan belum tersimpan ke server.",
            );
          }
          return false;
        }
      })();

      inFlightPromisesRef.current.add(promise);
      updatePendingCount();

      const ok = await promise;
      inFlightPromisesRef.current.delete(promise);
      updatePendingCount();

      if (
        ok &&
        queuedEntriesRef.current.size === 0 &&
        failedEntriesRef.current.size === 0 &&
        inFlightPromisesRef.current.size === 0
      ) {
        setAutosaveStatus("saved");
        setAutosaveError(null);
      }

      return ok;
    },
    [refreshSession, updatePendingCount],
  );

  const retryFailedAutosaves = React.useCallback(async (): Promise<boolean> => {
    const entries = [...failedEntriesRef.current.values()];
    if (entries.length === 0) return true;
    const results = await Promise.all(entries.map((e) => sendAutosaveEntry(e)));
    return results.every(Boolean);
  }, [sendAutosaveEntry]);

  // Automatically retry failed autosaves when network connectivity returns
  React.useEffect(() => {
    const handleOnline = () => {
      if (failedEntriesRef.current.size > 0) {
        void retryFailedAutosaves();
      }
    };
    window.addEventListener("online", handleOnline);
    return () => window.removeEventListener("online", handleOnline);
  }, [retryFailedAutosaves]);

  // Warn participant before closing/refreshing tab while unsaved changes exist
  React.useEffect(() => {
    const hasUnsaved = pendingCount > 0 || autosaveStatus === "error";
    if (!hasUnsaved) return;

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [pendingCount, autosaveStatus]);

  const flushPendingAutosaves = React.useCallback(async (): Promise<boolean> => {
    // Cancel pending debounce timers and dispatch immediately
    const queued: PendingSaveEntry[] = [];
    for (const [key, timer] of debounceTimersRef.current.entries()) {
      clearTimeout(timer);
      debounceTimersRef.current.delete(key);
      const entry = queuedEntriesRef.current.get(key);
      if (entry) {
        queuedEntriesRef.current.delete(key);
        queued.push(entry);
      }
    }

    const dispatched = queued.map((entry) => sendAutosaveEntry(entry));
    const retried = await retryFailedAutosaves();
    const inFlight = [...inFlightPromisesRef.current.values()];
    const results = await Promise.all([...dispatched, ...inFlight]);

    return retried && results.every(Boolean) && failedEntriesRef.current.size === 0;
  }, [retryFailedAutosaves, sendAutosaveEntry]);

  const saveAnswer = React.useCallback(
    (
      assessmentVersionId: string,
      questionId: string,
      answer: AnswerValue,
      options?: { debounceMs?: number },
    ) => {
      const attempt = attemptsByVersionId[assessmentVersionId];
      if (
        !attempt ||
        attempt.status === "submitted" ||
        attempt.status === "time_expired"
      ) {
        return;
      }

      // Optimistically update local state for smooth UX (never claims "saved" until server 200)
      setAttemptsByVersionId((prev) => {
        const current = prev[assessmentVersionId];
        if (
          !current ||
          current.status === "submitted" ||
          current.status === "time_expired"
        ) {
          return prev;
        }
        return {
          ...prev,
          [assessmentVersionId]: {
            ...current,
            answers: {
              ...current.answers,
              [questionId]: answer,
            },
          },
        };
      });

      const revision = ++revisionCounterRef.current;
      const key = `${attempt.attemptId}:${questionId}`;
      latestRevisionByKeyRef.current.set(key, revision);

      const entry: PendingSaveEntry = {
        attemptId: attempt.attemptId,
        assessmentVersionId,
        questionId,
        answer,
        revision,
      };

      const existingTimer = debounceTimersRef.current.get(key);
      if (existingTimer) {
        clearTimeout(existingTimer);
        debounceTimersRef.current.delete(key);
      }

      const debounceMs =
        options?.debounceMs ?? (answer.type === "text" ? 500 : 0);

      setAutosaveStatus("saving");
      setAutosaveError(null);

      if (debounceMs > 0) {
        queuedEntriesRef.current.set(key, entry);
        updatePendingCount();

        const timer = setTimeout(() => {
          debounceTimersRef.current.delete(key);
          const latestEntry = queuedEntriesRef.current.get(key);
          queuedEntriesRef.current.delete(key);
          updatePendingCount();
          if (latestEntry) {
            void sendAutosaveEntry(latestEntry);
          }
        }, debounceMs);

        debounceTimersRef.current.set(key, timer);
      } else {
        queuedEntriesRef.current.delete(key);
        void sendAutosaveEntry(entry);
      }
    },
    [attemptsByVersionId, sendAutosaveEntry, updatePendingCount],
  );

  const registerParticipant = React.useCallback(
    async (
      values: Omit<ParticipantIdentity, "testDate">,
      idempotencyKey: string,
    ): Promise<RegisterActionResult> => {
      try {
        const res = await fetch("/api/public/register", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...values,
            idempotencyKey,
          }),
        });

        const data = (await res.json().catch(() => ({}))) as {
          flowStatus?: "in_progress" | "pending_verification";
          targetPath?: string;
          code?: string;
          error?: string;
        };

        if (!res.ok) {
          return {
            ok: false,
            code: data.code,
            error: data.error ?? "Gagal mendaftarkan peserta.",
          };
        }

        questionIndexRef.current = {};
        setCompletedSummary(null);
        await refreshSession();

        return {
          ok: true,
          flowStatus: data.flowStatus,
          targetPath: data.targetPath ?? "/assessment/instructions",
        };
      } catch {
        return {
          ok: false,
          error:
            "Koneksi internet terputus. Silakan periksa jaringan dan coba lagi.",
        };
      }
    },
    [refreshSession],
  );

  const startActiveAttempt = React.useCallback(
    async (
      assessmentVersionId: string,
    ): Promise<{ ok: boolean; error?: string }> => {
      const attempt = attemptsByVersionId[assessmentVersionId];
      if (!attempt) {
        return { ok: false, error: "Data pengerjaan tidak ditemukan." };
      }

      try {
        const res = await fetch(
          `/api/public/attempts/${attempt.attemptId}/start`,
          {
            method: "POST",
            credentials: "same-origin",
          },
        );

        const data = (await res.json().catch(() => ({}))) as {
          startedAt?: string | null;
          deadlineAt?: string | null;
          serverNow?: string;
          error?: string;
        };

        if (!res.ok) {
          return {
            ok: false,
            error: data.error ?? "Gagal memulai timer assessment.",
          };
        }

        if (data.serverNow) {
          clockOffsetMsRef.current =
            new Date(data.serverNow).getTime() - Date.now();
        }

        const serverNowMs = Date.now() + clockOffsetMsRef.current;
        const remaining = data.deadlineAt
          ? Math.max(
              0,
              Math.floor(
                (new Date(data.deadlineAt).getTime() - serverNowMs) / 1000,
              ),
            )
          : null;

        setAttemptsByVersionId((prev) => {
          const cur = prev[assessmentVersionId];
          if (!cur) return prev;
          return {
            ...prev,
            [assessmentVersionId]: {
              ...cur,
              status: "in_progress",
              instructionsAcknowledged: true,
              startedAt: data.startedAt ?? cur.startedAt,
              deadlineAt: data.deadlineAt ?? cur.deadlineAt,
              remainingSeconds: remaining,
            },
          };
        });

        setAutosaveStatus("idle");
        setAutosaveError(null);
        return { ok: true };
      } catch {
        return {
          ok: false,
          error: "Gagal menghubungi server untuk memulai assessment.",
        };
      }
    },
    [attemptsByVersionId],
  );

  const setCurrentQuestionIndex = React.useCallback(
    (assessmentVersionId: string, index: number) => {
      const definition = assessments.find((a) => a.id === assessmentVersionId);
      if (!definition) return;
      const safeIndex = Math.min(
        Math.max(index, 0),
        Math.max(definition.questions.length - 1, 0),
      );
      questionIndexRef.current[assessmentVersionId] = safeIndex;

      setAttemptsByVersionId((prev) => {
        const cur = prev[assessmentVersionId];
        if (!cur) return prev;
        return {
          ...prev,
          [assessmentVersionId]: {
            ...cur,
            currentQuestionIndex: safeIndex,
          },
        };
      });
    },
    [assessments],
  );

  const submitActiveAttempt = React.useCallback(
    async (assessmentVersionId: string): Promise<SubmitActionResult> => {
      const attempt = attemptsByVersionId[assessmentVersionId];
      if (!attempt) {
        return { ok: false, error: "Data pengerjaan tidak ditemukan." };
      }

      // Ensure all debounced & in-flight autosaves finish cleanly before finalization
      const flushed = await flushPendingAutosaves();
      if (!flushed) {
        return {
          ok: false,
          error:
            "Masih ada jawaban yang gagal tersimpan ke server. Periksa koneksi internet lalu tekan Coba Lagi sebelum mengirim.",
        };
      }

      try {
        const res = await fetch(
          `/api/public/attempts/${attempt.attemptId}/submit`,
          {
            method: "POST",
            credentials: "same-origin",
          },
        );

        const data = (await res.json().catch(() => ({}))) as {
          completionReason?: "submitted" | "time_expired" | null;
          completedAt?: string | null;
          allFlowCompleted?: boolean;
          hasNextAssessment?: boolean;
          error?: string;
          missingOrders?: number[];
        };

        if (!res.ok) {
          return {
            ok: false,
            error: data.error ?? "Gagal mengirim jawaban.",
            missingOrders: data.missingOrders,
          };
        }

        const nextStatus: AssessmentAttemptState["status"] =
          data.completionReason === "time_expired"
            ? "time_expired"
            : "submitted";

        setAttemptsByVersionId((prev) => {
          const cur = prev[assessmentVersionId];
          if (!cur) return prev;
          return {
            ...prev,
            [assessmentVersionId]: {
              ...cur,
              status: nextStatus,
              remainingSeconds:
                nextStatus === "time_expired" ? 0 : cur.remainingSeconds,
              completedAt: data.completedAt ?? new Date().toISOString(),
              completionReason:
                nextStatus === "time_expired"
                  ? "time_expired"
                  : "manual_submit",
            },
          };
        });

        if (data.allFlowCompleted && identity) {
          setCompletedSummary({
            participantName: identity.fullName,
            assessments: assessments.map((a) => {
              const st =
                a.id === assessmentVersionId
                  ? nextStatus
                  : attemptsByVersionId[a.id]?.status === "time_expired"
                    ? "time_expired"
                    : "submitted";
              return {
                id: a.id,
                title: a.title,
                status: st === "time_expired" ? "time_expired" : "submitted",
              };
            }),
          });
        } else {
          // Refresh session so next assessment's initial attempt is hydrated
          await refreshSession();
        }

        return {
          ok: true,
          allFlowCompleted: Boolean(data.allFlowCompleted),
          hasNextAssessment: Boolean(data.hasNextAssessment),
          completionReason: data.completionReason ?? "submitted",
        };
      } catch {
        return {
          ok: false,
          error:
            "Koneksi terputus saat mengirim jawaban. Silakan coba lagi.",
        };
      }
    },
    [
      assessments,
      attemptsByVersionId,
      flushPendingAutosaves,
      identity,
      refreshSession,
    ],
  );

  const tickTimer = React.useCallback(
    (assessmentVersionId: string) => {
      const attempt = attemptsByVersionId[assessmentVersionId];
      if (!attempt || attempt.status !== "in_progress" || !attempt.deadlineAt) {
        return;
      }

      const serverNowMs = Date.now() + clockOffsetMsRef.current;
      const remaining = Math.floor(
        (new Date(attempt.deadlineAt).getTime() - serverNowMs) / 1000,
      );

      if (remaining <= 0) {
        // Trigger server-authoritative expiration finalization once
        if (!expirySyncTriggeredRef.current.has(attempt.attemptId)) {
          expirySyncTriggeredRef.current.add(attempt.attemptId);
          void (async () => {
            await flushPendingAutosaves();
            await fetch(`/api/public/attempts/${attempt.attemptId}/submit`, {
              method: "POST",
              credentials: "same-origin",
            });
            await refreshSession();
          })();
        }

        setAttemptsByVersionId((prev) => {
          const cur = prev[assessmentVersionId];
          if (!cur) return prev;
          return {
            ...prev,
            [assessmentVersionId]: {
              ...cur,
              remainingSeconds: 0,
            },
          };
        });
        return;
      }

      setAttemptsByVersionId((prev) => {
        const cur = prev[assessmentVersionId];
        if (!cur || cur.remainingSeconds === remaining) return prev;
        return {
          ...prev,
          [assessmentVersionId]: {
            ...cur,
            remainingSeconds: remaining,
          },
        };
      });
    },
    [attemptsByVersionId, flushPendingAutosaves, refreshSession],
  );

  const advanceToNextAssessment = React.useCallback(() => {
    if (activeAssessmentIndex >= assessments.length - 1) return false;
    setActiveAssessmentIndex((idx) => Math.min(idx + 1, assessments.length - 1));
    setAutosaveStatus("idle");
    setAutosaveError(null);
    return true;
  }, [activeAssessmentIndex, assessments.length]);

  const clearClientSessionState = React.useCallback(() => {
    setCompletedSummary(null);
    setFlowId(null);
    setFlowStatus(null);
    setIdentity(null);
    setAssessments([]);
    setAttemptsByVersionId({});
    setSessionStatus("unauthenticated");
  }, []);

  const activeAssessment = assessments[activeAssessmentIndex] ?? null;
  const activeAttempt = activeAssessment
    ? (attemptsByVersionId[activeAssessment.id] ?? null)
    : null;

  const allAssessmentsCompleted = React.useMemo(
    () =>
      Boolean(completedSummary) ||
      (assessments.length > 0 &&
        assessments.every((a) => {
          const st = attemptsByVersionId[a.id]?.status;
          return st === "submitted" || st === "time_expired";
        })),
    [assessments, attemptsByVersionId, completedSummary],
  );

  const hasNextAssessment = activeAssessmentIndex < assessments.length - 1;

  const flow = React.useMemo<ParticipantFlowState>(
    () => ({
      identity,
      activeAssessmentIndex,
      attempts: attemptsByVersionId,
    }),
    [identity, activeAssessmentIndex, attemptsByVersionId],
  );

  const value = React.useMemo<ParticipantSessionContextValue>(
    () => ({
      isHydrated: sessionStatus !== "loading",
      sessionStatus,
      sessionError,
      flowId,
      flowStatus,
      assessments,
      flow,
      attemptsByVersionId,
      activeAssessment,
      activeAttempt,
      allAssessmentsCompleted,
      hasNextAssessment,
      autosaveStatus,
      autosaveError,
      hasUnsavedChanges: pendingCount > 0 || autosaveStatus === "error",
      completedSummary,
      refreshSession,
      registerParticipant,
      startActiveAttempt,
      setCurrentQuestionIndex,
      saveAnswer,
      retryFailedAutosaves,
      flushPendingAutosaves,
      submitActiveAttempt,
      advanceToNextAssessment,
      tickTimer,
      clearClientSessionState,
    }),
    [
      sessionStatus,
      sessionError,
      flowId,
      flowStatus,
      assessments,
      flow,
      attemptsByVersionId,
      activeAssessment,
      activeAttempt,
      allAssessmentsCompleted,
      hasNextAssessment,
      autosaveStatus,
      autosaveError,
      pendingCount,
      completedSummary,
      refreshSession,
      registerParticipant,
      startActiveAttempt,
      setCurrentQuestionIndex,
      saveAnswer,
      retryFailedAutosaves,
      flushPendingAutosaves,
      submitActiveAttempt,
      advanceToNextAssessment,
      tickTimer,
      clearClientSessionState,
    ],
  );

  return (
    <ParticipantSessionContext.Provider value={value}>
      {children}
    </ParticipantSessionContext.Provider>
  );
}

export function useParticipantSession() {
  const ctx = React.useContext(ParticipantSessionContext);
  if (!ctx) {
    throw new Error(
      "useParticipantSession must be used inside ParticipantSessionProvider.",
    );
  }
  return ctx;
}
