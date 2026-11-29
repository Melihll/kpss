import { lazy, Suspense, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Icon } from "../components/Icon";
import { TaskMaterialOpenButton, TaskMaterialSummary } from "../components/TaskMaterialSummary";
import { useTaskMaterialDrawer } from "../hooks/useTaskMaterialDrawer";
import { useWeeklyStudyView } from "../hooks/useWeeklyStudyView";
import { useWeekStudyAction } from "../hooks/useWeekStudyAction";
import { useMotion } from "../components/motion/MotionPreference";
import { canQuickEditWeekTask, isRemainingWeekTask } from "../lib/week-interactions";
import { initialDateLabel } from "../lib/initial-manual-plan";
import { compactMinutesLabel, DAY_NAMES, WORK_MODE_LABELS } from "../lib/roadmap";
import { canOpenFirstPlan, fulfillmentLabel, minutesLabel, WEEK_STATUS, type WeekDay, type WeekMetrics, type WeekTask, type WeeklyStudyView } from "../lib/weekly-study-view";
import { canOpenWeekEditor, type DraftStudy } from "./weekly-plan-draft";
import "./weekly-view.css";
import "./week-v5.css";
import type { WeekDemoRequest } from "./WeekDemoPanels";

const WeekDemoPanels = import.meta.env.DEV ? lazy(() => import("./WeekDemoPanels")) : null;
const WeeklyPlanEditor = lazy(() => import("./WeeklyPlanEditor").then(module => ({ default: module.WeeklyPlanEditor })));
const currentWeekEditingEnabled = import.meta.env.VITE_KPSS_WEEK_EDITOR_PREVIEW === "true";

const STATUSES: Record<string, string> = {
  planned: "Planlandı", ready: "Hazır", pending: "Bekliyor", in_progress: "Çalışılıyor",
  partially_completed: "Kısmen tamamlandı", completed: "Tamamlandı", missed: "Kaçırıldı",
  cancelled: "İptal edildi", rescheduled: "Yeniden tarihlendi", blocked: "Engelli",
};
const dateNumber = new Intl.DateTimeFormat("tr-TR", { day: "numeric", timeZone: "UTC" });
const shortDate = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", timeZone: "UTC" });
const longDate = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const calendarDate = (date: string) => new Date(date + "T12:00:00Z");

function weekRangeLabel(start: string, end: string) {
  const first = calendarDate(start);
  const last = calendarDate(end);
  if (first.getUTCFullYear() !== last.getUTCFullYear()) return `${longDate.format(first)} — ${longDate.format(last)}`;
  const startLabel = first.getUTCMonth() === last.getUTCMonth() ? dateNumber.format(first) : shortDate.format(first);
  return `${startLabel} — ${shortDate.format(last)}`;
}

export function WeeklyMetrics({ metrics, compact = false }: { metrics: WeekMetrics; compact?: boolean }) {
  const values = [["Beyan", metrics.declaredMinutes], ["Efektif kapasite", metrics.effectiveMinutes], ["Planlandı", metrics.plannedMinutes], ["Plan kredisi", metrics.plannedCreditMinutes], ["Çalışıldı", metrics.actualMinutes], ["Kalan iş", metrics.remainingPlannedMinutes], ["Ayrılmamış zaman", metrics.unallocatedMinutes]] as const;
  return <dl className={`wv-metrics ${compact ? "wv-compact" : ""}`}>{values.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{minutesLabel(value)}</dd></div>)}</dl>;
}

function WeekDetails({ data, controls }: { data: WeeklyStudyView; controls: ReactNode }) {
  const totals = data.totals;
  return <details className="wv-definition">
    <summary>Haftalık ayrıntılar</summary>
    <div className="wv-details-result"><span>Plan karşılığı <strong>{fulfillmentLabel(totals.planFulfillmentPercent)}</strong></span><span>{totals.completedTaskCount}/{totals.taskCount} görev tamamlandı</span></div>
    <WeeklyMetrics metrics={totals} compact />
    {controls}
    <p>Plan karşılığı, plan kredisinin planlanan süreye oranıdır. Gerçek çalışma, İstanbul takviminde bu hafta başlayan bitirilmiş oturumların süresidir. {minutesLabel(totals.extraActualMinutes)} ek çalışma plan kredisine katılmaz.</p>
    <p>Efektif kapasite takvim ve istisnalar sonrası kullanılabilir süreyi, kalan iş açık görevlerin yükünü gösterir. N/A doğrulanamayan veya paydası sıfır değerdir.</p>
    <p>Takvimde kazanılan plan kredisi: {minutesLabel(totals.calendarPlannedCreditMinutes)}. {totals.weeklyCeilingMinutes != null && `Haftalık planlama tavanı: ${minutesLabel(totals.weeklyCeilingMinutes)}.`}</p>
  </details>;
}

