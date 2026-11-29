import { useId, useState, type CSSProperties } from "react";
import type { WeeklyStudyView } from "../../lib/weekly-study-view";

export interface StudySlice { id: string; label: string; minutes: number }
const colors = ["#83CDFF", "#246BFD", "#B5A8FF", "#E9F7FF", "#508DA4", "#7FA8EA"];

/** weekly-study-view-v1 has calendar actual totals but no subject attribution.
 * task_progress is lifetime task progress, not weekly calendar actual. Never sum it here.
 */
export function weeklySubjectActuals(_data: WeeklyStudyView | null): StudySlice[] | null { return null; }

/** Independently authored SVG chart; 21st.dev Donut Chart is the interaction reference.
 * Its full source/license is account gated, so no unverified source is copied.
 */
export function WeeklyDonut({ slices, unavailable = false, demo = false }: { slices: StudySlice[] | null; unavailable?: boolean; demo?: boolean }) {
  const uid = useId();
  const [selected, setSelected] = useState<string | null>(null);
  const valid = slices?.filter(slice => Number.isFinite(slice.minutes) && slice.minutes > 0) ?? [];
  const total = valid.reduce((sum, slice) => sum + slice.minutes, 0);
  const active = valid.find(slice => slice.id === selected);
  let offset = 0;
  return <section className="weekly-donut-card" aria-labelledby={`${uid}-title`}>
    <div className="insight-heading"><span>HAFTALIK DAĞILIM</span>{demo && <small>DEMO</small>}</div>
    <h3 id={`${uid}-title`}>Çalışmanın haritası</h3>
    {total > 0 ? <>
      <div className="donut-plot" onMouseLeave={() => setSelected(null)}>
        <svg viewBox="0 0 220 220" role="group" aria-label="Derslere göre gerçekleşen çalışma süreleri">
          <circle cx="110" cy="110" r="83" className="donut-track" />
          {valid.map((slice, index) => {
            const length = slice.minutes / total * 100;
            const start = offset; offset += length;
            return <circle key={slice.id} cx="110" cy="110" r="83" pathLength="100" fill="none" stroke={colors[index % colors.length]} strokeWidth={active?.id === slice.id ? 25 : 19} strokeDasharray={`${Math.max(0, length - Math.min(1, length / 5))} ${100 - length + Math.min(1, length / 5)}`} strokeDashoffset={-start} transform="rotate(-90 110 110)" className="donut-segment" style={{ "--slice-delay": `${index * 60}ms` } as CSSProperties} role="button" tabIndex={0} aria-pressed={selected === slice.id} aria-label={`${slice.label}: ${slice.minutes} dakika, yüzde ${Math.round(length)}`} onMouseEnter={() => setSelected(slice.id)} onFocus={() => setSelected(slice.id)} onBlur={() => setSelected(null)} onClick={() => setSelected(slice.id)} onKeyDown={event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setSelected(slice.id); } if (event.key === "Escape") setSelected(null); }} />;
          })}
        </svg>
        <div className="donut-center" key={active?.id ?? "total"} aria-live="polite"><strong>{active?.minutes ?? total}<small> dk</small></strong><span>{active?.label ?? "gerçek çalışma"}</span></div>
      </div>
      <ul className="donut-legend">{valid.map((slice, index) => <li key={slice.id}><button type="button" aria-pressed={selected === slice.id} onMouseEnter={() => setSelected(slice.id)} onMouseLeave={() => setSelected(null)} onFocus={() => setSelected(slice.id)} onBlur={() => setSelected(null)} onClick={() => setSelected(slice.id)}><i style={{ background: colors[index % colors.length] }} /><span>{slice.label}</span><strong>{slice.minutes} dk</strong></button></li>)}</ul>
    </> : <div className="donut-empty"><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="44" /></svg><p>{unavailable ? "Haftanın verileri yüklenemedi." : slices === null ? "Ders bazında süre dağılımı henüz yok." : "Bu hafta henüz çalışma kaydı yok."}</p><small>{slices === null ? "Doğrulanmış ders süreleri geldiğinde burada görünecek." : "Tamamladığın çalışmalar burada yer alacak."}</small></div>}
  </section>;
}
