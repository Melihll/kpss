import { useEffect, useRef, useState, type DragEvent, type FormEvent, type ReactNode } from "react";
import { Trash } from "@phosphor-icons/react/Trash";
import { useAuth } from "../auth/AuthContext";
import { Icon } from "../components/Icon";
import { callAppApi } from "../lib/app-api";
import { initialDateLabel, type InitialReadiness } from "../lib/initial-manual-plan";
import { WEEK_PLAN_MESSAGES, type ManualWeekTopic } from "../lib/manual-week-plan";
import { WORK_MODE_LABELS } from "../lib/roadmap";
import type { WeekDay, WeeklyStudyView } from "../lib/weekly-study-view";
import { useNextWeekPlan } from "./useNextWeekPlan";
import { draftMinutes, makeWeekDraft, moveDraftStudy, planCatalog, removeDraftStudy, summarizeWeekDraft, totalPlanned, type DraftStudy, type PlanCatalog } from "./weekly-plan-draft";
import "./weekly-plan-editor.css";

const presets = [30, 45, 60, 90];
const dayName = new Intl.DateTimeFormat("tr-TR", { weekday: "long", timeZone: "UTC" });
const shortDay = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short", timeZone: "UTC" });
const asDate = (date: string) => new Date(`${date}T12:00:00Z`);
const duration = (minutes: number) => {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return hours ? `${hours} sa${rest ? ` ${rest} dk` : ""}` : `${minutes} dk`;
};

type Editing = { date: string; study?: DraftStudy };
type StudyValues = Pick<DraftStudy, "date" | "subjectId" | "topicId" | "subjectName" | "topicName" | "minutes" | "resourceId" | "workMode">;

