import { useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { Icon } from "../components/Icon";
import { SavedCapacitySummary } from "../components/SavedCapacitySummary";
import { useRoadmap } from "../hooks/useRoadmap";
import { compactMinutesLabel, dateLabel } from "../lib/roadmap";

function periodDateRange(start: string, end: string) {
  const startDate = new Date(`${start}T12:00:00Z`);
  const endDate = new Date(`${end}T12:00:00Z`);
  const sameMonth = startDate.getUTCFullYear() === endDate.getUTCFullYear() && startDate.getUTCMonth() === endDate.getUTCMonth();
  return sameMonth
    ? `${startDate.getUTCDate()}–${dateLabel(end, { year: "numeric" })}`
    : `${dateLabel(start, { year: "numeric" })} – ${dateLabel(end, { year: "numeric" })}`;
}

export function SettingsPage() {
  const { user, profile, signOut } = useAuth();
  const { data: roadmap, loading: pageLoading, error: pageError, retry: retryRoadmap } = useRoadmap();
  const [logoutBusy, setLogoutBusy] = useState(false);
  const [logoutError, setLogoutError] = useState(false);

  async function logout() {
    setLogoutBusy(true);
    setLogoutError(false);
    try {
      await signOut();
    } catch (caught) {
      console.error("SIGN_OUT_FAILED", caught);
      setLogoutError(true);
      setLogoutBusy(false);
    }
  }

  const displayName = profile?.display_name?.trim()
    || (typeof user?.user_metadata?.display_name === "string" ? user.user_metadata.display_name.trim() : "")
    || user?.email?.split("@")[0]
    || "Belirtilmedi";
  const periods = roadmap?.periods ?? [];

  return <section className="settings-page settings-profile-page page-frame">
    <header className="page-header compact-header settings-profile-header"><div><span className="page-eyebrow">Ayarlar</span><h1>Çalışma profili</h1></div></header>

    {pageError && <div className="inline-state error settings-load-error" role="alert"><span>Ayarlar yüklenemedi.</span><button type="button" onClick={() => { void retryRoadmap(); }}>Tekrar Dene</button></div>}
    {pageLoading ? <div className="settings-page-skeleton" aria-label="Ayarlar yükleniyor">{Array.from({ length: 6 }, (_, index) => <span key={index} />)}</div> : <div className="settings-list settings-profile-list">
      <section id="profile" className="settings-section settings-profile-section">
        <div className="settings-section-heading"><h2>Profil</h2></div>
        <div className="settings-section-value"><strong>{displayName}</strong>{user?.email ? <a className="settings-email" href={`mailto:${user.email}`}>{user.email}</a> : <small>Belirtilmedi</small>}</div>
        <Link className="settings-edit-link" to="/onboarding" aria-label="Profili düzenle">Düzenle <Icon name="arrow" /></Link>
      </section>

      <section className="settings-section settings-target-section">
        <div className="settings-section-heading"><h2>Hedef sınav</h2></div>
        <div className="settings-section-value"><strong>{roadmap?.strategy?.scoreType ?? "Belirtilmedi"}</strong><small>{roadmap?.strategy?.targetExamDate ? dateLabel(roadmap.strategy.targetExamDate, { year: "numeric" }) : "Belirtilmedi"}</small></div>
        <Link className="settings-edit-link" to="/onboarding" aria-label="Hedef sınavı düzenle">Düzenle <Icon name="arrow" /></Link>
      </section>

      <section className="settings-section settings-capacity-section">
        <div className="settings-section-heading">
          <h2>Haftalık kapasite</h2>
          <small>Farklı planlama katmanları</small>
        </div>

        <SavedCapacitySummary userId={user!.id}><div className="settings-capacity-metrics">
          <div>
            <span>Normal müsaitlik</span>
            <strong>{roadmap?.capacity ? compactMinutesLabel(roadmap.capacity.normalWeeklyMinutes) : "Belirtilmedi"}</strong>
            <small>Haftalık müsaitlik takvimin</small>
          </div>

          <div>
            <span>Planlama hedefi</span>
            <strong>{roadmap?.capacity ? compactMinutesLabel(roadmap.capacity.planningTargetMinutes) : "Belirtilmedi"}</strong>
            <small>P48 strateji hedefi</small>
          </div>

          <div>
            <span>Bu haftaki efektif kapasite</span>
            <strong>{roadmap?.capacity ? compactMinutesLabel(roadmap.capacity.effectiveWeeklyMinutes) : "Belirtilmedi"}</strong>
            <small>Takvim dönemleri, istisnalar ve günlük ayarlar dahil</small>
          </div>

          <div>
            <span>Planlama bütçesi</span>
            <strong>{roadmap?.capacity?.planningBudgetMinutes == null ? "Aktif plan yok" : compactMinutesLabel(roadmap.capacity.planningBudgetMinutes)}</strong>
            <small>Planner reserve/bütçe kuralları sonrası</small>
          </div>
        </div></SavedCapacitySummary>

        <Link className="settings-edit-link" to="/onboarding?step=capacity" aria-label="Haftalık müsaitliği düzenle">Düzenle <Icon name="arrow" /></Link>
      </section>
      <section className="settings-section settings-periods-section">
        <div className="settings-section-heading"><h2>Akademik boşluklar</h2><small>{periods.length ? `${periods.length} dönem` : ""}</small></div>
        <div className="academic-gap-list">{periods.length ? periods.map((period) => <article key={`${period.name}-${period.startDate}`}><strong>{period.name}</strong><span>{periodDateRange(period.startDate, period.endDate)}</span></article>) : <p>Akademik boşluk eklenmemiş.</p>}</div>
        <Link className="settings-edit-link" to="/onboarding" aria-label="Akademik boşlukları düzenle">Düzenle <Icon name="arrow" /></Link>
      </section>

      <section className="settings-section settings-session-section">
        <div className="settings-section-heading"><h2>Oturum</h2></div>
        <div className="settings-section-value"><strong>Çıkış yap</strong>{logoutError && <small className="settings-error-message" role="alert">Çıkış yapılamadı.</small>}</div>
        <button className="settings-logout-button" type="button" disabled={logoutBusy} onClick={() => void logout()}><Icon name="logout" />{logoutBusy ? "Çıkış yapılıyor…" : "Çıkış Yap"}</button>
      </section>
    </div>}
  </section>;
}
