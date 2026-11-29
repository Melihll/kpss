import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { Link } from "react-router-dom";
import { Icon } from "../components/Icon";
import { ResourceInspectionDrawer } from "../components/ResourceInspectionDrawer";
import { ResourceIdentityForm } from "../components/ResourceManagement";
import { callAppApi } from "../lib/app-api";
import { resourceProgressPercent, type ResourcePageProgress, type ResourceProgressResponse } from "../lib/resource-progress-ui";
import { useRoadmap } from "../hooks/useRoadmap";
import { useResourceDiscovery } from "../hooks/useResourceDiscovery";
import { dateLabel, isoToday, RESOURCE_TYPE_LABELS, type ResourceForecast } from "../lib/roadmap";
import { taskMaterialResourceId } from "../lib/today-material-actions";
import { mergeDiscoveredResources } from "../lib/resource-discovery";
import { inspectPageResponse } from "../lib/resource-inspection";
import "./resources-v5.css";

type ResourceState = "active" | "priority" | "queued" | "completed" | "waiting";

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const STATE_LABELS: Record<ResourceState, string> = { active: "Aktif", priority: "Öncelikli", queued: "Sırada", completed: "Tamamlandı", waiting: "Beklemede" };

function finishDateLabel(value: string) {
  const year = Number(value.slice(0, 4));
  return dateLabel(value, year === new Date().getFullYear() ? {} : { year: "numeric" });
}

function resourceState(resource: ResourceForecast, index: number, currentIndex: number, pageProgress: ResourcePageProgress | null): ResourceState {
  if (pageProgress?.completed) return "completed";
  if ((pageProgress?.currentPage ?? 0) > 0 || resource.actualMinutes > 0) return "active";
  if (index === currentIndex) return "priority";
  if (currentIndex >= 0 && index === currentIndex + 1) return "queued";
  return "waiting";
}