function StudyForm({ editing, catalog, dates, creating, onCancel, onApply, onRemove }: {
  editing: Editing; catalog: PlanCatalog; dates: string[]; creating: boolean;
  onCancel: () => void; onApply: (values: StudyValues, copy: boolean) => void; onRemove: () => void;
}) {
  const original = editing.study;
  const subjects = creating ? catalog.subjects.filter(item => catalog.resources.some(resource => resource.subjectId === item.id)) : catalog.subjects;
  const [subjectId, setSubjectId] = useState(original?.subjectId ?? (subjects.length === 1 ? subjects[0]!.id : ""));
  const [topicId, setTopicId] = useState(original?.topicId ?? "");
  const [resourceId, setResourceId] = useState(original?.resourceId ?? "");
  const [workMode, setWorkMode] = useState(original?.workMode ?? "");
  const [minutes, setMinutes] = useState(String(original?.minutes ?? 30));
  const [date, setDate] = useState(editing.date);
  const firstField = useRef<HTMLSelectElement>(null);
  const subject = subjects.find(item => item.id === subjectId);
  const resources = catalog.resources.filter(item => item.subjectId === subjectId);
  const resource = resources.find(item => item.id === resourceId) ?? (resources.length === 1 ? resources[0] : undefined);
  const modes = resource?.workModes ?? [];
  const mode = modes.includes(workMode) ? workMode : modes[0];
  const topics = catalog.topics.filter(item => item.subjectId === subjectId);
  const topic = topics.find(item => item.id === topicId);
  const selectedMinutes = draftMinutes(minutes);
  const values = subject && selectedMinutes && dates.includes(date) && (creating ? resource && mode && (!topicId || topic) : topic)
    ? { date, subjectId, topicId, minutes: selectedMinutes, subjectName: subject.name, topicName: topic?.name ?? resource?.name ?? "",
      ...(creating ? { resourceId: resource?.id, workMode: mode } : {}) } : null;
  useEffect(() => { firstField.current?.focus(); }, []);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (values) onApply(values, false);
  }

  return <form className="week-editor-form" aria-labelledby="week-editor-form-title" onSubmit={submit}>
    <header><h3 id="week-editor-form-title">{original ? "Çalışmayı düzenle" : "Ders ekle"} <small>{initialDateLabel(editing.date)}</small></h3>
      <button type="button" className="wv-button wv-icon-button" aria-label="Çalışma formunu kapat" onClick={onCancel}><Icon name="close" size={16} /></button>
    </header>
    <div className="week-editor-fields">
      <label>Ders<select ref={firstField} value={subjectId} required onChange={event => { setSubjectId(event.target.value); setTopicId(""); setResourceId(""); setWorkMode(""); }}>
        <option value="">Ders seç</option>{subjects.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select></label>
      {creating && <label>Kaynak<select required value={resource?.id ?? ""} disabled={!subjectId}
        onChange={event => { setResourceId(event.target.value); setWorkMode(""); }}>
        <option value="">Kaynak seç</option>{resources.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select></label>}
      {creating && modes.length > 1 && <label>Çalışma türü<select value={mode} onChange={event => setWorkMode(event.target.value)}>
        {modes.map(item => <option key={item} value={item}>{WORK_MODE_LABELS[item] ?? item}</option>)}
      </select></label>}
      {(!creating || topics.length > 0) && <label>{creating ? "Konu (isteğe bağlı)" : "Konu"}<select value={topicId} required={!creating} disabled={!subjectId || !topics.length} onChange={event => setTopicId(event.target.value)}>
        <option value="">{creating ? "Konu seçilmedi" : subjectId && !topics.length ? "Kayıtlı konu yok" : "Konu seç"}</option>{topics.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select></label>}
      <fieldset><legend>Süre</legend><div className="week-editor-minutes">
        {presets.map(preset => <button className="wv-button" key={preset} aria-pressed={selectedMinutes === preset} type="button" onClick={() => setMinutes(String(preset))}>{preset} dk</button>)}
        <input aria-label="Özel süre (dakika)" type="number" inputMode="numeric" min={1} max={480} required value={minutes} onChange={event => setMinutes(event.target.value)} />
      </div></fieldset>
      {original && <label>Günü değiştir<select value={date} onChange={event => setDate(event.target.value)}>
        {dates.map(day => <option key={day} value={day}>{initialDateLabel(day)}</option>)}
      </select></label>}
    </div>
    <footer>{original && <>
      <button type="button" className="wv-button week-editor-remove" onClick={onRemove}>Kartı kaldır</button>
      <button type="button" className="wv-button" disabled={!values || date === original.date} onClick={() => values && onApply(values, true)}>Seçili güne kopyala</button>
    </>}
      <button className="wv-button wv-primary" type="submit" disabled={!values}>{original ? "Değişiklikleri uygula" : "Dersi Ekle"}</button>
    </footer>
  </form>;
}

export function WeeklyPlanEditor({ base, ownerId, initialDate, previousDraft, liveView, onClose, onPreviewSave, renderDaySelector, creating = false, onCreated }: {
  base: WeeklyStudyView; ownerId: string; initialDate: string; previousDraft?: DraftStudy[];
  liveView: WeeklyStudyView | null; onClose: () => void; onPreviewSave: (draft: DraftStudy[]) => void;
  creating?: boolean; onCreated?: () => void;
  renderDaySelector: (days: WeekDay[], selected: string, select: (date: string) => void) => ReactNode;
}) {
  const { user } = useAuth();
  const heading = useRef<HTMLHeadingElement>(null);
  const continueButton = useRef<HTMLButtonElement>(null);
  const formTrigger = useRef<HTMLButtonElement>(null);
  const needsFocus = useRef(false);
  const [studies, setStudies] = useState(() => previousDraft ?? makeWeekDraft(base));
  const baseline = useRef(studies);
  const [selected, setSelected] = useState(initialDate);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [discard, setDiscard] = useState(false);
  const [dragging, setDragging] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const [catalog, setCatalog] = useState<PlanCatalog | null>(null);
  const [readiness, setReadiness] = useState<InitialReadiness | null>(null);
  const [catalogError, setCatalogError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [announcement, setAnnouncement] = useState("");
  const [saveError, setSaveError] = useState(false);
  const reviewHeading = useRef<HTMLHeadingElement>(null);
  const nextPlan = useNextWeekPlan(ownerId, base.profileId, base.weekStart, reloadCatalog, onCreated);
  const authorized = user?.id === ownerId;
  const changed = studies !== baseline.current;
  const summary = summarizeWeekDraft(studies);
  const allowedDates = base.days.filter(day => creating ? (readiness?.days[day.date] ?? 0) > 0 : day.date >= base.today).map(day => day.date);
  const available = creating ? Boolean(readiness?.ready && catalog?.resources.length) : Boolean(catalog?.topics.length);
  const locked = Boolean(editing || discard || nextPlan.busy || nextPlan.review || nextPlan.checking);
  const totals = base.days.map(day => {
    const items = studies.filter(study => study.date === day.date);
    return { day, items, minutes: totalPlanned(items), capacity: creating ? readiness?.days[day.date] : day.effectiveMinutes };
  });

  function reloadCatalog() {
    setCatalogError(false);
    if (creating) setReadiness(null);
    setAttempt(count => count + 1);
  }

  useEffect(() => { heading.current?.focus(); }, []);
  useEffect(() => { if (discard) continueButton.current?.focus(); }, [discard]);
  useEffect(() => { if (nextPlan.review) reviewHeading.current?.focus(); }, [nextPlan.review]);
  useEffect(() => {
    if (!authorized) return;
    let ignore = false;
    const query = new URLSearchParams({ profileId: base.profileId, weekStartDate: base.weekStart });
    void callAppApi<InitialReadiness & { topics?: ManualWeekTopic[] }>(`/week-plan/readiness?${query}`, { method: "GET", expectedUserId: ownerId })
      .then(result => {
        const verified = planCatalog(result, base.profileId, base.weekStart);
        if (creating && result.nextWeek !== base.weekStart) throw new Error("WRONG_WEEK");
        if (!ignore) {
          setCatalog(verified);
          setReadiness(result);
        }
      })
      .catch(() => { if (!ignore) setCatalogError(true); });
    return () => { ignore = true; };
  }, [attempt, authorized, base.profileId, base.weekStart, ownerId, creating]);
  useEffect(() => {
    if (!editing && needsFocus.current) {
      needsFocus.current = false;
      const trigger = formTrigger.current;
      if (trigger?.isConnected && trigger.offsetParent !== null) trigger.focus();
      else heading.current?.focus();
    }
  }, [editing]);

  function cancelForm() {
    needsFocus.current = true;
    setEditing(null);
  }

  function removeStudy(study: DraftStudy) {
    if (study.locked) return;
    setStudies(current => removeDraftStudy(current, study.id));
    setAnnouncement(`${study.topicName} taslaktan kaldırıldı.`);
  }

  function apply(values: StudyValues, copy: boolean) {
    const original = editing?.study;
    const study = { ...values, id: original && !copy ? original.id : crypto.randomUUID(), locked: false, counts: true };
    setStudies(current => original && !copy
      ? original.date === study.date ? current.map(item => item.id === original.id ? study : item) : [...current.filter(item => item.id !== original.id), study]
      : [...current, study]);
    setSelected(values.date);
    setAnnouncement(`${values.topicName} · ${initialDateLabel(values.date)}`);
    cancelForm();
  }

  function drop(event: DragEvent<HTMLElement>, date: string) {
    if (!dragging || locked || !allowedDates.includes(date)) return;
    event.preventDefault();
    setStudies(current => moveDraftStudy(current, dragging, date, allowedDates));
    setAnnouncement(`Çalışma ${initialDateLabel(date)} gününe taşındı.`);
    setDragging(null);
    setDropTarget(null);
  }

  function save() {
    if (!liveView || liveView.profileId !== base.profileId || liveView.weekStart !== base.weekStart || liveView.revision !== base.revision || liveView.today !== base.today) {
      setSaveError(true);
      return;
    }
    onPreviewSave(studies);
  }

  if (!authorized) return <div role="status"><p>Bu taslak farklı bir oturuma ait.</p><button type="button" className="wv-button" onClick={onClose}>Haftam’a dön</button></div>;

  return <section className="week-editor" aria-labelledby="week-editor-title">
    <header className="week-editor-heading">
      <div><span className="wv-eyebrow">Haftam</span><h1 ref={heading} id="week-editor-title" tabIndex={-1}>{creating ? "Gelecek Haftayı Oluştur" : "Haftayı Düzenle"}</h1><p>{shortDay.format(asDate(base.weekStart))} – {shortDay.format(asDate(base.weekEnd))}</p></div>
      <section className="week-editor-overview" aria-labelledby="week-editor-overview-title">
        <header><h2 id="week-editor-overview-title">Haftalık plan özeti</h2><span className="week-editor-preview">Taslak</span></header>
        <div className="week-editor-overview-total"><strong>{duration(summary.minutes)}</strong><span>{summary.count} çalışma planlandı</span></div>
        {creating && readiness && <p className="week-editor-no-allocation">Haftalık çalışma süresi: {duration(readiness.weeklyBudgetMinutes)}</p>}
        {summary.bySubject.length > 0 ? <dl aria-label="Derslere ayrılan süreler" className="week-editor-breakdown">
          {summary.bySubject.map(subject => <div key={subject.id}>
            <dt>{subject.name}</dt><dd>{duration(subject.minutes)}
              <span aria-hidden="true" className="week-editor-share"><span style={{ width: `${summary.minutes > 0 ? subject.minutes / summary.minutes * 100 : 0}%` }} /></span>
            </dd>
          </div>)}
        </dl> : <p className="week-editor-no-allocation">Ders ekledikçe süreler burada görünür.</p>}
      </section>
    </header>
    <p className="week-editor-note">{creating ? "Günlere ders ekle, sürelerini belirle ve planını kaydetmeden önce incele." : "Geçmiş günler ve çalışma kaydı olan kartlar korunur. Bu önizleme kayıtlı planı değiştirmez."}</p>
    <div className="sr-only" role="status">{announcement}</div>
    {(!catalog || (creating && !readiness)) && <div className="week-editor-note" role="status">{catalogError ? <>Ders ve kaynak listesi alınamadı. <button type="button" className="wv-button" onClick={reloadCatalog}>Tekrar dene</button></> : "Ders ve kaynaklar yükleniyor…"}</div>}
    {!creating && catalog && !catalog.topics.length && <p className="week-editor-note">Bu profil için seçilebilir konu bulunmuyor.</p>}
    {creating && readiness && !readiness.ready && <div className="week-editor-note" role="status">
      <p>{WEEK_PLAN_MESSAGES[readiness.reasons[0] ?? ""] ?? WEEK_PLAN_MESSAGES.WEEK_PLAN_NOT_READY}</p>
      {readiness.existingPlan && <button type="button" className="wv-button" onClick={onClose}>Kayıtlı haftayı aç</button>}
      {readiness.reasons.some(code => code === "MISSING_CAPACITY" || code === "NO_REMAINING_CAPACITY") && <a href="/onboarding?step=capacity">Çalışma zamanını düzenle</a>}
      {readiness.reasons.includes("MISSING_SUITABLE_RESOURCE") && <a href="/resources">Kaynaklar’a git</a>}
    </div>}
    <div className="week-editor-mobile-days">{renderDaySelector(totals.map(({ day, minutes }) => ({ ...day, plannedMinutes: minutes })), selected, setSelected)}</div>
    {editing && catalog && <StudyForm key={editing.study?.id ?? editing.date} editing={editing} catalog={catalog} dates={allowedDates} creating={creating} onCancel={cancelForm} onApply={apply} onRemove={() => {
      if (editing.study) removeStudy(editing.study);
      cancelForm();
    }} />}
    <div className="week-editor-board" aria-label="Yedi günlük çalışma planı">
      {totals.map(({ day, items, minutes, capacity }) => {
        const editableDay = allowedDates.includes(day.date);
        const over = capacity != null && minutes > capacity && (creating || editableDay);
        const name = dayName.format(asDate(day.date));
        return <section key={day.date} id={`week-editor-day-${day.date}`} aria-labelledby={`week-editor-heading-${day.date}`}
          className="week-editor-day" data-selected={selected === day.date} data-drop={dropTarget === day.date} data-past={!editableDay}
          onDragOver={event => { if (dragging && !locked && editableDay) { event.preventDefault(); event.dataTransfer.dropEffect = "move"; setDropTarget(day.date); } }}
          onDragLeave={event => { if (!(event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget))) setDropTarget(value => value === day.date ? null : value); }}
          onDrop={event => drop(event, day.date)}>
          <header><h3 id={`week-editor-heading-${day.date}`}>{name}</h3><time dateTime={day.date}>{shortDay.format(asDate(day.date))}</time><strong>{duration(minutes)}</strong></header>
          {over && <p className="week-editor-warning"><Icon name="warning" size={14} />Kapasite {duration(minutes - capacity)} aşıldı</p>}
          <div className="week-editor-list">
            {items.length ? items.map(study => {
              const topicName = catalog?.topics.find(topic => topic.id === study.topicId && topic.subjectId === study.subjectId)?.name ?? study.topicName;
              const contents = <><strong>{study.subjectName}</strong><span>{topicName}</span><small>{study.minutes} dk</small></>;
              return study.locked ? <div key={study.id} className="week-editor-card" data-locked><span className="week-editor-lock">Korunuyor</span>{contents}</div>
                : <div key={study.id} className="week-editor-card week-editor-card-editable">
                  <button type="button" className="week-editor-card-body" disabled={!available || locked} draggable={!locked}
                    onDragStart={event => { event.dataTransfer.setData("text/plain", study.id); event.dataTransfer.effectAllowed = "move"; setDragging(study.id); }}
                    onDragEnd={() => { setDragging(null); setDropTarget(null); }}
                    onClick={event => { formTrigger.current = event.currentTarget; setEditing({ date: day.date, study }); }}>{contents}</button>
                  <button type="button" className="week-editor-delete" disabled={locked} aria-label={`${study.subjectName} · ${topicName} · ${study.minutes} dk kartını taslaktan sil`}
                    onClick={event => {
                      const add = event.currentTarget.closest(".week-editor-day")?.querySelector<HTMLButtonElement>(".week-editor-add:enabled");
                      (add ?? heading.current)?.focus({ preventScroll: true });
                      removeStudy(study);
                    }}><Trash size={19} aria-hidden="true" /></button>
                </div>;
            }) : <p>Henüz çalışma yok</p>}
          </div>
          <button className="wv-button week-editor-add" type="button" disabled={!editableDay || !available || locked || (creating && studies.length >= 100)} aria-label={`${name} için ders ekle`} onClick={event => { formTrigger.current = event.currentTarget; setEditing({ date: day.date }); }}><span aria-hidden="true">+</span> Ders ekle</button>
          {!editableDay && (!creating || readiness) && <small className="week-editor-past">{creating ? "Çalışma süresi ayrılmamış" : "Geçmiş gün"}</small>}
        </section>;
      })}
    </div>
    {saveError && <p className="week-editor-warning" role="alert">Kayıtlı hafta yenilendi veya doğrulanamadı. Taslağın açık. Kayıtlı haftayı yeniden açarak güncel verilerle başlayabilirsin.</p>}
    {nextPlan.message && <p className="week-editor-warning" role="alert">{nextPlan.message}</p>}
    {nextPlan.review && <section className="week-editor-form" aria-labelledby="week-editor-review-title">
      <h2 id="week-editor-review-title" ref={reviewHeading} tabIndex={-1}>Planı onayla</h2>
      <p>{nextPlan.review.blocks.length} çalışma · {duration(nextPlan.review.totalMinutes)}. Kaydettiğinde dersler gelecek haftana eklenir.</p>
    </section>}
    {discard && <div className="week-editor-discard" role="alert"><p>Bu düzenlemedeki değişiklikler silinsin mi?</p><button ref={continueButton} type="button" className="wv-button" onClick={() => setDiscard(false)}>Düzenlemeye dön</button><button type="button" className="wv-button" onClick={onClose}>Değişiklikleri bırak</button></div>}
    <footer className="week-editor-footer">
      <button type="button" className="wv-button" disabled={nextPlan.busy || nextPlan.checking}
        onClick={() => nextPlan.review ? nextPlan.resetReview() : changed || editing ? setDiscard(true) : onClose()}>{nextPlan.review ? "Düzenlemeye dön" : "Vazgeç"}</button>
      {creating ? <button type="button" className="wv-button wv-primary" disabled={nextPlan.busy || (!nextPlan.review && !nextPlan.checking && (!available || !changed || !studies.length || locked))}
        onClick={() => void (nextPlan.review || nextPlan.checking ? nextPlan.save() : nextPlan.inspect(studies))}>
        {nextPlan.busy ? (nextPlan.checking ? "Kayıt doğrulanıyor…" : "Plan inceleniyor…") : nextPlan.checking ? "Sonucu kontrol et" : nextPlan.review ? "Haftayı Kaydet" : "Planı İncele"}
      </button> : <button type="button" className="wv-button wv-primary" disabled={!changed || Boolean(editing) || discard} onClick={save}>Taslağı Sakla</button>}
    </footer>
  </section>;
}
