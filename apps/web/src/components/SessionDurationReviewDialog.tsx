import { useEffect, useRef, useState, type FormEvent } from "react";
import { callAppApi, AppApiError } from "../lib/app-api";
import { useDialogAccessibility } from "../hooks/useDialogAccessibility";
interface Review { contractVersion: string; review: { revision: string; observedMinutes: number; phase: string } | null }
interface Props { sessionId: string; completedThroughPage?: number; onClose: () => void; onSaved: (actualMinutes: number) => void }
export function SessionDurationReviewDialog({ sessionId, completedThroughPage, onClose, onSaved }: Props) {
  const [review, setReview] = useState<Review | null>(null), [minutes, setMinutes] = useState(""), [confirmed, setConfirmed] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null);
  const operationId = useRef(crypto.randomUUID()), pending = useRef<Record<string, unknown> | null>(null);
  const sending = useRef(false);
  const close = () => { if (!sending.current) onClose(); };
  const dialogRef = useDialogAccessibility<HTMLElement>(true, close);
  async function prepare() {
    if (sending.current) return;
    sending.current = true;
    setBusy(true); setError(null);
    try { const data = await callAppApi<Review>(`/study-sessions/${sessionId}/finish-review`, { method: "POST" }); if (data.contractVersion !== "session-duration-review-v1" || !data.review) throw Error("UNAVAILABLE"); setReview(data); window.dispatchEvent(new Event("kpss:execution-changed")); }
    catch { setError("Süre incelemesi açılamadı. Çalışma kredisi veya materyal ilerlemesi kaydedilmedi. Yeniden deneyebilirsin."); }
    finally { sending.current = false; setBusy(false); }
  }
  useEffect(() => { void prepare(); }, [sessionId]);
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (sending.current) return;
    if (!review?.review || !confirmed || !/^\d+$/.test(minutes) || Number(minutes) > review.review.observedMinutes) { setError("Gerçekte çalıştığın tam dakikayı yaz ve onayla."); return; }
    const payload = pending.current ?? { intent: "confirm_actual_study_minutes", confirmed: true, operationId: operationId.current, expectedRevision: review.review.revision, actualMinutes: Number(minutes), ...(completedThroughPage === undefined ? {} : { completedThroughPage }) };
    pending.current = payload; sending.current = true; setBusy(true); setError(null);
    try { const result = await callAppApi<{ durationVerified: boolean; actualMinutes: number }>(`/study-sessions/${sessionId}/finish-confirm`, { method: "POST", body: payload }); if (!result.durationVerified) throw Error("UNAVAILABLE"); onSaved(result.actualMinutes); }
    catch (caught) {
      if (caught instanceof AppApiError && caught.code === "SESSION_REVIEW_STALE") { pending.current = null; setReview(null); setError("Oturum veya ilerleme başka bir işlemde değişti. Yeniden incele; süre henüz onaylanmadı."); }
      else if (caught instanceof AppApiError && caught.code === "ZERO_TIME_MATERIAL_PROGRESS_FORBIDDEN") { pending.current = null; setError("Sıfır dakika ile yeni sayfa ilerlemesi kaydedilemez. Sayfa seçimini gözden geçir."); }
      else setError("Sonuç kesinleşmedi. Aynı onayı tekrar göndererek sonucu güvenle kontrol edebilirsin.");
    } finally { sending.current = false; setBusy(false); }
  }
  return <><button className="physical-finish-backdrop" type="button" aria-label="Süre incelemesini kapat" disabled={busy} onClick={close} /><aside ref={dialogRef} tabIndex={-1} className="physical-finish-dialog" role="dialog" aria-modal="true" aria-labelledby="duration-review-title">
    <header><div><span>Çalışma süresini doğrula</span><h2 id="duration-review-title">Gerçekte kaç dakika çalıştın?</h2></div><button type="button" aria-label="Kapat" disabled={busy} onClick={close}>×</button></header>
    <p>Oturum uzun süre açık kalmış veya başka güne geçmiş. Sayaç süresi otomatik çalışma kredisine çevrilmez. Uzun süre gerçekten çalıştıysan tamamını belirtebilirsin.</p>
    <p>İnceleme açıldığında oturum molaya alınır. Onaylayana kadar çalışma kredisi ve yeni materyal ilerlemesi yazılmaz.</p>
    {error && <p role="alert">{error}</p>}
    {!review ? <button type="button" disabled={busy} onClick={() => void prepare()}>{busy ? "İnceleniyor…" : "Yeniden incele"}</button> : <form onSubmit={submit}>
      <p>Sayaç ve kayıtlı molalara göre en fazla {review.review!.observedMinutes} dk. Bu sayı, gerçekten çalıştığın süreyi kanıtlamaz.</p>
      <label>Gerçek çalışma dakikası<input type="number" min="0" max={review.review!.observedMinutes} step="1" required value={minutes} disabled={busy || Boolean(pending.current)} onChange={e => setMinutes(e.target.value)} /></label>
      <label><input type="checkbox" checked={confirmed} required disabled={busy || Boolean(pending.current)} onChange={e => setConfirmed(e.target.checked)} /> Bu süreyi gerçekten çalıştığımı doğruluyorum.</label>
      <small>0 dakika seçersen oturum çalışılmamış olarak kapatılır; kredi ve yeni materyal ilerlemesi oluşmaz. Sayfa/video ilerlemesi süreden hesaplanmaz.</small>
      <div><button className="ghost-action" type="button" disabled={busy} onClick={close}>Şimdilik beklet</button><button className="primary-action" disabled={busy || !confirmed}>{busy ? "Doğrulanıyor…" : pending.current ? "Sonucu tekrar kontrol et" : "Doğrula ve bitir"}</button></div>
    </form>}
  </aside></>;
}
