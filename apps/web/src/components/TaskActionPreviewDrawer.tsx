import { useEffect, useState } from "react";
import type { RoadmapTask } from "../lib/roadmap";
import { AppApiError, FRIENDLY_API_ERRORS, callAppApi } from "../lib/app-api";
import {
  taskActionLabel,
  taskActionMessage,
  taskActionStatusLabel,
  type TaskActionPreviewAction,
  type TaskActionPreviewResponse,
} from "../lib/task-action-preview-ui";
import { useDialogAccessibility } from "../hooks/useDialogAccessibility";
import { Icon } from "./Icon";

interface TaskActionRequest {
  readonly targetDate?: string;
  readonly task: RoadmapTask;
  readonly action: TaskActionPreviewAction;
}

interface TaskActionPreviewDrawerProps {
  readonly request: TaskActionRequest | null;
  readonly onClose: () => void;
  readonly allowedActions?: readonly TaskActionPreviewAction[];
  readonly demo?: boolean;
}

export function TaskActionPreviewDrawer({
  request,
  onClose,
  allowedActions = ["DEFER", "REMOVE_TODAY", "DURATION_DETAILS"],
  demo = false,
}: TaskActionPreviewDrawerProps) {
  const [action, setAction] = useState<TaskActionPreviewAction | null>(null);
  const [preview, setPreview] = useState<TaskActionPreviewResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dialogRef = useDialogAccessibility<HTMLElement>(Boolean(request), onClose);

  useEffect(() => {
    if (!request) {
      setAction(null);
      setPreview(null);
      setError(null);
      return;
    }
    setAction(request.action);
  }, [request]);

  useEffect(() => {
    if (!request || !action) return;

    let cancelled = false;
    setLoading(true);
    setPreview(null);
    setError(null);

    void callAppApi<TaskActionPreviewResponse>(
      `/tasks/${request.task.id}/action-preview`,
      {
        method: "POST",
        body: { action, ...(request.targetDate ? { targetDate: request.targetDate } : {}), idempotencyKey: `carryover-preview:${crypto.randomUUID()}` },
      },
    )
      .then((result) => {
        if (!cancelled) {
          if (result.task.id !== request.task.id || (request.targetDate && action === "DEFER" && result.status === "READY" && result.changes[0]?.toDate !== request.targetDate)) {
            setError("Önizleme seçtiğin görev veya günle eşleşmiyor. Yeniden incele.");
            return;
          }
          setPreview(result);
        }
      })
      .catch((caught) => {
        if (cancelled) return;
        console.error("TASK_ACTION_PREVIEW_FAILED", caught);
        if (caught instanceof AppApiError) {
          setError(
            FRIENDLY_API_ERRORS[caught.code] ??
            "Görev değişikliği önizlenemedi.",
          );
        } else {
          setError("Görev değişikliği önizlenemedi.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [action, request]);

  if (!request) return null;

  const applyCarryover=async()=>{
    const change=preview?.changes[0];
    if(!preview||preview.task.id!==request.task.id||preview.action!=="DEFER"||preview.status!=="READY"||change?.changeType!=="MOVE"||!change.toDate||(request.targetDate&&change.toDate!==request.targetDate))return;
    setApplying(true);setError(null);
    try{
      await callAppApi("/study-intent/carryovers/confirm",{method:"POST",body:{
        taskId:preview.task.id,fromDate:change.fromDate,toDate:change.toDate,
        remainingMinutes:change.remainingMinutes,idempotencyKey:`carryover-confirm:${crypto.randomUUID()}`,
      }});
      window.dispatchEvent(new Event("kpss:execution-changed"));
      onClose();
    }catch(caught){
      if(caught instanceof AppApiError)setError(FRIENDLY_API_ERRORS[caught.code]??"Devir uygulanamadı; önizlemeyi yenile.");
      else setError("Devir uygulanamadı; önizlemeyi yenile.");
    }finally{setApplying(false);}
  };

  return <>
    <button
      className="task-action-backdrop"
      type="button"
      aria-label="Görev işlem önizlemesini kapat"
      onClick={onClose}
    />
    <aside
      ref={dialogRef}
      tabIndex={-1}
      className="task-action-drawer"
      role="dialog"
      aria-modal="true"
      aria-labelledby="task-action-title"
    >
      <header className="task-action-drawer-header">
        <div>
          <span>{demo ? "DEMO · Görev işlemi" : "Görev işlemi · Önizleme"}</span>
          <h2 id="task-action-title">{request.task.title}</h2>
        </div>
        <button
          className="task-action-close"
          type="button"
          aria-label="Kapat"
          onClick={onClose}
        >
          ×
        </button>
      </header>

      <div className="task-action-drawer-body">
        {allowedActions.length > 1 && <div className="task-action-tabs" aria-label="Görev işlemleri">
          {allowedActions.map((item) => (
            <button
              key={item}
              type="button"
              className={action === item ? "is-active" : ""}
              onClick={() => setAction(item)}
              disabled={loading}
            >
              {taskActionLabel(item)}
            </button>
          ))}
        </div>}

        {loading && (
          <div className="task-action-loading" aria-live="polite">
            <span />
            Güvenli önizleme hazırlanıyor…
          </div>
        )}

        {error && (
          <div className="task-action-error" role="alert">
            {error}
          </div>
        )}

        {preview && (
          <section
            className={`task-action-result is-${preview.status.toLowerCase()}`}
            aria-live="polite"
          >
            <div className="task-action-result-state">
              {taskActionStatusLabel(preview)}
            </div>

            <span className="task-action-subject">
              {preview.task.subjectName ?? "Ders"}
              {preview.task.resourceName ? ` · ${preview.task.resourceName}` : ""}
            </span>
            <h3>{preview.task.title}</h3>
            <p>{taskActionMessage(preview)}</p>

            <dl>
              <div>
                <dt>Planlanan</dt>
                <dd>{preview.duration.estimatedMinutes} dk</dd>
              </div>
              <div>
                <dt>Tamamlanan</dt>
                <dd>{preview.duration.completedMinutes} dk</dd>
              </div>
              <div>
                <dt>Kalan</dt>
                <dd>{preview.duration.remainingMinutes} dk</dd>
              </div>
              <div>
                <dt>Değişiklik</dt>
                <dd>{preview.proposal.changedTaskCount}</dd>
              </div>
            </dl>

            {preview.changes.map((change) => (
              <div className="task-action-change-card" key={`${change.changeType}-${change.taskId}`}>
                <strong>{change.changeType === "MOVE" ? "Taşıma" : "Bugünden çıkarma"}</strong>
                <span>
                  {change.fromDate}
                  {change.toDate ? ` → ${change.toDate}` : " → bekleyen çalışmalar"}
                </span>
                <small>{change.remainingMinutes} dk kalan çalışma</small>
              </div>
            ))}

            {preview.action === "DEFER" &&
              preview.status === "READY" &&
              preview.capacity.targetRemainingMinutes !== null && (
                <div className="task-action-capacity">
                  <span>Hedef gün boş kapasite</span>
                  <strong>{preview.capacity.targetRemainingMinutes} dk</strong>
                  <small>
                    Taşıma sonrası {preview.capacity.afterMoveMinutes ?? 0} dk kalır
                  </small>
                </div>
              )}

            <div className="task-action-preview-only">
              <Icon name="check" weight="bold" />
              <span>
                Yalnızca önizleme · Henüz plan veya görev değiştirilmedi
              </span>
            </div>
            {preview.action==="DEFER"&&preview.status==="READY"&&<div className="inline-actions"><button type="button" className="primary-action" disabled={applying} onClick={()=>void applyCarryover()}>{demo ? "DEMO devrini onayla" : "Devri onayla"}</button><button type="button" className="ghost-action" disabled={applying} onClick={onClose}>Vazgeç</button></div>}
          </section>
        )}
      </div>
    </aside>
  </>;
}
