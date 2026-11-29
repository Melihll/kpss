import { useEffect, useRef, useState } from "react";
import { Icon } from "../components/Icon";
import { PlanningPanel } from "../components/PlanningPanel";
import { QuickAddTaskDrawer } from "../components/QuickAddTaskDrawer";
import { TaskActionPreviewDrawer } from "../components/TaskActionPreviewDrawer";
import { useDialogAccessibility } from "../hooks/useDialogAccessibility";
import type { WeekTask } from "../lib/weekly-study-view";

export type WeekDemoRequest = { kind: "edit"; date: string }
  | { kind: "add"; date: string }
  | { kind: "quick"; task: WeekTask }
  | { kind: "move"; task: WeekTask; targetDate: string; action: "DEFER" };

function WeekEditor({ date, initialTaskId, onClose }: { date: string; initialTaskId?: string; onClose: () => void }) {
  const [dirty, setDirty] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [detailed, setDetailed] = useState(false);
  const [working, setWorking] = useState(false);
  const keepEditing = useRef<HTMLButtonElement>(null);
  const quick = Boolean(initialTaskId && !detailed);
  const requestClose = () => { if (!working) dirty ? setDiscardOpen(true) : onClose(); };
  const dialog = useDialogAccessibility<HTMLElement>(true, requestClose);
  useEffect(() => { if (discardOpen) keepEditing.current?.focus(); }, [discardOpen]);
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const measure = () => {
      dialog.current?.style.setProperty("--week-editor-height", viewport.height + "px");
      dialog.current?.style.setProperty("--week-editor-top", viewport.offsetTop + "px");
    };
    measure();
    viewport.addEventListener("resize", measure);
    viewport.addEventListener("scroll", measure);
    return () => {
      viewport.removeEventListener("resize", measure);
      viewport.removeEventListener("scroll", measure);
    };
  }, [dialog]);
  return <>
    <button type="button" className="wv-editor-backdrop" aria-label="Plan düzenlemeyi kapat" onClick={requestClose} />
    <section className={`wv-editor ${quick ? "wv-editor--quick" : ""}`} ref={dialog} role="dialog" aria-modal="true" aria-labelledby="wv-editor-title" tabIndex={-1}>
      <header>
        <div><span className="wv-demo">DEMO</span><h2 id="wv-editor-title">{quick ? "Hızlı düzenle" : "Planı düzenle"}</h2><p>{quick ? "Süreyi veya günü değiştir, kayıttan önce incele." : "Bir gün seç, haftanın tamamını kayıttan önce incele."}</p></div>
        <button className="wv-button wv-icon-button" type="button" aria-label="Kapat" disabled={working} onClick={requestClose}><Icon name="close" /></button>
      </header>
      {discardOpen && <div className="wv-discard" role="alert">
        <p>Taslak kaydedilmedi. Yaptığın değişiklikler var.</p>
        <button ref={keepEditing} type="button" className="wv-button" onClick={() => setDiscardOpen(false)}>Düzenlemeye dön</button>
        <button type="button" className="wv-button" onClick={onClose}>Taslağı bırak</button>
      </div>}
      <PlanningPanel compact initialDate={date} demo onDraftChange={setDirty} onWorkingChange={setWorking}
        quickTaskId={quick ? initialTaskId : undefined} onDetailedEdit={() => setDetailed(true)} />
    </section>
  </>;
}

export default function WeekDemoPanels({ request, onClose }: { request: WeekDemoRequest; onClose: () => void }) {
  if (request.kind === "edit") return <WeekEditor date={request.date} onClose={onClose} />;
  if (request.kind === "quick") return <WeekEditor date={request.task.planned_date ?? ""} initialTaskId={request.task.id} onClose={onClose} />;
  if (request.kind === "add") return <QuickAddTaskDrawer open demo initialDate={request.date} onClose={onClose} />;
  return <TaskActionPreviewDrawer request={request} onClose={onClose} allowedActions={["DEFER"]} demo />;
}
