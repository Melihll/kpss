import { useEffect, useRef, useState, type FormEvent } from "react";
import { AppApiError, FRIENDLY_API_ERRORS } from "../lib/app-api";
import type { ResourceForecast } from "../lib/roadmap";
import {
  validateResourcePageForm,
  type ResourcePageProgress,
} from "../lib/resource-progress-ui";
import { useDialogAccessibility } from "../hooks/useDialogAccessibility";
import { PageCheckpointError, pageCheckpointCommand, preparePageCheckpoint, savePageCheckpoint, type PageCheckpointCommand, type PreparedPageCheckpoint } from "../lib/book-page-checkpoint";
import { readInspectionScope } from "../lib/resource-inspection-api";

interface ResourceProgressPanelProps {
  readonly positionLabels?: boolean;
  readonly compact?: boolean;
  readonly positionOnly?: boolean;
  readonly resource: ResourceForecast;
  readonly progress: ResourcePageProgress | null;
  readonly expectedUserId?: string;
  readonly expectedProfileId?: string;
  readonly onSaved: (progress: ResourcePageProgress) => void;
}

export function ResourceProgressPanel({
  positionLabels = false,
  compact = false,
  positionOnly = false,
  resource,
  progress,
  expectedUserId,
  expectedProfileId,
  onSaved,
}: ResourceProgressPanelProps) {
  const [totalPages, setTotalPages] = useState("");
  const [currentPage, setCurrentPage] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const savePending = useRef(false);
  const generation = useRef(0);
  const pendingCommand = useRef<PageCheckpointCommand | null>(null);
  const [prepared, setPrepared] = useState<PreparedPageCheckpoint | null>(null);
  const savedPosition = progress && progress.currentPage > 0
    ? `${progress.currentPage}. sayfa`
    : "Henüz konum kaydedilmedi";

  useEffect(() => {
    const current = ++generation.current;
    setPrepared(null); pendingCommand.current = null; savePending.current = false; setSaving(false);
    setTotalPages(progress ? String(progress.totalPages) : "");
    setCurrentPage(progress ? String(progress.currentPage) : "0");
    setError(null);
    void preparePageCheckpoint(resource.resourceId, progress, expectedUserId).then(value => {
      if (generation.current === current) setPrepared(value);
    }).catch(caught => {
      if (generation.current === current) setError(caught instanceof PageCheckpointError ? caught.message : "Kaynak kaydı alınamadı.");
    });
    return () => { generation.current++; };
  }, [progress, resource.resourceId, expectedUserId, expectedProfileId]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savePending.current || !prepared) return;

    const parsed = {
      totalPages: totalPages.trim() ? Number(totalPages) : NaN,
      currentPage: currentPage.trim() ? Number(currentPage) : NaN,
    };
    const validationError = validateResourcePageForm(parsed);
    if (validationError) {
      setError(validationError);
      return;
    }

    savePending.current = true;
    setSaving(true);
    setError(null);
    const current = generation.current;
    if (!pendingCommand.current || pendingCommand.current.next.currentPage !== parsed.currentPage || pendingCommand.current.next.totalPages !== parsed.totalPages) {
      pendingCommand.current = pageCheckpointCommand(prepared, parsed);
    }
    try {
      if (expectedUserId && expectedProfileId) {
        const scope = await readInspectionScope(resource.resourceId, expectedUserId);
        if (scope.profileId !== expectedProfileId || generation.current !== current) throw new PageCheckpointError("Aktif çalışma profili değişti.");
      }
      const saved = await savePageCheckpoint(prepared, parsed, pendingCommand.current, expectedUserId);
      if (generation.current !== current) return;
      onSaved(saved);
    } catch (caught) {
      if (generation.current !== current) return;
      if (caught instanceof AppApiError) {
        setError(
          FRIENDLY_API_ERRORS[caught.code] ??
          "Kaynak ilerlemesi kaydedilemedi.",
        );
      } else {
        setError(caught instanceof PageCheckpointError ? caught.message : "Kaynak ilerlemesi kaydedilemedi.");
      }
    } finally {
      if (generation.current === current) { savePending.current = false; setSaving(false); }
    }
  }

  const totalPagesField = <label>
    <span>Toplam sayfa</span>
    <input type="number" min="1" step="1" inputMode="numeric" value={totalPages}
      onChange={(event) => setTotalPages(event.target.value)} placeholder="Örn. 420" disabled={saving} />
  </label>;

  return <form
    className={`resource-progress-panel ${compact ? "is-compact" : ""} ${positionOnly ? "is-position-only" : ""}`}
    onSubmit={(event) => void submit(event)}
  >
    {!compact && <div className="resource-progress-intro">
      <strong>{positionLabels ? resource.resourceType === "video_course" ? "Kaydedilen sayfa konumu" : "Kitapta kaldığın yer" : "Gerçek sayfa ilerlemesi"}</strong>
      <p>
        Kaynağın toplam sayfasını ve şu an kaldığınız sayfayı girin.
        Bu kayıt çalışma planını otomatik olarak değiştirmez.
        {positionLabels && " Kaydedilen sayfa, tamamlanan sayfa miktarı değildir."}
      </p>
    </div>}

    {positionOnly && <div className="resource-progress-current">
      <span>Son kaydedilen konum</span>
      <strong>{savedPosition}</strong>
    </div>}

    {!positionOnly && totalPagesField}
    {positionOnly && !progress && <div className="resource-progress-total">{totalPagesField}</div>}

    <label>
      <span>{positionOnly ? "Yeni sayfa girişi" : "Geldiğin sayfa"}</span>
      <input
        type="number"
        min="0"
        step="1"
        inputMode="numeric"
        value={currentPage}
        onChange={(event) => setCurrentPage(event.target.value)}
        placeholder="Örn. 145"
        required={positionOnly}
        disabled={saving}
      />
    </label>

    {progress && !positionOnly && (
      <div className="resource-progress-current">
        <span>{positionLabels ? "Son kaydedilen konum" : "Mevcut kayıt"}</span>
        <strong>
          {positionLabels ? `${progress.currentPage}. sayfa / ${progress.totalPages} sayfa` : `${progress.currentPage} / ${progress.totalPages} sayfa · %${progress.progressPercent}`}
        </strong>
      </div>
    )}

    {error && !positionOnly && <div className="resource-progress-error" role="alert">{error}</div>}

    <footer>
      <button type="submit" className="primary" disabled={saving || !prepared}>
        {saving ? "Kaydediliyor…" : positionLabels ? "Sayfa konumunu kaydet" : compact ? "Sayfayı kaydet" : "Sayfa ilerlemesini kaydet"}
      </button>
    </footer>

    {positionOnly && progress && <details className="resource-progress-total">
      <summary>Kaynak ayrıntıları</summary>
      {totalPagesField}
    </details>}

    {positionOnly && (currentPage !== String(progress?.currentPage ?? 0) || totalPages !== (progress ? String(progress.totalPages) : "")) &&
      <small className="resource-progress-draft">Yeni giriş, sayfayı kaydettiğinde konumu günceller.</small>}

    {error && positionOnly && <div className="resource-progress-error" role="alert">{error}</div>}
  </form>;
}

