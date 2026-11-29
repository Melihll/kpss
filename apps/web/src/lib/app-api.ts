import { supabase } from "./supabase";

export class AppApiError extends Error {
  override readonly name = "AppApiError";
  constructor(readonly code: string, message: string) {
    super(message);
  }
}

// These read routes do not interpret the regional gateway's query parameter.
const REGIONAL_READS = new Set([
  "/p48/roadmap", "/initial-plan/today", "/weekly-plan/current",
  "/execution/summary", "/tasks/next", "/study-sessions/active", "/progress/projection",
]);

export async function callAppApi<T>(
  path: string,
  options: { method?: "GET" | "POST" | "PUT" | "PATCH"; body?: unknown; expectedUserId?: string } = {},
): Promise<T> {
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  if (!data.session) throw new AppApiError("UNAUTHORIZED", "Oturum bulunamadı.");
  // A delayed video checkpoint must not switch authority after logout/relogin.
  if (options.expectedUserId && data.session.user.id !== options.expectedUserId) {
    throw new AppApiError("UNAUTHORIZED", "Çalışma oturumu değişti.");
  }
  const method = options.method ?? "GET";
  const url = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/app-api${path}`;
  const init = {
    method,
    headers: {
      Authorization: `Bearer ${data.session.access_token}`,
      apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
      "Content-Type": "application/json",
    },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  };
  const region = import.meta.env.VITE_KPSS_APP_API_REGION;
  let response: Response | null = null;
  if (region && method === "GET" && REGIONAL_READS.has(path)) {
    const preferred = new URL(url);
    preferred.searchParams.set("forceFunctionRegion", region);
    response = await fetch(preferred.toString(), {
      ...init, signal: typeof AbortSignal.timeout === "function" ? AbortSignal.timeout(4500) : undefined,
    }).catch(() => null);
    if (response && [502, 503, 504].includes(response.status)) response = null;
  }
  response ??= await fetch(url, init);
  const payload = await response.json() as T & { error?: { code?: string; message?: string } };
  if (!response.ok) {
    throw new AppApiError(payload.error?.code ?? "API_ERROR", payload.error?.message ?? "İşlem tamamlanamadı.");
  }
  return payload;
}

export const FRIENDLY_API_ERRORS: Readonly<Record<string, string>> = {
  TASK_ACTION_INVALID_TARGET_DATE: "Görevi bu haftadaki gelecek bir güne taşıyabilirsin.",
  NO_ACTIVE_EXAM_PROFILE: "Önce aktif bir çalışma profili oluşturun.",
  NO_WEEKLY_AVAILABILITY: "Plan oluşturmak için haftalık müsaitlik ekleyin.",
  ACTIVE_PLAN_ALREADY_EXISTS: "Bu hafta için aktif plan zaten var.",
  TASK_NOT_FOUND: "Görev bulunamadı veya bu göreve erişiminiz yok.",
  TASK_HAS_PENDING_UNITS: "Önce göreve bağlı bekleyen unit’leri tamamlayın.",
  INVALID_TASK_PROGRESS: "Tamamlanan dakika geçersiz.",
  NO_RECOMMENDABLE_TASK: "Şu anda aktif haftalık görev bulunamadı.",
  ACTIVE_SESSION_EXISTS: "Zaten aktif bir çalışma oturumunuz var.",
  SESSION_NOT_FOUND: "Çalışma oturumu bulunamadı.",
  SESSION_DURATION_CONFIRMATION_REQUIRED: "Oturum uzun süre açık kalmış veya başka güne geçmiş. Gerçek çalışma dakikanı doğrula; henüz kredi yazılmadı.",
  SESSION_REVIEW_STALE: "Oturum değişti. Gerçek çalışma süresini yeniden incele.",
  SESSION_REPAIR_REQUIRED: "Tamamlanmış süre ayrı ve onaylı bir onarım işlemi gerektiriyor.",
  PHYSICAL_PAGE_BOUNDARY_REQUIRED: "Tamamladığınız son sayfayı girin.",
  PHYSICAL_PAGE_BOUNDARY_INVALID: "Sayfa numarası çalışma aralığının dışında.",
  PHYSICAL_PROGRESS_REVERSAL: "Kaydedilmiş ilerlemeden daha düşük bir sayfa seçemezsiniz.",
  PHYSICAL_PROGRESS_CHANGED_DURING_SESSION: "Sayfa ilerlemesi başka bir işlemde değişti. Verileri yenileyip tekrar deneyin.",
  PHYSICAL_BREAK_STATE_MISMATCH: "Mola kaydı güvenli biçimde doğrulanamadı. Verileri yenileyin.",
  PHYSICAL_SESSION_OWNERSHIP_CONFLICT: "Çalışma kaydının türü doğrulanamadı. Verileri yenileyin.",
  PHYSICAL_SESSION_CANCEL_UNAVAILABLE: "Bu fiziksel çalışmayı iptal etmek yerine bitirip son tamamlanan sayfayı girin.",
  PHYSICAL_RESOURCE_UNIT_SELECTION_INVALID: "Seçilen ünite bu görevin bekleyen fiziksel üniteleri arasında değil.",
  INVALID_TEST_RESULT: "Doğru, yanlış ve boş toplamını kontrol edin.",
  RESOURCE_UNIT_NOT_LINKED_TO_TASK: "Seçilen test ünitesi bu göreve bağlı değil.",
  RESOURCE_UNIT_NOT_FOUND: "Test ünitesi bulunamadı.",
  TEST_RESULT_NOT_FOUND: "Test sonucu bulunamadı.",
  REVISION_NOT_FOUND: "Tekrar bulunamadı veya bu tekrara erişiminiz yok.",
  REVISION_NOT_ACTIVE: "Bu tekrar artık aktif değil.",
  WEEKLY_PLAN_NOT_FOUND: "Bu hafta için aktif plan bulunamadı.",
  TASK_NOT_REPLANNABLE: "Görev mevcut durumunda yeniden planlanamaz.",
  INVALID_MANUAL_PLAN_DATE: "Plan içindeki günlerden biri bu haftanın dışında.",
  INVALID_MANUAL_PLAN_MINUTES: "Çalışma süresini kontrol et.",
  INVALID_MANUAL_PLAN_SUBJECT: "Seçilen ders aktif derslerin arasında değil.",
  INVALID_MANUAL_PLAN_RESOURCE: "Seçilen kaynak bu dersle eşleşmiyor.",
  INVALID_WORK_MODE: "Çalışma türünü kontrol et.",
  MANUAL_PLAN_OVER_CAPACITY: "Bu plan haftalık kapasiteni aşıyor. Birkaç süreyi azalt.",
  P48_STRATEGY_NOT_CONFIGURED: "P48 yol haritası henüz kurulmadı.",
  P48_SETUP_REQUIRED: "İlk P48 planı henüz kurulmadı. Seçimlerin korundu.",
  P48_EXPLICIT_INTENT_REQUIRED: "Haftalık planı oluşturmak için işlemi açıkça başlat.",
  P48_EXAM_DATE_REQUIRED: "Plan için sınav tarihi gerekli.",
  P48_SUBJECTS_REQUIRED: "Plan için uygun aktif P48 dersi gerekli.",
  P48_RESOURCES_REQUIRED: "Plan için seçili derslere ait aktif kaynak gerekli.",
  P48_CAPACITY_SOURCE_MISSING: "Plan için pozitif haftalık kapasite gerekli.",
  RESOURCE_NOT_FOUND: "Kaynak bulunamadı veya bu kaynağa erişiminiz yok.",
  BOOK_PRECONDITION_REQUIRED: "Sayfa kaydetme sözleşmesi güncellendi. Ekranı yenileyin.",
  BOOK_STALE: "Sayfa kaydı değişti. Ekranı yenileyip yeni değerleri inceleyin.",
  BOOK_PROFILE_CHANGED: "Aktif profil değişti. Ekranı yenileyin.",
  BOOK_CORRECTION_INTENT_REQUIRED: "Geri konum veya toplam sayfa değişikliği ayrı düzeltme onayı gerektirir. Bu özellik henüz etkin değil.",
  BOOK_PROTECTED_SCOPE: "Toplam sayfa, kayıtlı materyal kapsamını geçersiz kılamaz.",
  BOOK_BACKEND_UNAVAILABLE: "Güvenli sayfa kaydetme şu anda kullanılamıyor.",
  BACKEND_ACCEPTANCE_PENDING: "Düzeltme özelliği teknik kabul tamamlanana kadar kapalı.",
  RESOURCE_PROGRESS_INVALID_TOTAL_PAGES: "Toplam sayfa sayısı 1 veya daha büyük bir tam sayı olmalı.",
  RESOURCE_PROGRESS_INVALID_CURRENT_PAGE: "Kaldığınız sayfa 0 ile toplam sayfa arasında olmalı.",
  YOUTUBE_VIDEO_NOT_FOUND: "Video bulunamadı veya bu videoya erişiminiz yok.",
  YOUTUBE_VIDEO_DURATION_UNAVAILABLE: "Videonun süresi henüz hazır değil. Playlisti yeniden senkronize edin.",
  YOUTUBE_VIDEO_PROGRESS_INVALID_POSITION: "Video konumu kaydedilemedi.",
  YOUTUBE_VIDEO_PROGRESS_INVALID_WATCHED_SECONDS: "İzleme süresi kaydedilemedi.",
  ACTION_PROPOSAL_NOT_FOUND: "Onay önizlemesi bulunamadı. Yeniden önizleyin.",
  ACTION_PROPOSAL_NOT_PENDING: "Bu onay önizlemesi artık kullanılamaz.",
  ACTION_PROPOSAL_EXPIRED: "Onay süresi doldu. Yeniden önizleyin.",
  ACTION_PROPOSAL_STALE: "Plan bu önizlemeden sonra değişti. Yeniden önizleyin.",
  QUICK_ADD_DUPLICATE_CONFLICT: "Aynı görev farklı bilgilerle zaten mevcut.",
  ACTION_PROPOSAL_NOT_APPLYABLE: "Bu öneri güvenli biçimde uygulanamıyor. Yeniden önizleyin.",
  UNAUTHORIZED: "Oturumunuz geçersiz. Yeniden giriş yapın.",
};
