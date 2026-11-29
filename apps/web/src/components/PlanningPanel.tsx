import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppApiError, callAppApi, FRIENDLY_API_ERRORS } from "../lib/app-api";
import { DAY_NAMES, isoToday } from "../lib/roadmap";
import { validQuickWeekEdit } from "../lib/week-interactions";
import { initialDateLabel } from "../lib/initial-manual-plan";
import { reviewPlanChanges, type PlanReviewItem } from "../lib/plan-change-review";
import { Icon } from "./Icon";

const EXECUTION_CHANGED_EVENT = "kpss:execution-changed";

interface ApiTask {
  id: string;
  subject_id: string;
  resource_id: string | null;
  title: string;
  description: string | null;
  planned_date: string | null;
  estimated_minutes: number;
  work_mode: WorkMode | null;
  status: string;
  source_reason: string;
  subjects?: { name: string } | null;
  resources?: { name: string; resource_type: string } | null;
  task_progress: Array<{ completed_minutes: number; actual_study_minutes: number }>;
}

interface ApiPlan {
  id: string;
  available_minutes: number;
  planning_budget_minutes: number;
  planned_minutes: number;
  week_start_date: string;
  week_end_date: string;
  status: string;
}

interface PlanResponse { plan: ApiPlan | null; tasks: ApiTask[] }
interface RecommendationResponse { task: ApiTask; reason: string; remainingMinutes: number }
interface PlanOptions {
  weekStartDate: string;
  weekEndDate: string;
  availableMinutes: number;
  subjects: Array<{ id: string; name: string; sortOrder: number }>;
  resources: Array<{ id: string; subject_id: string; name: string; resource_type: string }>;
}

type WorkMode = "video" | "book" | "notes" | "questions" | "mock" | "review" | "other";
interface DraftBlock {
  key: string;
  plannedDate: string;
  subjectId: string;
  workMode: WorkMode;
  resourceId: string;
  detail: string;
  estimatedMinutes: string;
}

const WORK_MODES: Array<{ value: WorkMode; label: string }> = [
  { value: "video", label: "Video" },
  { value: "book", label: "Kaynak kitap" },
  { value: "notes", label: "Not" },
  { value: "questions", label: "Soru çözümü" },
  { value: "mock", label: "Deneme" },
  { value: "review", label: "Tekrar" },
  { value: "other", label: "Diğer" },
];

const REASON_LABELS: Record<string, string> = {
  overdue_important: "Önemli görev gecikmeye açık olduğu için öne çıktı.",
  continue_partial: "Yarım kalan çalışmayı bitirmek en verimli seçenek.",
  continue_in_progress: "Başladığın çalışmaya devam etmek en verimli seçenek.",
  due_revision: "Tekrar zamanı geldi.",
  critical_revision: "Gecikmiş tekrar unutma riskini artırıyor.",
  weak_topic: "Zayıf görünen konuya odaklanmak daha yüksek getiri sağlıyor.",
  important_topic: "Haftalık plandaki yüksek etkili görevlerden biri.",
  fits_available_window: "Şu anki zamanına en iyi uyan görev.",
  default: "Kalan süre ve önceliklere göre şu an en değerli seçenek bu.",
};

const DAY_LABELS = ["Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi", "Pazar"];

function minutesLabel(minutes: number) {
  return `${Math.floor(minutes / 60)}s ${minutes % 60}dk`;
}

function errorMessage(error: unknown) {
  if (error instanceof AppApiError && error.code === "MANUAL_PLAN_OVER_CAPACITY") {
    return "Seçtiğin gün veya haftanın kapasitesi bu süre için yeterli değil. Girdiğin süre ve gün korunuyor.";
  }
  if (error instanceof AppApiError && error.code === "DEMO_PLAN_SAVE_FAILED") {
    return "DEMO kaydı tamamlanamadı. Girdiğin değerler korunuyor, tekrar deneyebilirsin.";
  }
  if (error instanceof AppApiError) return FRIENDLY_API_ERRORS[error.code] ?? error.message;
  return error instanceof Error ? error.message : "İşlem tamamlanamadı.";
}