function WeekSummary({ data, actions, controls }: { data: WeeklyStudyView; actions?: ReactNode; controls: ReactNode }) {
  const totals = data.totals;
  const metrics = [
    ["Planlanan süre", totals.plannedMinutes],
    ["Gerçek çalışma", totals.actualMinutes],
    ["Plan kredisi", totals.plannedCreditMinutes],
  ] as const;
  const percent = totals.planFulfillmentPercent;
  return <section className="wv-summary" aria-label="Haftalık özet" data-week-start={data.weekStart} data-plan-ids={data.plans.map(plan => plan.id).join(",")}>
    <div className="wv-summary-top">
      <dl className="wv-key-metrics">
        {metrics.map(([label, value]) => <div key={label}>
          <dt>{label}</dt><dd>{minutesLabel(value)}</dd>
        </div>)}
      </dl>
      <div className="wv-fulfillment">
        <strong>{fulfillmentLabel(percent)}</strong>
        <div><span>Plan karşılığı</span><span>{totals.completedTaskCount}/{totals.taskCount} görev tamamlandı</span></div>
      </div>
      {actions}
    </div>
    {percent != null && <progress aria-label="Haftalık plan karşılığı" value={percent} max={100} />}
    <div className="wv-summary-tools">
      <WeekDetails data={data} controls={controls} />
    </div>
    {totals.activeSessionCount > 0 && <p className="wv-day-note" role="status">{totals.activeSessionCount} açık oturum var. Süresi bitirilince gerçek çalışmaya eklenir.</p>}
  </section>;
}

/** Mobile header uses the accepted release's WeekPage markup and shared styles. */
function OriginalMobileHeader({ data, demo, actions }: { data: WeeklyStudyView; demo: boolean; actions: ReactNode }) {
  const totals = data.totals;
  return <div className="wv-original-mobile">
    <header className="page-header compact-header week-page-header wv-live-mobile-header">
      <div>
        <span className="page-eyebrow">Haftam {demo && <span className="wv-demo">DEMO</span>}</span>
        <h1>{weekRangeLabel(data.weekStart, data.weekEnd)}</h1>
        <p>{compactMinutesLabel(totals.plannedMinutes)} planlandı · {totals.actualMinutes == null ? "N/A" : compactMinutesLabel(totals.actualMinutes)} çalışıldı</p>
        <p className="week-capacity-context">Plan kredisi {minutesLabel(totals.plannedCreditMinutes)} · Efektif kapasite {minutesLabel(totals.effectiveMinutes)}</p>
      </div>
      <div className="week-progress-editorial"><strong>{fulfillmentLabel(totals.planFulfillmentPercent)}</strong><span>Plan karşılığı · {totals.completedTaskCount}/{totals.taskCount} görev</span></div>
      {actions}
    </header>
    {totals.planFulfillmentPercent != null && <div className="thin-progress" role="progressbar" aria-label="Haftalık plan karşılığı" aria-valuemin={0} aria-valuemax={100} aria-valuenow={totals.planFulfillmentPercent}>
      <i style={{ width: `${Math.max(0, Math.min(100, totals.planFulfillmentPercent))}%` }} />
    </div>}
  </div>;
}

