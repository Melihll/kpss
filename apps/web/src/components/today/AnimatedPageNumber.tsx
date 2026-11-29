import { useLayoutEffect, useState } from "react";
import { useMotion } from "../motion/MotionPreference";

/** Bounded presentation-only digit change. The accessible value is always the final saved page.
 * Inspired by animated-number references; independently authored, no motion dependency.
 */
export function AnimatedPageNumber({ value, initialValue = value, visible = true }: { value: number; initialValue?: number; visible?: boolean }) {
  const { reduced } = useMotion();
  const [change, setChange] = useState({ from: initialValue, to: value, revision: 0 });
  useLayoutEffect(() => { setChange(current => current.to === value ? current : { from: current.to, to: value, revision: current.revision + 1 }); }, [value]);
  const animate = visible && !reduced && change.from !== change.to;
  const before = String(change.from), after = String(value);
  return <span className="animated-page-number" role="img" aria-label={after} data-motion={reduced || !visible ? "reduced" : "full"} data-direction={value >= change.from ? "up" : "down"}>
    <span className="page-number-digits" aria-hidden="true" key={`${value}:${change.revision}`}>
      {Array.from(after).map((digit, index) => {
        const prior = before[index + before.length - after.length];
        const changed = animate && prior !== digit;
        return <span className={`page-number-digit${changed ? " is-changing" : ""}`} key={after.length - index}>
          {changed && prior && <span className="page-number-old">{prior}</span>}
          <span className="page-number-new">{digit}</span>
        </span>;
      })}
    </span>
  </span>;
}