function addDays(dateString: string, days: number) {
  const date = new Date(`${dateString}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function dayLabel(date: string, weekStart: string) {
  const diff = Math.round((new Date(`${date}T12:00:00Z`).getTime() - new Date(`${weekStart}T12:00:00Z`).getTime()) / 86_400_000);
  const short = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short" }).format(new Date(`${date}T12:00:00Z`));
  return `${DAY_LABELS[Math.max(0, Math.min(6, diff))]} · ${short}`;
}

function varianceText(task: ApiTask) {
  const actual = task.task_progress?.[0]?.actual_study_minutes ?? 0;
  if (!actual) return null;
  const diff = actual - task.estimated_minutes;
  if (task.status !== "completed") return `${actual} dk çalışıldı`;
  if (diff > 5) return `${diff} dk planın üstünde`;
  if (diff < -5) return `${Math.abs(diff)} dk daha hızlı`;
  return "Planla uyumlu";
}

// Mirrors the existing whole-week replacement's protected-history rule.
function isReplaceable(task: ApiTask) {
  return ["planned", "ready", "rescheduled"].includes(task.status) &&
    !(task.task_progress?.[0]?.completed_minutes || task.task_progress?.[0]?.actual_study_minutes);
}

function taskDetail(task: ApiTask) {
  return task.description?.replace(/^Kaynak:\s*[^·]+(?:·\s*)?/, "") ?? "";
}

function reviewBlock(block: DraftBlock): PlanReviewItem {
  return { id: block.key, date: block.plannedDate, subjectId: block.subjectId, resourceId: block.resourceId,
    workMode: block.workMode, detail: block.detail, minutes: Number(block.estimatedMinutes) || 0 };
}

export function PlanningPanel({ initialDate, initialResourceId, compact = false, demo = false, onDraftChange, quickTaskId, onDetailedEdit, onWorkingChange }: {
  initialDate?: string; initialResourceId?: string; compact?: boolean; demo?: boolean;
  onDraftChange?: (dirty: boolean) => void;
  quickTaskId?: string; onDetailedEdit?: () => void; onWorkingChange?: (working: boolean) => void;
} = {}) {
  const initialized = useRef(false);
  const applying = useRef(false);
  const [editingDate, setEditingDate] = useState(initialDate ?? "");
  const [editingBlockKey, setEditingBlockKey] = useState("");
  const [reviewOpen, setReviewOpen] = useState(false);
  const [plan, setPlan] = useState<ApiPlan | null>(null);
  const [tasks, setTasks] = useState<ApiTask[]>([]);
  const [options, setOptions] = useState<PlanOptions | null>(null);
  const [draft, setDraft] = useState<DraftBlock[]>([]);
  const [initialDraft, setInitialDraft] = useState<DraftBlock[]>([]);
  const [recommendation, setRecommendation] = useState<RecommendationResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);
  useEffect(() => { setReviewOpen(false); }, [draft]);
  useEffect(() => {
    onDraftChange?.(JSON.stringify(draft) !== JSON.stringify(initialDraft));
  }, [draft, initialDraft, onDraftChange]);
  useEffect(() => { onWorkingChange?.(working); }, [working, onWorkingChange]);

  const load = useCallback(async () => {
    try {
      const [planResponse, optionResponse, active] = await Promise.all([
        callAppApi<PlanResponse>("/weekly-plan/current"),
        callAppApi<PlanOptions>("/weekly-plan/options"),
        quickTaskId ? callAppApi<{ session: { task_id: string } | null }>("/study-sessions/active", { method: "GET" }) : Promise.resolve(null),
      ]);
      setPlan(planResponse.plan);
      setTasks(planResponse.tasks.filter((task) => task.status !== "cancelled"));
      setOptions(optionResponse);
      setActiveTaskId(active?.session?.task_id ?? null);
      setError(null);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setLoading(false);
    }
  }, [quickTaskId]);

  useEffect(() => {
    const refresh = () => { void load(); };
    window.addEventListener(EXECUTION_CHANGED_EVENT, refresh);
    void load();
    return () => window.removeEventListener(EXECUTION_CHANGED_EVENT, refresh);
  }, [load]);

  useEffect(() => {
    if (!options || initialized.current) return;
    initialized.current = true;
    const manualTasks = tasks.filter((task) => task.source_reason === "manual" && task.planned_date && isReplaceable(task));
    const resource = options.resources.find((item) => item.id === initialResourceId);
    if (manualTasks.length) {
      const blocks = manualTasks.map((task) => ({
        key: task.id,
        plannedDate: task.planned_date!,
        subjectId: task.subject_id,
        workMode: task.work_mode ?? "other",
        resourceId: task.resource_id ?? "",
        detail: taskDetail(task),
        estimatedMinutes: String(task.estimated_minutes),
      }));
      if (resource) blocks.push({ key: crypto.randomUUID(), plannedDate: initialDate ?? options.weekStartDate, subjectId: resource.subject_id, workMode: resource.resource_type === "video_course" ? "video" : "book", resourceId: resource.id, detail: "", estimatedMinutes: "30" });
      setDraft(blocks);
      setInitialDraft(blocks);
      return;
    }
    const subjectId = resource?.subject_id ?? options.subjects[0]?.id ?? "";
    const blocks: DraftBlock[] = [{ key: crypto.randomUUID(), plannedDate: initialDate ?? options.weekStartDate, subjectId, workMode: resource && resource.resource_type !== "video_course" ? "book" : "video", resourceId: resource?.id ?? "", detail: "", estimatedMinutes: "60" }];
    setDraft(blocks);
    setInitialDraft(blocks);
  }, [options, tasks, initialResourceId, initialDate]);

  async function savePlan() {
    if (!options || applying.current || !reviewOpen || !quickValid) return;
    const validBlocks = draft.filter((block) => block.subjectId && Number(block.estimatedMinutes) > 0);
    if (!validBlocks.length) {
      setError("Haftaya en az bir çalışma ekle.");
      return;
    }
    applying.current = true;
    setWorking(true);
    setError(null);
    setSavedNotice(null);
    try {
      if (quickTaskId) {
        const [fresh, active] = await Promise.all([
          callAppApi<PlanResponse>("/weekly-plan/current", { method: "GET" }),
          callAppApi<{ session: { task_id: string } | null }>("/study-sessions/active", { method: "GET" }),
        ]);
        const target = fresh.tasks.find(task => task.id === quickTaskId);
        if (!target || !isReplaceable(target) || active.session?.task_id === quickTaskId
          || JSON.stringify(fresh.tasks.filter(task => task.status !== "cancelled")) !== JSON.stringify(tasks)) {
          setError("Plan veya çalışma durumu değişti. Girdiğin değerler korunuyor. Planı kapatıp güncel görevden yeniden aç.");
          return;
        }
      }
      const response = await callAppApi<PlanResponse>("/weekly-plan/manual", {
        method: "POST",
        body: {
          blocks: validBlocks.map((block) => ({
            plannedDate: block.plannedDate,
            subjectId: block.subjectId,
            workMode: block.workMode,
            resourceId: block.resourceId || null,
            detail: block.detail,
            estimatedMinutes: Number(block.estimatedMinutes),
          })),
        },
      });
      setPlan(response.plan);
      initialized.current = false;
      setTasks(response.tasks.filter((task) => task.status !== "cancelled"));
      setSavedNotice(demo ? "DEMO planı güncellendi. Değişiklik bu önizlemede görülebilir." : "Haftalık plan kaydedildi.");
      setReviewOpen(false);
      window.dispatchEvent(new Event(EXECUTION_CHANGED_EVENT));
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      applying.current = false;
      setWorking(false);
    }
  }

  async function recommend() {
    setWorking(true);
    setError(null);
    try {
      setRecommendation(await callAppApi<RecommendationResponse>("/tasks/next"));
    } catch (caught) {
      setRecommendation(null);
      setError(errorMessage(caught));
    } finally {
      setWorking(false);
    }
  }

  function addBlock(date?: string) {
    if (!options) return;
    const key = crypto.randomUUID();
    setDraft((current) => [...current, {
      key,
      plannedDate: date ?? options.weekStartDate,
      subjectId: options.subjects[0]?.id ?? "",
      workMode: "video",
      resourceId: "",
      detail: "",
      estimatedMinutes: "60",
    }]);
    if (compact) setEditingBlockKey(key);
  }

  function updateBlock(key: string, patch: Partial<DraftBlock>) {
    setDraft((current) => current.map((block) => block.key === key ? { ...block, ...patch } : block));
  }

  const totalDraftMinutes = useMemo(() => draft.reduce((sum, block) => sum + (Number(block.estimatedMinutes) || 0), 0), [draft]);
  const replacedTasks = tasks.filter(isReplaceable);
  const preservedTasks = tasks.filter((task) => !isReplaceable(task) && !["cancelled", "missed"].includes(task.status));
  const preservedMinutes = preservedTasks.reduce((sum, task) => sum + task.estimated_minutes, 0);
  const plannedMinutes = totalDraftMinutes + preservedMinutes;
  const registeredMinutes = tasks.reduce((sum, task) => sum + task.estimated_minutes, 0);
  const missedMinutes = tasks.filter(task => task.status === "missed").reduce((sum, task) => sum + task.estimated_minutes, 0);
  const review = reviewPlanChanges(replacedTasks.map(task => ({
    id: task.id, date: task.planned_date ?? "", subjectId: task.subject_id, resourceId: task.resource_id ?? "",
    workMode: task.work_mode ?? "other", detail: taskDetail(task), minutes: task.estimated_minutes,
  })), draft.map(reviewBlock));
  function reviewTitle(item: PlanReviewItem) {
    const subject = options?.subjects.find(subject => subject.id === item.subjectId)?.name ?? "Ders";
    const resource = options?.resources.find(resource => resource.id === item.resourceId)?.name;
    return [subject, item.detail || resource].filter(Boolean).join(" · ");
  }
  const visibleDraft = draft.filter(block => !compact || !editingDate || block.plannedDate === editingDate);
  const currentBlockKey = visibleDraft.find(block => block.key === editingBlockKey)?.key ?? visibleDraft[0]?.key;
  const quickOriginal = tasks.find(task => task.id === quickTaskId);
  const quickBlock = draft.find(block => block.key === quickTaskId);
  const quickAllowed = !quickTaskId || Boolean(quickOriginal && isReplaceable(quickOriginal)
    && quickOriginal.source_reason === "manual" && quickOriginal.planned_date && quickOriginal.planned_date >= isoToday()
    && activeTaskId !== quickTaskId && replacedTasks.every(task => draft.some(block => block.key === task.id)));
  const minDate = options?.weekStartDate && options.weekStartDate > isoToday() ? options.weekStartDate : isoToday();
  const quickValid = !quickTaskId || Boolean(quickAllowed && quickBlock && options
    && validQuickWeekEdit(quickBlock.estimatedMinutes, quickBlock.plannedDate, minDate, options.weekEndDate));
  const groupedTasks = useMemo(() => {
    const byDate = new Map<string, ApiTask[]>();
    for (const task of tasks.filter((item) => item.planned_date && item.status !== "cancelled")) {
      const list = byDate.get(task.planned_date!) ?? [];
      list.push(task);
      byDate.set(task.planned_date!, list);
    }
    return [...byDate.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [tasks]);

  if (loading) return <section className="planning-panel panel-card loading-panel"><div className="loading-line wide-line"/><div className="loading-line"/><div className="loading-card"/></section>;

  return <section className={`planning-panel panel-card pilot-plan-panel ${compact ? "is-compact-editor" : ""}`}>
    {!compact && <div className="panel-heading">
      <div><span className="panel-kicker">HAFTALIK PLAN</span><h2>Çalışmaları düzenle</h2><p>Gün, kaynak ve süreyi değiştir; kaydetmeden önce haftanın tamamını incele.</p></div>
      {options && <span className="status-pill good">Kapasite {minutesLabel(options.availableMinutes)}</span>}
    </div>}

    {error && <p className="error" role="alert">{error}</p>}
    {savedNotice && <p className="success-note">{savedNotice}</p>}

    {options && !savedNotice && <div className="weekly-builder">
      {(!compact || !reviewOpen) && <>
      {quickTaskId ? <div className="wv-quick-fields">
        <strong>{quickOriginal?.resources?.name ?? quickOriginal?.title ?? "Görev"}</strong>
        {quickBlock && quickAllowed ? <>
          <label>Planlanan süre<div className="wv-quick-minutes"><input aria-label="Planlanan süre" type="number" inputMode="numeric" min={10} max={480} step={5} value={quickBlock.estimatedMinutes}
            onChange={event => updateBlock(quickBlock.key, { estimatedMinutes: event.target.value })} /><span>dk</span></div></label>
          <label>Gün<select aria-label="Görev günü" value={quickBlock.plannedDate} onChange={event => updateBlock(quickBlock.key, { plannedDate: event.target.value })}>
            {DAY_LABELS.map((label, index) => {
              const date = addDays(options.weekStartDate, index);
              return <option key={date} value={date} disabled={date < minDate}>{initialDateLabel(date)}</option>;
            })}
          </select></label>
          {!quickValid && <p role="alert">Süre 10–480 dakika arasında, 5 dakikanın katı olmalı. Bu hafta içinde uygun bir gün seç.</p>}
          {onDetailedEdit && <button type="button" className="wv-button" onClick={onDetailedEdit}>Ayrıntılı plan düzenleme</button>}
        </> : <p role="status">Bu görev hızlı düzenlemeye uygun değil. Güncel planı incele.</p>}
      </div> : <>
      <div className="week-day-shortcuts" role="group" aria-label="Düzenlenecek gün">
        {DAY_LABELS.map((label, index) => {
          const date = addDays(options.weekStartDate, index);
          const minutes = draft.filter((block) => block.plannedDate === date).reduce((sum, block) => sum + (Number(block.estimatedMinutes) || 0), 0);
          return <button type="button" key={date} aria-label={label} aria-pressed={compact ? editingDate === date : undefined} className={`day-shortcut ${editingDate === date ? "active" : ""}`} onClick={() => compact ? setEditingDate(date) : addBlock(date)}><strong>{DAY_NAMES[index]}</strong><span>{minutes ? `${minutes} dk` : "—"}</span></button>;
        })}
      </div>

      {compact && <p className="wv-draft-context">Düzenlenebilir taslak {totalDraftMinutes} dk · korunan çalışmalar {preservedMinutes} dk.
        {missedMinutes > 0 && ` Kaçırılan görevlerin ${missedMinutes} dk kaydı Haftam toplamında yer alır.`}
      </p>}
      {compact && editingDate && <h3 className="wv-editor-day-title">{dayLabel(editingDate, options.weekStartDate)}</h3>}
      <div className="plan-block-list">
        {compact && visibleDraft.length === 0 && <p>Bu gün için taslak çalışma yok.</p>}
        {visibleDraft.map((block, index) => {
          const resources = options.resources.filter((resource) => resource.subject_id === block.subjectId);
          const subject = options.subjects.find(item => item.id === block.subjectId);
          const active = block.key === currentBlockKey;
          const fields = <div className="plan-block-row">
            <span className="block-index">{index + 1}</span>
            <label>Gün<select value={block.plannedDate} onChange={(event) => updateBlock(block.key, { plannedDate: event.target.value })}>{DAY_LABELS.map((label, dayIndex) => { const date = addDays(options.weekStartDate, dayIndex); return <option value={date} key={date}>{label}</option>; })}</select></label>
            <label>Ders<select value={block.subjectId} onChange={(event) => updateBlock(block.key, { subjectId: event.target.value, resourceId: "" })}>{options.subjects.map((subject) => <option value={subject.id} key={subject.id}>{subject.name}</option>)}</select></label>
            <label>Çalışma<select value={block.workMode} onChange={(event) => updateBlock(block.key, { workMode: event.target.value as WorkMode })}>{WORK_MODES.map((mode) => <option value={mode.value} key={mode.value}>{mode.label}</option>)}</select></label>
            <label>Kaynak<select value={block.resourceId} onChange={(event) => updateBlock(block.key, { resourceId: event.target.value })}><option value="">Kaynak seçme</option>{resources.map((resource) => <option value={resource.id} key={resource.id}>{resource.name}</option>)}</select></label>
            <label className="detail-field">Ne çalışacaksın?<input value={block.detail} onChange={(event) => updateBlock(block.key, { detail: event.target.value })} placeholder="Örn. Temel Kavramlar / Test 1" /></label>
            <label className="minute-field">Süre<input type="number" min="10" max="480" step="5" value={block.estimatedMinutes} onChange={(event) => updateBlock(block.key, { estimatedMinutes: event.target.value })} /></label>
            <button type="button" className="remove-block" aria-label="Çalışmayı kaldır" onClick={() => setDraft((current) => current.filter((item) => item.key !== block.key))}>×</button>
          </div>;
          return <article key={block.key} className={compact ? "wv-editor-block" : undefined}>
            {compact && <button type="button" aria-expanded={active} onClick={() => setEditingBlockKey(block.key)}>
              <strong>{subject?.name ?? "Ders"}</strong><span>{block.estimatedMinutes || "–"} dk</span><span className="wv-chevron" aria-hidden="true" />
            </button>}
            {(!compact || active) && fields}
          </article>;
        })}
      </div>

      </>}
      <div className="builder-footer">
        {!quickTaskId && <button type="button" className="ghost-action" onClick={() => addBlock(editingDate || undefined)}><span>＋</span> Çalışma ekle</button>}
        <div className="builder-total"><span>Haftalık plan</span><strong>{plannedMinutes} dk</strong><small>/ {options.availableMinutes} dk kapasite</small></div>
        <button type="button" className="primary-action" disabled={working || !quickValid || totalDraftMinutes <= 0 || plannedMinutes > options.availableMinutes} onClick={() => setReviewOpen(true)}><Icon name="calendar" />Değişiklikleri incele</button>
      </div>
      {plannedMinutes > options.availableMinutes && <p className="capacity-warning">Plan kapasiteni {minutesLabel(plannedMinutes - options.availableMinutes)} aşıyor. Birkaç süreyi azalt.</p>}
      </>}
      {reviewOpen && <section className="manual-plan-review" aria-label="Haftalık plan değişiklikleri">
        <h3>Değişiklikleri incele</h3>
        <p>{demo ? "DEMO taslağını onayladığında sentetik hafta güncellenir." : "Onayladığında haftanın bekleyen çalışmaları taslakla değiştirilir. Başlamış ve tamamlanmış çalışmalar korunur."}</p>
        <div className="wv-review-total"><span>Haftalık düzenleme toplamı</span><strong>{registeredMinutes - missedMinutes} → {plannedMinutes} dk</strong></div>
        <p className="wv-draft-context">Taslak {totalDraftMinutes} dk · korunan {preservedMinutes} dk
          {missedMinutes > 0 && ` · Haftam toplamında ayrıca ${missedMinutes} dk kaçırılan görev kaydı bulunur.`}
        </p>
        <div className="wv-review-changes">
          {review.changes.length === 0 && <p>Görev dağılımında değişiklik yok.</p>}
          {review.changes.map(change => {
            const item = change.after ?? change.before!;
            return <article key={change.id} data-change={change.labels[0]}>
              <div className="wv-change-labels">{change.labels.map(label => <span key={label}>{label}</span>)}</div>
              <strong>{reviewTitle(item)}</strong>
              <p>{change.before ? change.before.date ? initialDateLabel(change.before.date) : "Tarihsiz çalışma" : "Yeni çalışma"}
                {change.after && change.before?.date !== change.after.date && ` → ${initialDateLabel(change.after.date)}`}
              </p>
              <span>{change.before?.minutes ?? 0} → {change.after?.minutes ?? 0} dk</span>
            </article>;
          })}
        </div>
        {review.unchanged.length > 0 && <details className="wv-review-unchanged">
          <summary>Değişmeyen {review.unchanged.length} çalışma</summary>
          <ul>{review.unchanged.map(item => <li key={item.id}>{reviewTitle(item)}<span>{item.date ? initialDateLabel(item.date) : "Tarihsiz çalışma"} · {item.minutes} dk</span></li>)}</ul>
        </details>}
        {preservedTasks.length > 0 && <details className="wv-review-unchanged">
          <summary>Korunan {preservedTasks.length} çalışma · {preservedMinutes} dk</summary>
          <ul>{preservedTasks.map(task => <li key={task.id}>{task.title}<span>{task.planned_date && initialDateLabel(task.planned_date)} · {task.estimated_minutes} dk</span></li>)}</ul>
        </details>}
        <div className="wv-review-days" aria-label="Günlük önce ve sonra süreleri">{DAY_LABELS.map((label, index) => {
          const date = addDays(options.weekStartDate, index);
          const before = tasks.filter(task => task.planned_date === date && !["cancelled", "missed"].includes(task.status)).reduce((sum, task) => sum + task.estimated_minutes, 0);
          const after = draft.filter(block => block.plannedDate === date).reduce((sum, block) => sum + Number(block.estimatedMinutes), 0)
            + preservedTasks.filter(task => task.planned_date === date).reduce((sum, task) => sum + task.estimated_minutes, 0);
          return <p key={date} data-changed={before !== after}><span>{label}</span><strong>{before} → {after} dk</strong></p>;
        })}</div>
        {plannedMinutes > options.availableMinutes && <p className="capacity-warning">Plan, {options.availableMinutes} dk kapasiteyi aşıyor.</p>}
        <footer className="wv-review-actions">
          <button className="secondary-action" type="button" disabled={working} onClick={() => setReviewOpen(false)}>Düzenlemeye dön</button>
          <button className="primary-action" type="button" disabled={working || !quickValid || totalDraftMinutes <= 0 || plannedMinutes > options.availableMinutes} onClick={() => void savePlan()}>{working ? "Kaydediliyor…" : demo ? "DEMO planını onayla" : "Haftayı onayla ve kaydet"}</button>
        </footer>
      </section>}
    </div>}

    {!compact && plan && <div className="saved-week-plan">
      <div className="subsection-heading"><div><span className="panel-kicker">AKTİF PLAN</span><h3>Haftalık çalışma planı</h3></div><span>{tasks.filter((task) => task.status !== "cancelled").length} görev · {minutesLabel(tasks.filter((task) => task.status !== "cancelled").reduce((sum, task) => sum + task.estimated_minutes, 0))}</span></div>
      <div className="week-day-plan-grid">
        {groupedTasks.map(([date, dayTasks]) => <article className="day-plan-card" key={date}>
          <div className="day-plan-head"><strong>{dayLabel(date, plan.week_start_date)}</strong><span>{minutesLabel(dayTasks.reduce((sum, task) => sum + task.estimated_minutes, 0))}</span></div>
          <div className="day-plan-tasks">{dayTasks.map((task) => {
            const actual = task.task_progress?.[0]?.actual_study_minutes ?? 0;
            const variance = varianceText(task);
            return <div className={`day-plan-task ${task.status === "completed" ? "done" : ""}`} key={task.id}>
              <div><strong>{task.title}</strong><span>Plan {task.estimated_minutes} dk{actual ? ` · Gerçek ${actual} dk` : ""}</span></div>
              {variance && <em>{variance}</em>}
            </div>;
          })}</div>
        </article>)}
      </div>
    </div>}

    {!compact && <article className={`recommendation hero-recommendation compact-coach-card ${recommendation ? "has-task" : "empty"}`}>
      <div className="recommendation-visual"><span className="target-orbit"><Icon name="target" /></span></div>
      {recommendation ? <>
        <div className="recommendation-copy"><span className="eyebrow">SIRADAKİ GÖREV</span><h3>{recommendation.task.title}</h3><p>{REASON_LABELS[recommendation.reason] || REASON_LABELS.default}</p><div className="recommendation-chips"><span><Icon name="timer" />Kalan <strong>{recommendation.remainingMinutes} dk</strong></span></div></div>
        <div className="recommendation-actions"><button className="secondary-action" disabled={working} onClick={() => void recommend()}>Yenile</button></div>
      </> : <>
        <div className="recommendation-copy"><span className="eyebrow">KONTROL NOKTASI</span><h3>Sıradaki görevi görmek için planı kaydet.</h3></div>
        <div className="recommendation-actions"><button className="secondary-action" disabled={working || !plan} onClick={() => void recommend()}><Icon name="spark" />Sıradaki Görevi Kontrol Et</button></div>
      </>}
    </article>}
  </section>;
}
