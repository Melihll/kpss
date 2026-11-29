import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

/** Small native effects adapted to the accepted V4.2 prototype. No animation runtime. */
export function PrismAtmosphere() {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const update = () => root.current?.classList.toggle("is-document-hidden", document.hidden);
    update(); document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);
  return <div className="today-prism" aria-hidden="true" ref={root}>
    <svg viewBox="0 0 1440 1000" preserveAspectRatio="xMidYMid slice">
      <defs><linearGradient id="today-prism-light" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#ff9458" stopOpacity=".65" /><stop offset="1" stopColor="#d87490" stopOpacity="0" /></linearGradient></defs>
      <path className="prism-plane" d="M1030 -100 Q1150 170 1550 260 Q1200 560 1190 220 Z" />
      <path className="prism-plane prism-left" d="M-250 -150 Q80 250 210 490 Q90 700 -160 450 Z" />
      <g className="prism-trails"><path d="M1030 -35 Q1210 250 1510 120" /><path d="M-90 430 Q115 580 215 490" /><path d="M1000 940 Q1180 750 1600 830" /></g>
    </svg>
  </div>;
}

export function ElectricBorder({ children }: { children: ReactNode }) {
  return <div className="today-electric"><svg viewBox="0 0 244 74" preserveAspectRatio="none" aria-hidden="true"><rect className="electric-soft" x="4" y="4" width="236" height="66" rx="19" /><rect className="electric-beam" x="4" y="4" width="236" height="66" rx="19" pathLength="360" /><rect className="electric-beam second" x="4" y="4" width="236" height="66" rx="19" pathLength="360" /></svg>{children}</div>;
}

export function ClickSpark({ children }: { children: ReactNode }) {
  const [spark, setSpark] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  return <div className="today-click-spark" onPointerDown={event => {
    if (event.button !== 0 || window.matchMedia("(prefers-reduced-motion: reduce)").matches || event.currentTarget.closest(".today-motion-off") || (event.target as HTMLElement).closest("button:disabled")) return;
    setSpark(value => value + 1);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setSpark(0), 450);
  }}>
    {children}{spark > 0 && <span className="click-sparks" key={spark} aria-hidden="true">{Array.from({ length: 6 }, (_, index) => <i key={index} style={{ "--spark-angle": `${index * 60}deg` } as CSSProperties} />)}</span>}
  </div>;
}
