import { useLocation } from "react-router-dom";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import ClickSpark from "./ClickSpark";
import "./motion-system.css";

const MotionContext = createContext({ reduced: false, off: false, toggle: () => {} });
export const useMotion = () => useContext(MotionContext);

/** One owner for the preference and the event layer, including routed dialogs. */
export function MotionProvider({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const lowPower = (navigator.hardwareConcurrency > 0 && navigator.hardwareConcurrency <= 4) || ((navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8) <= 4;
  const [off, setOff] = useState(false);
  const [system, setSystem] = useState(() => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setSystem(media.matches);
    update(); media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  const reduced = off || system;
  return <MotionContext.Provider value={{ reduced, off, toggle: () => setOff(value => !value) }}>
    <ClickSpark resetToken={pathname} disabled={reduced || lowPower} sparkColor={["#83CDFF", "#E9F7FF"]} sparkCount={7} sparkRadius={24} sparkSize={7} duration={420} glow={0.2} className={reduced ? "motion-system motion-system--reduced" : "motion-system"}>{children}</ClickSpark>
  </MotionContext.Provider>;
}