function DaySelector({ days, today, selected, onSelect, editor = false }: { days: WeekDay[]; today: string; selected: string; onSelect: (day: string) => void; editor?: boolean }) {
  const dayButtons = useRef<Array<HTMLButtonElement | null>>([]);
  const { reduced } = useMotion();
  const selectedDayIndex = Math.max(0, days.findIndex(day => day.date === selected));
  useEffect(() => {
    if (!window.matchMedia("(max-width: 760px)").matches) return;
    dayButtons.current[selectedDayIndex]?.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "nearest", inline: "center" });
  }, [selectedDayIndex, reduced]);
  function navigate(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const keyMoves: Record<string, number> = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 };
    let next = index;
    if (event.key === "Home") next = 0;
    else if (event.key === "End") next = days.length - 1;
    else if (event.key in keyMoves) next = Math.max(0, Math.min(days.length - 1, index + keyMoves[event.key]!));
    else return;
    const nextDay = days[next];
    if (!nextDay) return;
    event.preventDefault();
    onSelect(nextDay.date);
    window.requestAnimationFrame(() => dayButtons.current[next]?.focus());
  }
  return <div className="week-calendar-scroll wv-calendar-scroll"><div className="week-calendar wv-day-tabs" role="tablist" aria-label="Haftanın günleri"
    style={{ "--week-active-index": selectedDayIndex } as CSSProperties}>
    {days.map((day, index) => {
      const isToday = day.date === today;
      const completed = !editor && day.tasks.length > 0 && day.tasks.every(task => task.status === "completed");
      const remaining = editor ? day.plannedMinutes : day.remainingPlannedMinutes;
      const empty = editor ? !remaining : !day.tasks.length;
      return <button key={day.date} id={`${editor ? "week-editor" : "wv"}-tab-${day.date}`} type="button" role="tab" aria-controls={editor ? `week-editor-day-${day.date}` : "wv-selected-day"}
        aria-selected={day.date === selected} tabIndex={day.date === selected ? 0 : -1}
        aria-label={`${initialDateLabel(day.date)}${isToday ? ", bugün" : ""}${editor ? `, ${remaining ?? 0} dakika planlandı` : `, ${day.tasks.length} görev${completed ? ", tümü tamamlandı" : day.tasks.length && remaining != null ? `, kalan ${compactMinutesLabel(remaining)}` : ""}`}`}
        className={`${day.date === selected ? "active" : ""} ${isToday ? "today" : ""} ${completed ? "day-complete" : ""} ${empty ? "day-empty" : ""}`}
        ref={node => { dayButtons.current[index] = node; }}
        data-today={isToday} onClick={() => onSelect(day.date)} onKeyDown={event => navigate(event, index)}>
        <span>{DAY_NAMES[(calendarDate(day.date).getUTCDay() + 6) % 7]}</span>
        <strong>{dateNumber.format(calendarDate(day.date))}</strong>
        <small>{empty ? "—" : remaining == null ? "N/A" : remaining === 0 ? "—" : compactMinutesLabel(remaining)}</small>
        {completed && <span className="day-state-icon" aria-label="Tamamlandı"><Icon name="check" weight="bold" /></span>}
      </button>;
    })}
  </div></div>;
}

function Task({ task, index, materialUnavailable, moveDates, onMove, openMaterial, onQuickEdit, study }: {
  task: WeekTask; index: number; materialUnavailable?: boolean; moveDates: string[];
  onMove: (task: WeekTask, date: string) => void; openMaterial?: (task: WeekTask) => void;
  onQuickEdit?: () => void; study?: ReturnType<typeof useWeekStudyAction>;
}) {
  const [target, setTarget] = useState("");
  const previousStatus = useRef(task.status);
  const [justCompleted, setJustCompleted] = useState(false);
  const { reduced } = useMotion();
  useEffect(() => {
    const changed = previousStatus.current !== task.status;
    previousStatus.current = task.status;
    setJustCompleted(false);
    if (!changed || task.status !== "completed" || reduced) return;
    setJustCompleted(true);
    const timer = window.setTimeout(() => setJustCompleted(false), 250);
    return () => window.clearTimeout(timer);
  }, [task.status, reduced]);
  const actual = task.task_progress?.[0]?.actual_study_minutes;
  const resourceName = task.resources?.name;
  const taskNotes = [resourceName && resourceName !== task.title ? task.title : null, task.description].filter(Boolean).join(" · ");
  const status = STATUSES[task.status] ?? task.status;
  const hasDistinctStatus = !["planned", "ready", "pending"].includes(task.status);
  return <details name="wv-week-tasks" className={`wv-task ${justCompleted ? "wv-task--completed-now" : ""}`} data-task-id={task.id} data-resource-id={task.resources?.id} data-status={task.status}>
    <summary>
      <span className="wv-task-node" aria-hidden="true">{task.status === "completed" ? <Icon name="check" size={15} weight="bold" /> : String(index + 1).padStart(2, "0")}</span>
      <span className="wv-task-name">
        <span className="wv-task-kicker">{task.subjects?.name ?? "Ders"}{hasDistinctStatus && <span className="wv-task-status">{status}</span>}</span>
        <strong>{resourceName ?? task.title}</strong>
      </span>
      <span className="wv-task-meta"><span>{WORK_MODE_LABELS[task.work_mode ?? "other"] ?? "Çalışma"}</span><b>{minutesLabel(task.estimated_minutes)}</b></span>
      <Icon className="wv-task-arrow" name="arrow" size={16} />
    </summary>
    <div className="wv-task-detail">
      <div className="wv-task-material">
        {materialUnavailable ? <p role="status">Materyal ayrıntıları yüklenemedi. Kayıtlı görev ve kaynak bilgileri korunuyor.</p> : <TaskMaterialSummary task={task} />}
        {!materialUnavailable && openMaterial && <TaskMaterialOpenButton task={task} onOpen={() => openMaterial(task)} />}
      </div>
      {taskNotes && <p>{taskNotes}</p>}
      {task.protected && <p>Korunan çalışma · tarih, kaynak ve ilerleme kayıtları korunuyor.</p>}
      {task.progressMissing && <p role="status">İlerleme kaydı eksik. Kredi ve kalan süre doğrulanamıyor.</p>}
      <div className="wv-task-actions">
        {task.eligibleToday && (study ? <button className="wv-button wv-primary" type="button" disabled={study.busy || !study.ready} onClick={() => void study.start(task.id)}>
          <Icon name="play" size={16} weight="fill" />{study.busy ? "Açılıyor…" : study.session ? "Çalışmaya dön" : "Çalışmaya Başla"}
        </button> : <Link className="wv-button wv-primary" to={`/?task=${encodeURIComponent(task.id)}`}>Çalışmaya dön</Link>)}
        {onQuickEdit && <button className="wv-button" type="button" onClick={onQuickEdit}>Hızlı düzenle</button>}
        <details className="wv-duration">
          <summary className="wv-button">Süre detayları</summary>
          <dl>
            <div><dt>Planlanan</dt><dd>{minutesLabel(task.estimated_minutes)}</dd></div>
            <div><dt>Gerçek çalışma</dt><dd>{minutesLabel(actual)}</dd></div>
            <div><dt>Plan kredisi</dt><dd>{minutesLabel(task.plannedCreditMinutes)}</dd></div>
            <div><dt>Kalan iş</dt><dd>{minutesLabel(task.remainingPlannedMinutes)}</dd></div>
          </dl>
          <p>{minutesLabel(task.remainingPlannedMinutes)} kaldı. Ek çalışma, kalan işi kendiliğinden azaltmaz.</p>
        </details>
        {moveDates.length > 0 && <details className="wv-duration">
          <summary className="wv-button">Görevi taşı</summary>
          <div className="wv-move">
            <label>Taşınacak gün<select value={target} onChange={event => setTarget(event.target.value)}>
              <option value="">Gün seç</option>
              {moveDates.map(date => <option key={date} value={date}>{initialDateLabel(date)}</option>)}
            </select></label>
            <button className="wv-button" type="button" disabled={!moveDates.includes(target)} onClick={() => onMove(task, target)}>Taşımayı incele</button>
          </div>
        </details>}
      </div>
    </div>
  </details>;
}

