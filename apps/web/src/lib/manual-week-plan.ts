import { FIRST_PLAN_MESSAGES, currentIstanbulWeek } from "./initial-manual-plan";
export const MANUAL_WEEK_PLAN_VERSION = "manual-week-plan-v1";
export interface ManualWeekTopic { id: string; subjectId: string; name: string; nodeType: string }
export const WEEK_PLAN_MESSAGES: Record<string, string> = {
  ...FIRST_PLAN_MESSAGES,
  PLAN_ALREADY_EXISTS: "Bu hafta için kayıtlı planın zaten var. Görevlerin ve çalışma kayıtların korunuyor; mevcut haftayı açabilirsin.",
  PROTECTED_COMMITMENT_EXISTS: "Bu haftada mevcut çalışma kayıtları var. Yeni bir planla üzerlerine yazılamaz.",
  INITIAL_PLAN_REQUIRED: "Önce ilk manuel planını oluştur. Kayıtlı diğer planların değiştirilmeyecek.",
  WEEK_BEFORE_INITIAL_PLAN: "İlk planından önceki bir haftaya yeni plan oluşturamazsın.",
  PROFILE_NOT_ACTIVE: "Plan hazırlamak için kendi aktif sınav profilini aç.",
  WEEK_PLAN_STALE: "Zamanın, kaynakların veya çalışma kayıtların değişmiş. Seçtiğin çalışmaları yeniden incele.",
  WEEK_PLAN_NOT_READY: "Bu hafta için plan oluşturulamıyor. Seçimlerini ve kayıtlı zamanını kontrol et.",
  INVALID_TOPIC: "Seçtiğin dersin aktif konularından birini seç veya konu seçimini kaldır.",
  INVALID_MANUAL_WEEK_PLAN_PAYLOAD: "Planın hafta ve çalışma bilgilerini kontrol et.",
  MANUAL_WEEK_PLAN_UNAVAILABLE: "Yeni hafta planlama şu anda kullanılamıyor. Mevcut plan ve çalışmaların korunuyor.",
  NOT_FOUND: "Bu sunucuda yeni hafta planlama henüz kullanılamıyor. Mevcut planların korunuyor.",
};
export function nextIstanbulWeek() {
  const date = new Date(`${currentIstanbulWeek()}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + 7);
  return date.toISOString().slice(0, 10);
}
