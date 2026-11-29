import { useEffect, useRef, useState } from "react";
import { AppApiError, callAppApi } from "../lib/app-api";
import type { InitialBlock, InitialPreview, InitialResult } from "../lib/initial-manual-plan";
import { MANUAL_WEEK_PLAN_VERSION, WEEK_PLAN_MESSAGES } from "../lib/manual-week-plan";
import type { DraftStudy } from "./weekly-plan-draft";

type Block = InitialBlock & { topicId: string | null };
type Review = InitialPreview & { blocks: Block[] };
type Command = {
  intent: "create_manual_week_plan"; contractVersion: string; capabilityVersion: number;
  profileId: string; weekStartDate: string; operationId: string;
  expectedConfigurationRevision: string; reviewedPayloadHash: string; blocks: Block[];
};
const definitiveRejections = new Set([
  "WEEK_PLAN_STALE", "REVIEW_PAYLOAD_MISMATCH", "WEEK_PLAN_NOT_READY", "PLAN_ALREADY_EXISTS",
  "PROTECTED_COMMITMENT_EXISTS", "MANUAL_WEEK_PLAN_UNAVAILABLE", "INVALID_MANUAL_WEEK_PLAN_PAYLOAD",
]);
const transportMessage = "İşlemin sonucu henüz doğrulanamadı. Aynı kaydın sonucunu tekrar kontrol edebilirsin.";

async function bounded<T>(request: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([request, new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error("TRANSPORT_TIMEOUT")), 25_000);
    })]);
  } finally {
    clearTimeout(timer);
  }
}

export function useNextWeekPlan(ownerId: string, profileId: string, weekStartDate: string, reload: () => void, onCreated?: () => void) {
  const mounted = useRef(false);
  const inFlight = useRef(false);
  const pending = useRef<Command | null>(null);
  const [review, setReview] = useState<Review | null>(null);
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  function resetReview() {
    setReview(null);
    setMessage(null);
  }

  async function inspect(studies: DraftStudy[]) {
    if (inFlight.current || pending.current || !studies.length) return;
    const blocks = studies.map(study => ({
      plannedDate: study.date, subjectId: study.subjectId, resourceId: study.resourceId ?? "",
      workMode: study.workMode ?? "", estimatedMinutes: study.minutes, detail: "", topicId: study.topicId || null,
    }));
    inFlight.current = true;
    setBusy(true);
    resetReview();
    try {
      const response = await bounded(callAppApi<Review>("/week-plan/preview", {
        method: "POST", expectedUserId: ownerId, body: { profileId, weekStartDate, blocks },
      }));
      if (!mounted.current) return;
      if (response.contractVersion !== MANUAL_WEEK_PLAN_VERSION || response.capabilityVersion !== 1
        || response.profileId !== profileId || response.weekStartDate !== weekStartDate || response.nextWeek !== weekStartDate) {
        throw new AppApiError("WEEK_PLAN_STALE", "");
      }
      if (!response.valid) {
        const messages = [...new Set([...response.errors.map(error => error.code), ...response.reasons])]
          .map(code => WEEK_PLAN_MESSAGES[code]).filter(Boolean);
        setMessage(messages.join(" ") || WEEK_PLAN_MESSAGES.WEEK_PLAN_NOT_READY!);
        reload();
      } else if (!response.reviewedPayloadHash || !response.configurationRevision || response.blocks.length !== blocks.length) {
        throw new Error("INVALID_REVIEW");
      } else {
        setReview(response);
      }
    } catch (error) {
      if (!mounted.current) return;
      setMessage(error instanceof AppApiError && WEEK_PLAN_MESSAGES[error.code] || "Plan incelenemedi. Tekrar deneyebilirsin.");
      if (error instanceof AppApiError && error.code === "WEEK_PLAN_STALE") reload();
    } finally {
      inFlight.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  async function save() {
    if (inFlight.current || (!pending.current && !review)) return;
    const existing = pending.current;
    const command = existing ?? {
      intent: "create_manual_week_plan", contractVersion: MANUAL_WEEK_PLAN_VERSION, capabilityVersion: 1,
      profileId, weekStartDate, operationId: crypto.randomUUID(),
      expectedConfigurationRevision: review!.configurationRevision, reviewedPayloadHash: review!.reviewedPayloadHash, blocks: review!.blocks,
    };
    pending.current = command;
    inFlight.current = true;
    setBusy(true);
    setChecking(true);
    setMessage(null);
    try {
      let result: InitialResult | undefined;
      if (existing) {
        const query = new URLSearchParams({ profileId, operationId: command.operationId });
        const outcome = await bounded(callAppApi<{ outcome: string; result: InitialResult | null }>(`/week-plan/operation?${query}`, { expectedUserId: ownerId }));
        if (outcome.outcome === "committed" && outcome.result) result = outcome.result;
        if (!mounted.current) return;
      }
      result ??= await bounded(callAppApi<InitialResult>("/week-plan/create", { method: "POST", expectedUserId: ownerId, body: command }));
      if (!mounted.current) return;
      if (!result.weeklyPlanId || result.taskIds?.length !== command.blocks.length || result.profileId !== profileId
        || result.weekStartDate !== weekStartDate || result.operationId !== command.operationId) throw new Error("INVALID_RECEIPT");
      onCreated?.();
    } catch (error) {
      if (!mounted.current) return;
      if (error instanceof AppApiError && definitiveRejections.has(error.code)) {
        pending.current = null;
        setChecking(false);
        resetReview();
        setMessage(WEEK_PLAN_MESSAGES[error.code] ?? WEEK_PLAN_MESSAGES.WEEK_PLAN_NOT_READY!);
        reload();
      } else {
        setMessage(error instanceof AppApiError && error.code === "UNAUTHORIZED" ? WEEK_PLAN_MESSAGES.UNAUTHORIZED! : transportMessage);
      }
    } finally {
      inFlight.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  return { inspect, save, review, busy, checking, message, resetReview };
}
