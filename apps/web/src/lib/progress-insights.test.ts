import { describe, expect, it } from "vitest";
import {
  progressForecast, progressMonthOptions, progressPeriod, summarizeProgressSessions,
  type ProgressSession,
} from "./progress-insights";

const session = (started_at: string, duration_minutes: number | null, subject_id = "law"): ProgressSession => ({
  started_at, duration_minutes, subject_id, subjects: { name: subject_id === "law" ? "Hukuk" : "İktisat" },
});

describe("recorded study comparisons", () => {
  it("assigns a session to its Istanbul start day and keeps unknown time out of totals", () => {
    const result = summarizeProgressSessions([
      session("2026-10-31T21:05:00Z", 30),
      session("2026-11-01T00:30:00Z", 24, "econ"),
      session("2026-11-20T00:00:00Z", null),
      session("2026-12-02T00:00:00Z", 99),
    ], "2026-11-28");
    expect(result).toMatchObject({ minutes: 54, days: 1, count: 2, incomplete: 1 });
    expect(result.sessions.map(row => row.day)).toEqual(["2026-11-01", "2026-11-01"]);
    expect(progressPeriod(result, "2026-11-28", "month", "2026-11").subjects.map(row => row.minutes)).toEqual([30, 24]);
    expect(progressMonthOptions(result, "2026-11-28")).toContain("2026-10");
  });

  it("compares only the elapsed weekdays and keeps the full last week available", () => {
    const today = "2026-11-25";
    const result = summarizeProgressSessions([
      session("2026-11-17T09:00:00Z", 35),
      session("2026-11-21T09:00:00Z", 30),
      session("2026-11-25T09:00:00Z", 20),
    ], today);
    const week = progressPeriod(result, today, "week", "2026-11");
    expect(week).toMatchObject({ minutes: 20, compareStart: "2026-11-16", compareEnd: "2026-11-18", past: { minutes: 35 }, partial: true });
    expect(week.buckets[5]).toMatchObject({ minutes: null, previous: null });
    expect(progressPeriod(result, today, "previous-week", "2026-11").minutes).toBe(65);
  });

  it("retains very long saved durations in the total and makes them inspectable", () => {
    const result = summarizeProgressSessions([session("2026-08-04T09:00:00Z", 315), session("2026-10-01T09:00:00Z", 35)], "2026-11-28");
    expect(result.minutes).toBe(350);
    expect(result.longSessions).toEqual([expect.objectContaining({ day: "2026-08-04", minutes: 315 })]);
  });

  it("compares a selected historical month in full and clips a running month before later prior-month records", () => {
    const today = "2026-11-16";
    const result = summarizeProgressSessions([
      session("2026-09-30T12:00:00Z", 22),
      session("2026-10-12T12:00:00Z", 78),
      session("2026-10-31T12:00:00Z", 30),
      session("2026-11-01T12:00:00Z", 25, "econ"),
    ], today);
    const october = progressPeriod(result, today, "month", "2026-10");
    expect(october).toMatchObject({ minutes: 108, partial: false, past: { minutes: 22 } });
    const november = progressPeriod(result, today, "month", "2026-11");
    expect(november).toMatchObject({ minutes: 25, compareEnd: "2026-10-16", past: { minutes: 78 }, partial: true });
    expect(november.buckets.reduce((sum, bucket) => sum + (bucket.previous ?? 0), 0)).toBe(78);
  });
});

describe("topic pace preview", () => {
  const baseline = { completed: 12, inProgress: 3, remaining: 9, weeksRemaining: 10, projectedCompletionDate: "2027-02-06" };

  it("keeps the stored baseline and compares the scenario to the exam without changing topic counts", () => {
    const today = "2026-11-28";
    const exam = "2027-01-30";
    expect(progressForecast(baseline, today, exam, 1)).toMatchObject({ status: "behind", finish: "2027-02-06", remaining: 12 });
    expect(progressForecast(baseline, today, exam, 1.25)).toMatchObject({ status: "on-track", finish: "2027-01-23", remaining: 12 });
  });

  it("distinguishes missing data, missing exam dates, and completed first passes", () => {
    const today = "2026-11-28";
    expect(progressForecast({ ...baseline, projectedCompletionDate: null, weeksRemaining: null }, today, null, 1.5)).toMatchObject({ finish: null, status: "unknown" });
    expect(progressForecast(baseline, today, "2026-10-02", 1)).toMatchObject({ examDate: null, status: "no-exam" });
    expect(progressForecast({ ...baseline, inProgress: 0, remaining: 0 }, today, null, 1)).toMatchObject({ finish: null, status: "complete" });
  });
});