export function ResourcesPage() {
  const { data, loading: roadmapLoading, error: roadmapError, retry: retryRoadmap } = useRoadmap();
  const { resources: discoveredResources, scope: managementScope, loading: discoveryLoading, error: discoveryError, retry: retryDiscovery } = useResourceDiscovery();
  const subjects = useMemo(
    () => mergeDiscoveredResources(data?.subjectForecasts ?? [], discoveredResources),
    [data, discoveredResources],
  );
  const loading = roadmapLoading || discoveryLoading;
  const error = roadmapError || discoveryError;
  const resourceCount = subjects.reduce((count, subject) => count + subject.resources.length, 0);
  const [subjectId, setSubjectId] = useState("");
  const [displayedSubjectId, setDisplayedSubjectId] = useState("");
  const [direction, setDirection] = useState<"forward" | "backward">("forward");
  const [changingSubject, setChangingSubject] = useState(false);
  const [indicator, setIndicator] = useState({ left: 0, width: 0 });
  const [pageProgressByResource, setPageProgressByResource] = useState<Record<string, ResourcePageProgress>>({});
  const [materialRevision, setMaterialRevision] = useState(0);
  const [detailResource, setDetailResource] = useState<ResourceForecast | null>(null);
  const [detailTab, setDetailTab] = useState<"page" | "video" | "progress">("page");
  const [createFor, setCreateFor] = useState("");
  const [manageNotice, setManageNotice] = useState("");
  const managementKey = managementScope ? `${managementScope.userId}/${managementScope.profileId}` : "";
  const transitionTimer = useRef<number | null>(null);
  const selectorRef = useRef<HTMLDivElement>(null);
  const subjectButtons = useRef<Array<HTMLButtonElement | null>>([]);
  const createButton = useRef<HTMLButtonElement>(null);
  function closeCreate() {
    setCreateFor("");
    requestAnimationFrame(() => createButton.current?.focus());
  }
  useEffect(() => {
    const refresh = () => setMaterialRevision(value => value + 1);
    window.addEventListener('kpss:material-changed', refresh);
    return () => window.removeEventListener('kpss:material-changed', refresh);
  }, []);

  useEffect(() => {
    if (!subjects.length) return;
    if (subjectId && subjects.some((subject) => subject.subjectId === subjectId)) return;
    const initialId = subjects[0]!.subjectId;
    if (transitionTimer.current) window.clearTimeout(transitionTimer.current);
    setSubjectId(initialId);
    setDisplayedSubjectId(initialId);
    setChangingSubject(false);
  }, [subjects, subjectId]);

  useEffect(() => () => {
    if (transitionTimer.current) window.clearTimeout(transitionTimer.current);
  }, []);

  const selectedIndex = Math.max(0, subjects.findIndex((item) => item.subjectId === subjectId));
  useLayoutEffect(() => {
    const button = subjectButtons.current[selectedIndex];
    if (!button) return;
    const measure = () => setIndicator({ left: button.offsetLeft, width: button.offsetWidth });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(button);
    if (selectorRef.current) observer.observe(selectorRef.current);
    return () => observer.disconnect();
  }, [selectedIndex, subjects]);

  useEffect(() => {
    subjectButtons.current[selectedIndex]?.scrollIntoView({
      behavior: reducedMotion() ? "auto" : "smooth",
      block: "nearest",
      inline: "center",
    });
  }, [selectedIndex]);

  const subject = subjects.find((item) => item.subjectId === displayedSubjectId) ?? subjects[0];
  const detailSubject = subjects.find(item => item.resources.some(resource => resource.resourceId === detailResource?.resourceId));
  const liveDetailResource = detailSubject?.resources.find(resource => resource.resourceId === detailResource?.resourceId);
  const currentIndex = subject?.resources.findIndex((resource) => !pageProgressByResource[resource.resourceId]?.completed) ?? -1;

  useEffect(() => {
    const resources = subject?.resources ?? [];
    if (!resources.length) return;

    let cancelled = false;
    void Promise.all(resources.map(async (resource) => {
      try {
        const payload = await callAppApi<ResourceProgressResponse>(`/resources/${resource.resourceId}/progress`);
        return inspectPageResponse(payload, resource.resourceId);
      } catch {
        return null;
      }
    })).then((results) => {
      if (cancelled) return;
      const next: Record<string, ResourcePageProgress> = {};
      for (const progress of results) {
        if (progress) next[progress.resourceId] = progress;
      }
      if (Object.keys(next).length) {
        setPageProgressByResource((current) => ({ ...current, ...next }));
      }
    });

    return () => {
      cancelled = true;
    };
  }, [displayedSubjectId, subjects, materialRevision]);

  function selectSubject(nextId: string) {
    if (nextId === subjectId) return;
    if (transitionTimer.current) window.clearTimeout(transitionTimer.current);
    const nextIndex = subjects.findIndex((item) => item.subjectId === nextId);
    setDirection(nextIndex > selectedIndex ? "forward" : "backward");
    setSubjectId(nextId);
    if (reducedMotion()) {
      setDisplayedSubjectId(nextId);
      setChangingSubject(false);
      return;
    }
    setChangingSubject(true);
    transitionTimer.current = window.setTimeout(() => {
      setDisplayedSubjectId(nextId);
      setChangingSubject(false);
    }, 120);
  }

  function handleSubjectKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const moves: Record<string, number> = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 };
    let nextIndex = index;
    if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = subjects.length - 1;
    else if (event.key in moves) nextIndex = Math.max(0, Math.min(subjects.length - 1, index + moves[event.key]!));
    else return;
    event.preventDefault();
    selectSubject(subjects[nextIndex]!.subjectId);
    requestAnimationFrame(() => subjectButtons.current[nextIndex]?.focus());
  }

  return <section className="resources-page page-frame">
    <header className="page-header compact-header resources-header"><div><span className="page-eyebrow">Kaynaklar</span><h1>Kaynaklarım</h1><p>KPSS P48 çalışma havuzu</p></div><div className="resource-management-header"><div className="resource-total"><strong>{loading ? "—" : resourceCount}</strong><span>kaynak</span></div>{managementScope && <button ref={createButton} className="rdi-button" type="button" aria-expanded={createFor === managementKey} onClick={() => { setManageNotice(""); setCreateFor(createFor === managementKey ? "" : managementKey); }}>Kaynak ekle</button>}</div></header>
    {managementScope && createFor === managementKey && <ResourceIdentityForm key={managementKey} scope={managementScope} initialSubjectId={subjectId} onCancel={closeCreate} onCreated={nextSubject => {
      closeCreate(); setManageNotice("Kaynak eklendi.");
      void retryDiscovery().then(() => { setSubjectId(nextSubject); setDisplayedSubjectId(nextSubject); });
    }} />}
    {manageNotice && <p className="resource-management-notice" role="status">{manageNotice}</p>}
    {error && <div className="inline-state error" role="alert"><span>Kaynaklar yüklenemedi.</span><button type="button" onClick={() => void Promise.all([retryRoadmap(), retryDiscovery()])}>Tekrar Dene</button></div>}
    {loading ? <div className="resource-page-skeleton page-skeleton"><span /><div /><div /></div> : subjects.length ? <>
      <div className="subject-selector" ref={selectorRef} role="tablist" aria-label="Dersler">
        <span className="subject-selection-indicator" style={{ width: indicator.width, transform: `translateX(${indicator.left}px)` }} aria-hidden="true" />
        {subjects.map((item, index) => {
          const active = item.subjectId === subjectId;
          return <button
            type="button"
            role="tab"
            id={`resource-subject-${item.subjectId}`}
            aria-controls="subject-resource-library"
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            className={active ? "active" : ""}
            onClick={() => selectSubject(item.subjectId)}
            onKeyDown={(event) => handleSubjectKeyDown(event, index)}
            ref={(node) => { subjectButtons.current[index] = node; }}
            key={item.subjectId}
          >{item.subjectName}<span>{item.resources.length}</span></button>;
        })}
      </div>

      <section className={`resource-library-content ${changingSubject ? "is-leaving" : "is-entering"} ${direction}`} id="subject-resource-library" role="tabpanel" aria-labelledby={`resource-subject-${displayedSubjectId}`} key={subject?.subjectId}>
        {subject?.newSourceDate && <aside className="new-resource-callout"><span className="resource-callout-icon"><Icon name="spark" /></span><div><span>Yeni kaynak zamanı</span><strong>{subject.subjectName}</strong><p>Mevcut kaynak havuzu tahmini <b>{finishDateLabel(subject.newSourceDate)}</b> tarihinde tamamlanıyor.</p></div></aside>}

        {subject?.resources.length ? <div className="resource-pipeline">{subject.resources.map((resource, index) => {
          const pageProgress = pageProgressByResource[resource.resourceId] ?? null;
          const state = resourceState(resource, index, currentIndex, pageProgress);
          const progress = resourceProgressPercent(resource.progressPercent,resource.completed,pageProgress);
          const resumeTask = data?.currentWeek?.tasks.find((task) => task.planned_date === isoToday() && ["planned", "ready", "in_progress", "partially_completed", "rescheduled"].includes(task.status) && taskMaterialResourceId(task) === resource.resourceId);
          const planUrl = managementScope ? `/first-plan?mode=weekly&profileId=${managementScope.profileId}&resource=${resource.resourceId}` : "/week";
          return <article className={`library-resource-row is-${state}`} style={{ "--resource-row-delay": `${index * 32}ms` } as CSSProperties} key={resource.resourceId}>
            <span className="resource-sequence" aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
            <div className="resource-primary"><div className="resource-kicker"><span>{state === "completed" && pageProgress ? "Son sayfada" : STATE_LABELS[state]}</span><i aria-hidden="true">·</i><small>{RESOURCE_TYPE_LABELS[resource.resourceType ?? ""] ?? "Kaynak"}</small></div><strong>{resource.resourceName}</strong><small>{resource.publisher || "Yayıncı bilgisi yok"}</small></div>
            <div className={`library-progress ${(progress ?? 0) > 0 ? "has-progress" : "zero-progress"}`} aria-label={pageProgress ? `Son kaydedilen konum: ${pageProgress.currentPage} / ${pageProgress.totalPages} sayfa` : "Materyal ilerlemesi bilinmiyor"}>
              {progress === null ? <span>{resource.resourceType === "video_course" ? "Video ilerlemesi için kaynağı aç" : "Materyal ilerlemesi için kaynağı aç"}</span> : <><span>Son kaydedilen konum</span><strong>{pageProgress!.currentPage}. sayfa</strong><div aria-hidden="true"><i style={{ width: `${progress}%` }} /></div></>}
              {pageProgress && <small>{pageProgress.currentPage} / {pageProgress.totalPages} sayfa</small>}
            </div>
            <div className="library-finish">
              <span>Tahmini çalışma bitişi</span>
              <strong>{resource.forecastFinishDate ? finishDateLabel(resource.forecastFinishDate) : "Henüz hesaplanamıyor"}</strong>
            </div>
              <div className="resource-material-actions">
                <Link className="resource-continue-link" to={resumeTask ? `/?task=${resumeTask.id}` : planUrl}>{resumeTask ? "Çalışmaya dön →" : "Görev planla →"}</Link>
                <button
                  className="resource-page-progress-button"
                  type="button"
                  onClick={() => { setDetailTab("page"); setDetailResource(resource); }}
                >
                  Kaynağı düzenle
                </button>
                <button
                  className="resource-video-button"
                  type="button"
                  onClick={() => { setDetailTab("video"); setDetailResource(resource); }}
                >
                  Playlistler
                </button>
                <button className="resource-page-progress-button" type="button"
                  onClick={() => { setDetailTab("progress"); setDetailResource(resource); }}>Kaldığım yer</button>
              </div>
          </article>;
        })}</div> : <div className="plain-empty">Bu ders için henüz kaynak eklenmedi.</div>}
      </section>
    </> : <div className="plain-empty">Henüz kaynak eklenmedi.</div>}
    <ResourceInspectionDrawer
      resource={liveDetailResource ?? detailResource}
      subjectName={detailSubject?.subjectName}
      subjectWeeklyMinutes={detailSubject?.weeklyMinutes}
      initialTab={detailTab}
      onClose={() => setDetailResource(null)}
      managementScope={managementScope ?? undefined}
      onMaterialChanged={() => {
        window.dispatchEvent(new Event("kpss:material-changed"));
        void retryRoadmap();
      }}
      onResourceCopied={(nextSubject) => {
        setDetailResource(null);
        setManageNotice("Kaynak seçtiğin derse eklendi.");
        void retryDiscovery().then(() => { setSubjectId(nextSubject); setDisplayedSubjectId(nextSubject); });
      }}
      onResourceEdited={(id, identity) => {
        setDetailResource(current => current?.resourceId === id ? { ...current, resourceName: identity.name, publisher: identity.publisher } : current);
        void retryDiscovery();
      }}
    />
  </section>;
}
