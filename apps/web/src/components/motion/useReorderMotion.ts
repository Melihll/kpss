import { useLayoutEffect, useRef, type RefObject } from "react";

/** FLIP moves existing rows; it never changes task identity or invokes a writer. */
export function useReorderMotion(root: RefObject<HTMLElement | null>, order: string, reduced: boolean) {
  const previous = useRef(new Map<string, number>());
  useLayoutEffect(() => {
    const next = new Map<string, number>();
    const animations: Animation[] = [];
    root.current?.querySelectorAll<HTMLElement>("[data-motion-task]").forEach(row => {
      const id = row.dataset.motionTask!;
      const top = row.offsetTop;
      const old = previous.current.get(id);
      next.set(id, top);
      if (!reduced && old !== undefined && old !== top && typeof row.animate === "function") {
        animations.push(row.animate([{ transform: `translateY(${old - top}px)` }, { transform: "none" }], { duration: 350, easing: "cubic-bezier(.2,.8,.2,1)" }));
      }
    });
    previous.current = next;
    return () => animations.forEach(animation => animation.cancel());
  }, [root, order, reduced]);
}