function DayStudySummary({ day, today, study, demo }: {
  day: WeekDay; today: string; study: ReturnType<typeof useWeekStudyAction>; demo: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const media = window.matchMedia("(min-width:1440px)");
    const update = () => setWide(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  const remaining = day.tasks.filter(isRemainingWeekTask).length;
  const next = day.date === today ? day.tasks.find(task => task.id === study.next?.id && task.eligibleToday) : null;
  const canReturnToday = day.date === today && day.tasks.some(task => task.eligibleToday);
  const emptyStudyMessage = day.date !== today
    ? "Bu günün görevlerini planlanan tarihte açabilirsin."
    : demo ? "Başlatılabilecek uygun çalışma yok." : "Bugün için dönülebilecek görev yok.";
  return <aside className="wv-daily-summary" aria-label="Seçilen gün özeti">
    <button type="button" className="wv-daily-toggle" aria-expanded={wide || expanded} aria-controls="wv-daily-content" onClick={() => setExpanded(value => !value)}>
      <span>Gün özeti</span><span>{remaining} kalan görev <span aria-hidden="true">⌄</span></span>
    </button>
    <div id="wv-daily-content" hidden={!wide && !expanded}>
      <h3>Günün özeti</h3>
      <dl><div><dt>Planlanan</dt><dd>{minutesLabel(day.plannedMinutes)}</dd></div>
        <div><dt>Gerçek çalışma</dt><dd>{minutesLabel(day.actualMinutes)}</dd></div>
        <div><dt>Kalan görev</dt><dd>{remaining}</dd></div></dl>
      <div className="wv-next-study" key={day.date}>
        <span className="wv-next-label">{demo ? (study.session ? "Açık çalışman" : "Sıradaki çalışma") : "Çalışmaya dönüş"}{demo && <span className="wv-demo">DEMO</span>}</span>
        {demo && study.session ? <>
          <strong>{study.session.tasks?.title ?? "Aktif çalışma oturumu"}</strong>
          <Link className="wv-button wv-primary" to="/session"><Icon name="play" size={16} />Çalışmaya dön</Link>
        </> : demo && next ? <>
          <strong>{next.subjects?.name ?? next.title}</strong>
          <p>{next.resources?.name ?? next.title}</p><span>{minutesLabel(next.remainingPlannedMinutes)} kalan çalışma</span>
          <button className="wv-button wv-primary" type="button" disabled={!study.ready || study.busy} onClick={() => void study.start(next.id)}>
            <Icon name="play" size={16} weight="fill" />{study.busy ? "Başlatılıyor…" : ["in_progress", "partially_completed"].includes(next.status) ? "Çalışmaya Dön" : "Çalışmaya Başla"}
          </button>
        </> : !demo && canReturnToday ? <p>Çalışmaya dönmek için görev ayrıntısını aç.</p>
          : <p>{study.error ?? (demo && !study.ready ? "Çalışma durumu yükleniyor…" : emptyStudyMessage)}</p>}
        {study.error && <p role="alert">{study.error}</p>}
        {demo && !study.ready && <button type="button" className="wv-button" onClick={() => void study.retry()}>Çalışma durumunu yenile</button>}
      </div>
    </div>
  </aside>;
}

export function WeekPage() {
  const [params, setParams] = useSearchParams();
  const requestedWeek = params.get("weekStart") ?? undefined;
  const createRequested = params.get("edit") === "create";
  const { data, ownerId, loading, error, retry } = useWeeklyStudyView(requestedWeek);
  const [selectedDate, setSelectedDate] = useState("");
  const [onlyRemaining, setOnlyRemaining] = useState(false);
  const [demoRequest, setDemoRequest] = useState<WeekDemoRequest | null>(null);
  const [editor, setEditor] = useState<{ base: WeeklyStudyView; ownerId: string; date: string; requestedWeek?: string; creating?: boolean } | null>(null);
  const [createdWeek, setCreatedWeek] = useState<{ week: string; owner: string; profile: string }>();
  const [savedDraft, setSavedDraft] = useState<{ profileId: string; ownerId: string; weekStart: string; revision: string; studies: DraftStudy[] } | null>(null);
  const page = useRef<HTMLElement>(null);
  const restoreEditorFocus = useRef(false);
  const restoreRequest = useRef<WeekDemoRequest | null>(null);
  const { openTaskMaterial, materialDrawer } = useTaskMaterialDrawer(() => void retry());
  const demo = import.meta.env.DEV && data?.revision === "visual";
  const study = useWeekStudyAction(demo);
  const { reduced } = useMotion();
  const current = data?.weekStart === data?.currentWeek;
  const day = data?.days.find(item => item.date === selectedDate)
    ?? data?.days.find(item => item.date === data.today) ?? data?.days[0];
  const date = day?.date;
  const editorOpen = Boolean(editor && requestedWeek === editor.requestedWeek && Boolean(editor.creating) === createRequested && (!ownerId || ownerId === editor.ownerId)
    && (!data || data.profileId === editor.base.profileId));
  const sameDraft = (view: WeeklyStudyView, owner?: string) => savedDraft && savedDraft.ownerId === owner
    && savedDraft.profileId === view.profileId && savedDraft.weekStart === view.weekStart && savedDraft.revision === view.revision;
  const closeEditor = () => {
    restoreEditorFocus.current = true;
    setEditor(null);
    if (createRequested) {
      const next = new URLSearchParams(params);
      next.delete("edit");
      setParams(next, { replace: true });
    }
  };
  useEffect(() => { if (editor && !editorOpen) setEditor(null); }, [editor, editorOpen]);
  useEffect(() => {
    if (!createRequested || editor || !data || !ownerId || demo || !data.hasAnyPlan
      || data.weekStart !== requestedWeek || data.weekStart !== data.nextWeek || data.plans.length || !canOpenWeekEditor(data)) return;
    setEditor({ base: data, ownerId, date: data.weekStart, requestedWeek, creating: true });
  }, [createRequested, editor, data, ownerId, demo, requestedWeek]);
  useEffect(() => {
    if (!editor && restoreEditorFocus.current && data) {
      restoreEditorFocus.current = false;
      const trigger = [...(page.current?.querySelectorAll<HTMLElement>(".week-editor-trigger") ?? [])].find(element => element.offsetParent !== null);
      (trigger ?? page.current?.querySelector<HTMLElement>(".wv-header h1"))?.focus({ preventScroll: true });
    }
  }, [data, editor]);
  const closePanel = () => {
    restoreRequest.current = demoRequest;
    setDemoRequest(null);
  };
  useEffect(() => {
    if (!data || demoRequest || !restoreRequest.current) return;
    let focusTimer: number | undefined;
    const timer = window.setTimeout(() => {
      const request = restoreRequest.current;
      if (!request) return;
      let trigger: HTMLElement | undefined;
      if (request.kind === "quick") {
        const card = [...(page.current?.querySelectorAll<HTMLDetailsElement>(".wv-task") ?? [])].find(element => element.dataset.taskId === request.task.id);
        if (card) {
          card.open = true;
          trigger = [...card.querySelectorAll("button")].find(button => button.textContent === "Hızlı düzenle");
        }
      }
      trigger ??= page.current?.querySelector<HTMLElement>(request.kind === "add" ? ".wv-header-actions .wv-primary" : ".wv-header-actions button") ?? undefined;
      if (trigger) {
        const receiver = trigger;
        focusTimer = window.setTimeout(() => {
          if (!receiver.isConnected) return;
          receiver.focus({ preventScroll: true });
          if (document.activeElement === receiver) restoreRequest.current = null;
        }, reduced ? 0 : 240);
      }
    }, 80);
    return () => { window.clearTimeout(timer); window.clearTimeout(focusTimer); };
  }, [data, demoRequest, reduced]);
  const updateWeek = (week?: string) => {
    const next = new URLSearchParams(params);
    next.delete("edit");
    if (week) next.set("weekStart", week);
    else next.delete("weekStart");
    setSelectedDate("");
    setParams(next);
  };
  const controls = <div className="wv-week-controls">
    {data && <label><span className="sr-only">Gösterilen hafta</span><select value={data.weekStart} onChange={event => updateWeek(event.target.value)}>
      <option value={data.currentWeek}>Bu hafta · {shortDate.format(calendarDate(data.currentWeek))}</option>
      {data.nextWeek !== data.currentWeek && <option value={data.nextWeek}>Gelecek hafta · {shortDate.format(calendarDate(data.nextWeek))}</option>}
      {data.knownHistoricalWeeks.map(week => <option key={week} value={week}>Geçmiş · {shortDate.format(calendarDate(week))}</option>)}
    </select></label>}
    <button className="wv-button wv-icon-button" type="button" aria-label="Yenile" title="Yenile" disabled={loading} onClick={() => void retry()}><Icon name="repeat" size={17} /></button>
  </div>;
  const nextWeekSelected = data?.weekStart === data?.nextWeek;
  const canOpenEditor = currentWeekEditingEnabled && data && ownerId && date && data.plans.length > 0 && canOpenWeekEditor(data);
  const nextWeekUrl = data && ownerId && !demo && data.hasAnyPlan && data.nextWeek > data.currentWeek
    && (current || (nextWeekSelected && !data.plans.length))
    ? `/week?${new URLSearchParams({ weekStart: data.nextWeek, edit: "create" })}` : null;
  const actions = (canOpenEditor || nextWeekUrl || (demo && current && date)) && <div className="wv-header-actions">
    {canOpenEditor && <button className="wv-button week-editor-trigger" type="button" onClick={() => setEditor({ base: data, ownerId, date: date < data.today ? data.today : date, requestedWeek })}><Icon name="calendar" size={17} />{current ? "Bu Haftayı Düzenle" : "Gelecek Haftayı Düzenle"}</button>}
    {nextWeekUrl && <Link className="wv-button wv-primary week-editor-trigger" to={nextWeekUrl}><span aria-hidden="true">+</span>Gelecek Haftayı Oluştur</Link>}
    {demo && current && date && <>
      <button className="wv-button" type="button" onClick={() => setDemoRequest({ kind: "edit", date })}>Planı düzenle</button>
      <button className="wv-button wv-primary" type="button" onClick={() => setDemoRequest({ kind: "add", date })}>Görev Ekle</button>
    </>}
  </div>;

  if (editorOpen && editor) return <section className="wv-page wv-v5 week-editor-page" data-reduced-motion={reduced}>
    <Suspense fallback={<p role="status">Haftalık plan editörü yükleniyor…</p>}>
      <WeeklyPlanEditor key={`${editor.ownerId}:${editor.base.profileId}:${editor.base.weekStart}`} base={editor.base} ownerId={editor.ownerId} initialDate={editor.date} liveView={data} creating={editor.creating}
        previousDraft={!editor.creating && sameDraft(editor.base, editor.ownerId) ? savedDraft?.studies : undefined} onClose={closeEditor}
        onCreated={() => {
          setCreatedWeek({ week: editor.base.weekStart, owner: editor.ownerId, profile: editor.base.profileId });
          closeEditor();
          window.dispatchEvent(new Event("kpss:execution-changed"));
        }}
        onPreviewSave={studies => {
          setSavedDraft({ profileId: editor.base.profileId, ownerId: editor.ownerId, weekStart: editor.base.weekStart, revision: editor.base.revision, studies });
          closeEditor();
        }} renderDaySelector={(days, selected, select) => <DaySelector days={days} today={editor.base.today} selected={selected} onSelect={select} editor />} />
    </Suspense>
  </section>;

  return <section ref={page} className="wv-page wv-v5" data-reduced-motion={reduced}>
    <header className="wv-header wv-desktop-header">
      <div className="wv-heading-line"><span className="wv-eyebrow">Haftam</span>{demo && <span className="wv-demo">DEMO</span>}</div>
      <h1 tabIndex={-1}>{data ? weekRangeLabel(data.weekStart, data.weekEnd) : "Haftam"}</h1>
      {data ? <WeekSummary data={data} actions={actions} controls={controls} /> : controls}
    </header>
    {data && <OriginalMobileHeader data={data} demo={demo} actions={actions} />}
    {data && createdWeek?.week === data.weekStart && createdWeek.owner === ownerId && createdWeek.profile === data.profileId && <p className="wv-notice" role="status">Gelecek haftanın planı kaydedildi.</p>}
    {createRequested && nextWeekSelected && Boolean(data?.plans.length) && <p className="wv-notice" role="status">Bu haftanın planı zaten kayıtlı.</p>}
    {data && sameDraft(data, ownerId) && <p className="wv-notice" role="status">Taslak önizlemesi hazır. Kayıtlı haftalık plan değişmedi.</p>}
    {loading && <p role="status">Haftanın kayıtlı görevleri ve çalışma süreleri yükleniyor…</p>}
    {error && <div className="wv-notice" role="alert"><h2>Haftalık veriler yüklenemedi</h2><p>{error === "UNAUTHORIZED" ? "Oturumun sona ermiş. Yeniden giriş yap." : error === "UNSUPPORTED_WEEK" || error === "INVALID_WEEK" ? "Bu hafta görüntülenemiyor. Bu haftaya dönerek tekrar dene." : "Kaydedilmiş çalışmaların korunuyor. Yenile veya mevcut çalışmalarını Bugün’den aç."}</p>{error === "UNAUTHORIZED" ? <Link to="/login">Giriş yap</Link> : <button type="button" onClick={() => updateWeek()}>Bu haftayı aç</button>}<Link to="/">Mevcut çalışmalarını aç</Link></div>}

    {data && <>
      {data.capacityStatus !== "SUPPORTED" && <div className="wv-notice" role="status"><p>{WEEK_STATUS[data.capacityStatus] ?? data.capacityStatus}</p><Link to="/onboarding?step=capacity">Zamanını gözden geçir</Link></div>}
      {!!data.dataWarnings.length && <p className="wv-notice" role="status">Bazı süreler ve ilerleme kayıtları doğrulanamadı. Verileri yenileyip mevcut çalışmanı Bugün’den kontrol edebilirsin.</p>}
      {data.initialPlanStartDate && data.initialPlanStartDate > data.today && <div className="wv-notice">
        <p>İlk planın {initialDateLabel(data.initialPlanStartDate)} başlıyor.</p>
      </div>}
      {!data.totals.taskCount && <div className="wv-notice">
        <h2>Bu haftada planlanmış çalışma yok</h2>
        {data.upcomingStartDate && <p>Kayıtlı çalışman {initialDateLabel(data.upcomingStartDate)} başlıyor. Tarihi gelince Bugün’de görünecek.</p>}
        {canOpenFirstPlan(data) ? <Link to="/first-plan">İlk planını incele</Link> : data.hasAnyPlan || data.hasProtectedWork ? <p>Mevcut plan ve korunan görevlerin saklanıyor.</p> : <p>İlk plan için hedef, çalışabileceğin zaman ve uygun kaynak gerekiyor.</p>}
        {data.totals.declaredMinutes === 0 && <p>Kaydedilmiş haftalık kapasiten 0 dk. Çalışabileceğin günlere süre ekle.</p>}
        {data.totals.effectiveMinutes === 0 && data.totals.declaredMinutes !== 0 && <p>Seçili haftada kullanılabilir zaman kalmadı. Gelecek haftayı veya zaman ayarlarını incele.</p>}
        {data.firstPlan.reasons.includes("MISSING_SUITABLE_RESOURCE") && <p>Plan için seçili bir derse uygun aktif kaynak ekle.</p>}
        <div className="wv-links"><Link to="/onboarding?step=capacity">Zamanını düzenle</Link><Link to="/onboarding?step=resources">Kaynaklarını aç</Link></div>
      </div>}
      {!!data.firstPlan.subjectsWithoutSources.length && <p className="wv-notice">Kaynağı olmayan dersler: {data.firstPlan.subjectsWithoutSources.map(subject => subject.name).join(", ")}. <Link to="/onboarding?step=resources">Kaynak ekle</Link></p>}
      {data.periods.filter(period => period.start_date <= data.weekEnd && period.end_date >= data.weekStart).map((period, index) => <p className="wv-notice" key={index}>Takvim dönemi: {period.name} · kapasite çarpanı {period.capacity_multiplier}</p>)}
      {day && <section className="wv-agenda">
        <DaySelector days={data.days} today={data.today} selected={day.date} onSelect={setSelectedDate} />
        <div className="wv-day-layout">
        <article id="wv-selected-day" role="tabpanel" aria-labelledby={`wv-tab-${day.date}`} className={`wv-day-panel ${reduced ? "" : "wv-day-panel--enter"}`} data-date={day.date} key={day.date} tabIndex={0}>
          <header><h2>{initialDateLabel(day.date)}</h2>
            <div className="wv-day-minutes"><b>{day.tasks.length} görev</b><span>{minutesLabel(day.plannedMinutes)} plan</span><span>{minutesLabel(day.actualMinutes)} çalışıldı</span></div>
          </header>
          <div className="wv-task-filter" role="group" aria-label="Görev görünümü">
            <button type="button" aria-pressed={!onlyRemaining} onClick={() => setOnlyRemaining(false)}>Tüm görevler <span>{day.tasks.length}</span></button>
            <button type="button" aria-pressed={onlyRemaining} onClick={() => setOnlyRemaining(true)}>Kalan görevler <span>{day.tasks.filter(isRemainingWeekTask).length}</span></button>
          </div>
          {demo && study.error && <p className="wv-notice" role="alert">{study.error}</p>}
          {day.status !== "SUPPORTED" && <p className="wv-day-note">{WEEK_STATUS[day.status] ?? day.status}</p>}
          {day.extraActualMinutes !== 0 && <p className="wv-day-note">Ek çalışma: {minutesLabel(day.extraActualMinutes)} · plan karşılığına eklenmez</p>}
          {day.exceptions.map((exception, index) => <p className="wv-day-note" key={index}>İstisna: {exception.exception_type === "unavailable" ? "Müsait değil" : "Özel düzenleme"}{exception.start_time && ` · ${exception.start_time.slice(0, 5)}–${exception.end_time?.slice(0, 5)}`}{exception.minutes_delta != null && ` · ${exception.minutes_delta} dk`}</p>)}
          {day.overrides.map((override, index) => <p className="wv-day-note" key={index}>Gün düzenlemesi: {override.capacity_minutes} dk kapasite · {override.reserve_minutes} dk rezerv</p>)}
          {!!day.warnings.length && <p className="wv-day-note">{day.warnings.includes("COMPLETED_WITH_PARTIAL_CREDIT") ? "Görev tamamlandı; kaydedilmiş kredi taahhütten az. Kalan yük 0, kredi değiştirilmedi." : "Muhasebe kaydı eksik veya tutarsız. Bilinmeyen süreler N/A."}</p>}
          {day.tasks.length ? <div className="wv-tasks">{day.tasks.map((task, index) => ({ task, index })).filter(({ task }) => !onlyRemaining || isRemainingWeekTask(task)).map(({ task, index }) => <Task key={task.id} task={task} index={index} materialUnavailable={data.materialDetailsUnavailable}
            moveDates={demo && current && task.eligibleToday && task.id !== study.session?.task_id ? data.days.filter(item => item.date > data.today).map(item => item.date) : []}
            onMove={(task, targetDate) => setDemoRequest({ kind: "move", task, targetDate, action: "DEFER" })}
            onQuickEdit={demo && current && study.ready && canQuickEditWeekTask(task, data.today, study.session?.task_id) ? () => setDemoRequest({ kind: "quick", task }) : undefined}
            study={demo ? study : undefined}
            openMaterial={demo ? openTaskMaterial : undefined} />)}</div>
            : <p className="wv-empty-day">Bu gün için planlanmış çalışma yok.</p>}
          {onlyRemaining && day.tasks.length > 0 && !day.tasks.some(isRemainingWeekTask) && <p className="wv-empty-day">Bu günde kalan görev yok.</p>}
          <details className="wv-definition"><summary>Günün süreleri ve kapasitesi</summary><WeeklyMetrics metrics={day} compact /></details>
        </article>
        <DayStudySummary day={day} today={data.today} study={study} demo={demo} />
        </div>
      </section>}
      <div className="wv-original-mobile wv-mobile-week-details"><WeekDetails data={data} controls={controls} /></div>
    </>}
    {WeekDemoPanels && demoRequest && (demo || (loading && !data)) && <Suspense fallback={<p role="status">Panel yükleniyor…</p>}>
      <WeekDemoPanels request={demoRequest} onClose={closePanel} />
    </Suspense>}
    {import.meta.env.DEV && materialDrawer}
  </section>;
}