interface ResourceProgressDrawerProps {
  readonly resource: ResourceForecast | null;
  readonly progress: ResourcePageProgress | null;
  readonly onClose: () => void;
  readonly onSaved: (progress: ResourcePageProgress) => void;
}

export function ResourceProgressDrawer({
  resource,
  progress,
  onClose,
  onSaved,
}: ResourceProgressDrawerProps) {
  const dialogRef = useDialogAccessibility<HTMLElement>(Boolean(resource), onClose);

  if (!resource) return null;

  return <>
    <button
      className="resource-progress-backdrop"
      type="button"
      aria-label="Sayfa ilerlemesini kapat"
      onClick={onClose}
    />
    <aside
      ref={dialogRef}
      tabIndex={-1}
      className="resource-progress-drawer"
      role="dialog"
      aria-modal="true"
      aria-labelledby="resource-progress-title"
    >
      <header>
        <div>
          <span>Kaynak ilerlemesi</span>
          <h2 id="resource-progress-title">{resource.resourceName}</h2>
        </div>
        <button
          type="button"
          aria-label="Kapat"
          onClick={onClose}
        >
          ×
        </button>
      </header>

      <ResourceProgressPanel
        resource={resource}
        progress={progress}
        onSaved={onSaved}
      />
    </aside>
  </>;
}
