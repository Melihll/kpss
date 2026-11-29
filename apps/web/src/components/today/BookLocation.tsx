import { useEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import type { BookLocation as Location } from "../../lib/book-location";
import { useMotion } from "../motion/MotionPreference";
import { AnimatedPageNumber } from "./AnimatedPageNumber";
import PartitionBar, { PartitionBarSegment } from "./PartitionBar";

export function BookLocation({ location, seen, visible, positions, pages, animated = false }: { location: Location; seen: RefObject<Set<string>>; visible: boolean; positions?: RefObject<Map<string, number>>; pages?: RefObject<Map<string, number>>; animated?: boolean }) {
  const { reduced } = useMotion();
  const rail = useRef<HTMLDivElement>(null);
  const ownPositions = useRef(new Map<string, number>());
  const memory = positions ?? ownPositions;
  const [shown, setShown] = useState(() => seen.current.has(location.resourceId));
  const [coordinate, setCoordinate] = useState(() => memory.current.get(location.resourceId) ?? (seen.current.has(location.resourceId) ? location.ratio ?? 0 : 0));
  const [arrived, setArrived] = useState(false);
  const previousPage = useRef(pages?.current.get(location.resourceId) ?? location.page);
  useEffect(() => { pages?.current.set(location.resourceId, location.page); }, [pages, location.resourceId, location.page]);
  useEffect(() => {
    if (!visible || location.ratio === null) return;
    let first = 0, second = 0;
    const commit = () => { setCoordinate(location.ratio!); memory.current.set(location.resourceId, location.ratio!); };
    const show = () => {
      seen.current.add(location.resourceId); setShown(true); setArrived(false);
      // Two bounded frames let a remounted material read paint its previous coordinate.
      if (reduced || typeof requestAnimationFrame === "undefined") commit();
      else first = requestAnimationFrame(() => { second = requestAnimationFrame(commit); });
    };
    const cleanup = () => { if (typeof cancelAnimationFrame !== "undefined") { cancelAnimationFrame(first); cancelAnimationFrame(second); } };
    if (seen.current.has(location.resourceId) || reduced || typeof IntersectionObserver === "undefined") { show(); return cleanup; }
    const io = new IntersectionObserver(([entry]) => { if (entry?.isIntersecting) { show(); io.disconnect(); } }, { threshold: 0.25 });
    if (rail.current) io.observe(rail.current);
    return () => { io.disconnect(); cleanup(); };
  }, [location.resourceId, location.ratio, reduced, seen, memory, visible]);
  return <div className="book-location">
    <div className="study-progress-heading book-location-value"><strong>{animated ? <><AnimatedPageNumber value={location.page} initialValue={previousPage.current} visible={visible} />. sayfa</> : `${location.page}. sayfa`}</strong>{location.total !== null && <span>/ {location.total} sayfa</span>}</div>
    {location.ratio !== null && location.total !== null ? <>
      <div ref={rail} className={`book-location-rail ${animated ? "book-location-rail--partitioned" : ""}`} data-meaning="position" data-shown={shown || undefined} data-motion={reduced ? "reduced" : "full"} role="img" aria-label={`Kitaptaki son kaydedilen konum: ${location.page}. sayfa; toplam ${location.total} sayfa. Tamamlanma bilgisi değildir.`} style={{ "--book-position": coordinate } as CSSProperties}>{animated && <PartitionBar gap={0.5} aria-hidden="true"><PartitionBarSegment num={coordinate * location.total} variant="position" /><PartitionBarSegment num={(1-coordinate) * location.total} variant="muted" /></PartitionBar>}<i className="book-location-marker" data-arrived={arrived || undefined} onTransitionEnd={event => { if (event.propertyName === "left" && !reduced) setArrived(true); }} aria-hidden="true" /></div>
      <div className="book-location-scale" aria-hidden="true"><span>Başlangıç</span><span>{location.total}. sayfa</span></div>
      <p className="book-location-note">{animated ? "Kaydedilen konum" : "Son kaydedilen konum"}</p>
    </> : <p className="book-location-note">Sayfa aralığı doğrulanamadı.</p>}
  </div>;
}
