import "./coach-cta.css";

export function CoachCta({ onCoach, open = false }: { onCoach: () => void; open?: boolean }) {
  return <div className="coach-cta-slot">
    <button type="button" className="coach-rainbow-cta" onClick={onCoach} aria-haspopup="dialog" aria-expanded={open}>
      <span className="coach-cta-mascot" aria-hidden="true"><img src="/brand/coach-mascot.png" width={1280} height={1280} alt="" draggable={false} /></span>
      <span>Koça Sor</span>
    </button>
  </div>;
}
