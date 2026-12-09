import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  Accessibility,
  ArrowLeftRight,
  Bus,
  ChevronDown,
  CircleDot,
  ChevronRight,
  ChevronUp,
  Eye,
  EyeOff,
  Landmark,
  Layers3,
  LocateFixed,
  MapPin,
  Minus,
  Navigation,
  ParkingCircle,
  Plus,
  Search,
  Sparkles,
  TrainFront,
  Utensils,
  Wifi,
  X,
  type LucideIcon,
} from 'lucide-react';
import {
  type PointerEvent as ReactPointerEvent,
  type WheelEvent as ReactWheelEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  allStationNames,
  metroLines,
  type LabelPosition,
  type MetroLine,
  type MetroStation,
  type NetworkStatus,
  VIEWBOX,
} from './data/dmrcData';
import { estimateFare, stationExtras, type Facility } from './data/stationExtras';
import Hero from './components/Hero';

type Transform = { x: number; y: number; scale: number };
type Point = { x: number; y: number };
type TooltipState = { name: string; x: number; y: number } | null;
type RouteSegment = { from: string; to: string; lineId: string };
type StationRecord = MetroStation & { lines: MetroLine[] };

type FilterMode = 'all' | NetworkStatus;

const MIN_SCALE = 0.34;
const MAX_SCALE = 6;
const DEFAULT_TRANSFORM: Transform = { x: 0, y: 0, scale: 1 };

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

const normalize = (value: string) =>
  value
    .toLowerCase()
    .replace(/[–—-]/g, ' ')
    .replace(/[().,/]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

const statusLabel: Record<NetworkStatus, string> = {
  operational: 'Operational',
  'phase-iv': 'Phase IV',
  'phase-va': 'Phase V-A',
};

const facilityMeta: Record<Facility, { icon: LucideIcon; label: string }> = {
  parking: { icon: ParkingCircle, label: 'Parking' },
  atm: { icon: Landmark, label: 'ATM' },
  foodCourt: { icon: Utensils, label: 'Food court' },
  wheelchair: { icon: Accessibility, label: 'Wheelchair access' },
  busTerminal: { icon: Bus, label: 'Bus terminal' },
  wifi: { icon: Wifi, label: 'Wi-Fi' },
};

const roundedPath = (stations: MetroStation[], radius = 12) => {
  if (stations.length === 0) return '';
  if (stations.length === 1) return `M ${stations[0].x} ${stations[0].y}`;
  if (stations.length === 2) {
    return `M ${stations[0].x} ${stations[0].y} L ${stations[1].x} ${stations[1].y}`;
  }

  const points = stations.map(({ x, y }) => ({ x, y }));
  let d = `M ${points[0].x} ${points[0].y}`;

  for (let index = 1; index < points.length - 1; index += 1) {
    const previous = points[index - 1];
    const current = points[index];
    const next = points[index + 1];
    const previousDistance = Math.max(1, Math.hypot(current.x - previous.x, current.y - previous.y));
    const nextDistance = Math.max(1, Math.hypot(next.x - current.x, next.y - current.y));
    const localRadius = Math.min(radius, previousDistance / 2, nextDistance / 2);

    const entry = {
      x: current.x - ((current.x - previous.x) / previousDistance) * localRadius,
      y: current.y - ((current.y - previous.y) / previousDistance) * localRadius,
    };
    const exit = {
      x: current.x + ((next.x - current.x) / nextDistance) * localRadius,
      y: current.y + ((next.y - current.y) / nextDistance) * localRadius,
    };

    d += ` L ${entry.x.toFixed(2)} ${entry.y.toFixed(2)} Q ${current.x} ${current.y} ${exit.x.toFixed(2)} ${exit.y.toFixed(2)}`;
  }

  const final = points[points.length - 1];
  return `${d} L ${final.x} ${final.y}`;
};

const getLabelOffset = (position: LabelPosition, interchange: boolean) => {
  const amount = interchange ? 13 : 10;
  const diagonal = amount * 0.78;
  switch (position) {
    case 'top':
      return { dx: 0, dy: -amount, anchor: 'middle' as const };
    case 'bottom':
      return { dx: 0, dy: amount + 4, anchor: 'middle' as const };
    case 'left':
      return { dx: -amount, dy: 3, anchor: 'end' as const };
    case 'right':
      return { dx: amount, dy: 3, anchor: 'start' as const };
    case 'top-left':
      return { dx: -diagonal, dy: -diagonal, anchor: 'end' as const };
    case 'top-right':
      return { dx: diagonal, dy: -diagonal, anchor: 'start' as const };
    case 'bottom-left':
      return { dx: -diagonal, dy: diagonal + 4, anchor: 'end' as const };
    default:
      return { dx: diagonal, dy: diagonal + 4, anchor: 'start' as const };
  }
};

const stationRecords = (() => {
  const records = new Map<string, StationRecord>();
  metroLines.forEach((line) => {
    line.stations.forEach((station) => {
      const existing = records.get(station.name);
      if (existing) {
        existing.lines.push(line);
        existing.isInterchange = existing.isInterchange || existing.lines.length > 1;
      } else {
        records.set(station.name, { ...station, lines: [line] });
      }
    });
  });
  return records;
})();

const stations = Array.from(stationRecords.values());
const pathByLineId = Object.fromEntries(
  metroLines.map((line) => [line.id, roundedPath(line.stations)]),
) as Record<string, string>;

const buildGraph = () => {
  const neighbors = new Map<string, Map<string, string[]>>();
  const linesByStation = new Map<string, string[]>();

  metroLines.forEach((line) => {
    line.stations.forEach((station, index) => {
      const lineIds = linesByStation.get(station.name) ?? [];
      lineIds.push(line.id);
      linesByStation.set(station.name, lineIds);

      const lineNeighbors = neighbors.get(station.name) ?? new Map<string, string[]>();
      const adjacent = [line.stations[index - 1]?.name, line.stations[index + 1]?.name].filter(
        Boolean,
      ) as string[];
      lineNeighbors.set(line.id, adjacent);
      neighbors.set(station.name, lineNeighbors);
    });
  });

  return { neighbors, linesByStation };
};

const graph = buildGraph();

const findRoute = (start: string, end: string): RouteSegment[] => {
  if (start === end) return [];

  type QueueState = { station: string; lineId: string; cost: number };
  const queue: QueueState[] = [];
  const distance = new Map<string, number>();
  const previous = new Map<string, { key: string; segment?: RouteSegment }>();

  (graph.linesByStation.get(start) ?? []).forEach((lineId) => {
    const key = `${start}::${lineId}`;
    queue.push({ station: start, lineId, cost: 0 });
    distance.set(key, 0);
  });

  let destinationKey: string | null = null;

  while (queue.length > 0) {
    queue.sort((a, b) => a.cost - b.cost);
    const current = queue.shift()!;
    const currentKey = `${current.station}::${current.lineId}`;
    if (current.cost !== distance.get(currentKey)) continue;
    if (current.station === end) {
      destinationKey = currentKey;
      break;
    }

    const adjacent = graph.neighbors.get(current.station)?.get(current.lineId) ?? [];
    adjacent.forEach((nextStation) => {
      const nextKey = `${nextStation}::${current.lineId}`;
      const nextCost = current.cost + 1;
      if (nextCost < (distance.get(nextKey) ?? Number.POSITIVE_INFINITY)) {
        distance.set(nextKey, nextCost);
        previous.set(nextKey, {
          key: currentKey,
          segment: { from: current.station, to: nextStation, lineId: current.lineId },
        });
        queue.push({ station: nextStation, lineId: current.lineId, cost: nextCost });
      }
    });

    (graph.linesByStation.get(current.station) ?? [])
      .filter((lineId) => lineId !== current.lineId)
      .forEach((lineId) => {
        const nextKey = `${current.station}::${lineId}`;
        const line = metroLines.find((item) => item.id === lineId);
        const transferPenalty = line?.status === 'phase-va' ? 5.5 : line?.status === 'phase-iv' ? 4.8 : 4;
        const nextCost = current.cost + transferPenalty;
        if (nextCost < (distance.get(nextKey) ?? Number.POSITIVE_INFINITY)) {
          distance.set(nextKey, nextCost);
          previous.set(nextKey, { key: currentKey });
          queue.push({ station: current.station, lineId, cost: nextCost });
        }
      });
  }

  if (!destinationKey) return [];
  const route: RouteSegment[] = [];
  let cursor = destinationKey;
  while (previous.has(cursor)) {
    const step = previous.get(cursor)!;
    if (step.segment) route.push(step.segment);
    cursor = step.key;
  }
  return route.reverse();
};

function LoadingScreen() {
  return (
    <motion.div
      className="absolute inset-0 z-[100] grid place-items-center bg-[#f5f3ec]"
      initial={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.35 }}
    >
      <div className="w-[min(88vw,700px)]">
        <div className="mb-8 flex items-center justify-between">
          <div>
            <div className="shimmer mb-3 h-3 w-28 rounded-full" />
            <div className="shimmer h-8 w-72 rounded-xl" />
          </div>
          <div className="shimmer h-12 w-12 rounded-2xl" />
        </div>
        <div className="relative h-64 overflow-hidden rounded-[28px] border border-black/8 bg-black/[0.02] p-7">
          {[18, 34, 50, 66, 82].map((top, index) => (
            <div
              key={top}
              className="shimmer absolute h-1.5 rounded-full"
              style={{
                top: `${top}%`,
                left: `${7 + index * 2}%`,
                width: `${84 - index * 5}%`,
                transform: `rotate(${index % 2 === 0 ? -3 : 4}deg)`,
              }}
            />
          ))}
        </div>
        <p className="mt-5 text-center text-xs font-semibold uppercase tracking-[0.26em] text-black/35">
          Preparing fixed SVG network
        </p>
      </div>
    </motion.div>
  );
}

export default function App() {
  const shouldReduceMotion = useReducedMotion();
  const mapSectionRef = useRef<HTMLElement>(null);
  const mapRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const mapGroupRef = useRef<SVGGElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const transformRef = useRef<Transform>(DEFAULT_TRANSFORM);
  const pointersRef = useRef(new Map<number, Point>());
  const dragRef = useRef({ active: false, last: { x: 0, y: 0 }, velocity: { x: 0, y: 0 }, time: 0 });
  const pinchRef = useRef<null | { distance: number; midpoint: Point; transform: Transform }>(null);
  const inertiaRef = useRef<number | null>(null);
  const animationRef = useRef<number | null>(null);
  const wheelEndRef = useRef<number | null>(null);

  const zoomLabelRef = useRef(0);

  const [ready, setReady] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [legendOpen, setLegendOpen] = useState(false);
  const [zoomPercent, setZoomPercent] = useState(100);
  const [filterMode, setFilterMode] = useState<FilterMode>('all');
  const [visibleLines, setVisibleLines] = useState(() => new Set(metroLines.map((line) => line.id)));
  const [hoveredStation, setHoveredStation] = useState<string | null>(null);
  const [hoveredLineId, setHoveredLineId] = useState<string | null>(null);
  const [selectedStations, setSelectedStations] = useState<string[]>([]);
  const [tooltip, setTooltip] = useState<TooltipState>(null);
  const [stationInfoOpen, setStationInfoOpen] = useState(false);
  const [searchActiveIndex, setSearchActiveIndex] = useState(0);

  const applyTransform = useCallback((transform: Transform) => {
    transformRef.current = transform;
    mapGroupRef.current?.setAttribute(
      'transform',
      `translate(${transform.x.toFixed(2)} ${transform.y.toFixed(2)}) scale(${transform.scale.toFixed(4)})`,
    );
    const now = performance.now();
    if (now - zoomLabelRef.current > 90) {
      zoomLabelRef.current = now;
      setZoomPercent(Math.round(transform.scale * 100));
    }
  }, []);

  const fitMap = useCallback((animate = false) => {
    const rect = mapRef.current?.getBoundingClientRect();
    if (!rect) return;
    const isPortrait = rect.height > rect.width * 1.05;
    const scale = isPortrait
      ? clamp((rect.height / VIEWBOX.height) * 0.94, MIN_SCALE, 1.6)
      : clamp(Math.min(rect.width / VIEWBOX.width, rect.height / VIEWBOX.height) * 0.91, MIN_SCALE, 1.35);
    const target = {
      scale,
      x: (rect.width - VIEWBOX.width * scale) / 2,
      y: (rect.height - VIEWBOX.height * scale) / 2 + (isPortrait ? 0 : 16),
    };
    if (!animate) {
      applyTransform(target);
      return;
    }

    const start = transformRef.current;
    const startTime = performance.now();
    const duration = 420;
    const tick = (now: number) => {
      const progress = clamp((now - startTime) / duration, 0, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      applyTransform({
        x: start.x + (target.x - start.x) * eased,
        y: start.y + (target.y - start.y) * eased,
        scale: start.scale + (target.scale - start.scale) * eased,
      });
      if (progress < 1) animationRef.current = requestAnimationFrame(tick);
    };
    if (animationRef.current) cancelAnimationFrame(animationRef.current);
    animationRef.current = requestAnimationFrame(tick);
  }, [applyTransform]);

  useEffect(() => {
    const timer = window.setTimeout(() => setReady(true), 520);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    const observer = new ResizeObserver(() => fitMap(false));
    if (mapRef.current) observer.observe(mapRef.current);
    fitMap(false);
    return () => observer.disconnect();
  }, [fitMap]);

  useEffect(
    () => () => {
      if (inertiaRef.current) cancelAnimationFrame(inertiaRef.current);
      if (animationRef.current) cancelAnimationFrame(animationRef.current);
      if (wheelEndRef.current) window.clearTimeout(wheelEndRef.current);
    },
    [],
  );

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      const typing = target.tagName === 'INPUT' || target.tagName === 'TEXTAREA';

      if (event.key === 'Escape') {
        if (searchOpen) {
          setSearchOpen(false);
          (target as HTMLInputElement).blur?.();
          return;
        }
        if (legendOpen) {
          setLegendOpen(false);
          return;
        }
        if (stationInfoOpen) {
          setStationInfoOpen(false);
          return;
        }
        if (selectedStations.length > 0) {
          setSelectedStations([]);
          return;
        }
        return;
      }

      if (!typing && (event.key === '/' || (event.key.toLowerCase() === 'k' && (event.metaKey || event.ctrlKey)))) {
        event.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [searchOpen, legendOpen, stationInfoOpen, selectedStations]);

  const searchResults = useMemo(() => {
    const query = normalize(searchQuery);
    if (!query) return [];
    return allStationNames
      .map((name) => {
        const normalized = normalize(name);
        const score = normalized === query ? 0 : normalized.startsWith(query) ? 1 : normalized.includes(query) ? 2 : 3;
        return { name, score };
      })
      .filter(({ name, score }) => score < 3 || normalize(name).split(' ').some((word) => word.startsWith(query)))
      .sort((a, b) => a.score - b.score || a.name.localeCompare(b.name))
      .slice(0, 9)
      .map(({ name }) => name);
  }, [searchQuery]);

  const routeSegments = useMemo(() => {
    if (selectedStations.length !== 2) return [];
    return findRoute(selectedStations[0], selectedStations[1]);
  }, [selectedStations]);

  const routeLineSequence = useMemo(
    () =>
      routeSegments.reduce<string[]>((sequence, segment) => {
        if (sequence.at(-1) !== segment.lineId) sequence.push(segment.lineId);
        return sequence;
      }, []),
    [routeSegments],
  );

  const routeLineIds = useMemo(() => new Set(routeLineSequence), [routeLineSequence]);

  const routeFare = useMemo(
    () => (routeSegments.length > 0 ? estimateFare(routeSegments.length) : null),
    [routeSegments],
  );

  const focusedLineIds = useMemo(() => {
    if (hoveredLineId) return new Set([hoveredLineId]);
    if (hoveredStation) {
      return new Set(stationRecords.get(hoveredStation)?.lines.map((line) => line.id) ?? []);
    }
    if (selectedStations.length === 1) {
      return new Set(stationRecords.get(selectedStations[0])?.lines.map((line) => line.id) ?? []);
    }
    if (selectedStations.length === 2) return routeLineIds;
    return new Set<string>();
  }, [hoveredLineId, hoveredStation, routeLineIds, selectedStations]);

  const selectedRecord = selectedStations.length > 0 ? stationRecords.get(selectedStations.at(-1)!) : undefined;

  const animateTo = useCallback((target: Transform, duration = 430) => {
    const start = transformRef.current;
    const startTime = performance.now();
    const tick = (now: number) => {
      const progress = clamp((now - startTime) / duration, 0, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      applyTransform({
        x: start.x + (target.x - start.x) * eased,
        y: start.y + (target.y - start.y) * eased,
        scale: start.scale + (target.scale - start.scale) * eased,
      });
      if (progress < 1) animationRef.current = requestAnimationFrame(tick);
    };
    if (animationRef.current) cancelAnimationFrame(animationRef.current);
    animationRef.current = requestAnimationFrame(tick);
  }, [applyTransform]);

  const focusStation = useCallback((name: string, select = true) => {
    const station = stationRecords.get(name);
    const rect = mapRef.current?.getBoundingClientRect();
    if (!station || !rect) return;
    const scale = Math.max(2.2, transformRef.current.scale);
    animateTo({
      scale,
      x: rect.width / 2 - station.x * scale,
      y: rect.height / 2 - station.y * scale,
    });
    if (select) setSelectedStations([name]);
    setSearchQuery(name);
    setSearchOpen(false);
  }, [animateTo]);

  const focusBounds = useCallback((names: string[], padding = 120) => {
    const rect = mapRef.current?.getBoundingClientRect();
    if (!rect || names.length === 0) return;
    const points = names.map((name) => stationRecords.get(name)).filter(Boolean) as MetroStation[];
    if (points.length === 0) return;
    const minX = Math.min(...points.map((p) => p.x));
    const maxX = Math.max(...points.map((p) => p.x));
    const minY = Math.min(...points.map((p) => p.y));
    const maxY = Math.max(...points.map((p) => p.y));
    const spanX = Math.max(1, maxX - minX);
    const spanY = Math.max(1, maxY - minY);
    const scale = clamp(
      Math.min((rect.width - padding * 2) / spanX, (rect.height - padding * 2) / spanY),
      MIN_SCALE,
      2.6,
    );
    const midX = (minX + maxX) / 2;
    const midY = (minY + maxY) / 2;
    animateTo({
      scale,
      x: rect.width / 2 - midX * scale,
      y: rect.height / 2 - midY * scale,
    }, 520);
  }, [animateTo]);

  useEffect(() => {
    if (selectedStations.length !== 2 || routeSegments.length === 0) return;
    const names = Array.from(new Set(routeSegments.flatMap((segment) => [segment.from, segment.to])));
    focusBounds(names);
  }, [selectedStations, routeSegments, focusBounds]);

  const zoomAt = useCallback((clientX: number, clientY: number, nextScale: number) => {
    const rect = mapRef.current?.getBoundingClientRect();
    if (!rect) return;
    const current = transformRef.current;
    const scale = clamp(nextScale, MIN_SCALE, MAX_SCALE);
    const localX = clientX - rect.left;
    const localY = clientY - rect.top;
    const worldX = (localX - current.x) / current.scale;
    const worldY = (localY - current.y) / current.scale;
    applyTransform({
      scale,
      x: localX - worldX * scale,
      y: localY - worldY * scale,
    });
  }, [applyTransform]);

  const handleWheel = (event: ReactWheelEvent<HTMLDivElement>) => {
    event.preventDefault();
    const factor = Math.exp(-event.deltaY * 0.00135);
    zoomAt(event.clientX, event.clientY, transformRef.current.scale * factor);
  };

  const updateSpotlight = (clientX: number, clientY: number) => {
    const rect = mapRef.current?.getBoundingClientRect();
    if (!rect || !overlayRef.current) return;
    overlayRef.current.style.setProperty('--spot-x', `${clientX - rect.left}px`);
    overlayRef.current.style.setProperty('--spot-y', `${clientY - rect.top}px`);
    overlayRef.current.style.opacity = '1';
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement).closest('button, input, a')) return;
    if (inertiaRef.current) cancelAnimationFrame(inertiaRef.current);
    if (animationRef.current) cancelAnimationFrame(animationRef.current);
    event.currentTarget.setPointerCapture(event.pointerId);
    pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const points = Array.from(pointersRef.current.values());

    if (points.length === 1) {
      dragRef.current = {
        active: true,
        last: { x: event.clientX, y: event.clientY },
        velocity: { x: 0, y: 0 },
        time: performance.now(),
      };
      pinchRef.current = null;
    } else if (points.length === 2) {
      const [first, second] = points;
      pinchRef.current = {
        distance: Math.max(1, Math.hypot(second.x - first.x, second.y - first.y)),
        midpoint: { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 },
        transform: { ...transformRef.current },
      };
      dragRef.current.active = false;
    }
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    updateSpotlight(event.clientX, event.clientY);
    if (!pointersRef.current.has(event.pointerId)) return;
    pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const points = Array.from(pointersRef.current.values());
    const rect = mapRef.current?.getBoundingClientRect();

    if (points.length === 2 && pinchRef.current && rect) {
      const [first, second] = points;
      const distance = Math.max(1, Math.hypot(second.x - first.x, second.y - first.y));
      const midpoint = { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 };
      const start = pinchRef.current;
      const scale = clamp(start.transform.scale * (distance / start.distance), MIN_SCALE, MAX_SCALE);
      const localStartX = start.midpoint.x - rect.left;
      const localStartY = start.midpoint.y - rect.top;
      const worldX = (localStartX - start.transform.x) / start.transform.scale;
      const worldY = (localStartY - start.transform.y) / start.transform.scale;
      applyTransform({
        scale,
        x: midpoint.x - rect.left - worldX * scale,
        y: midpoint.y - rect.top - worldY * scale,
      });
      return;
    }

    if (points.length === 1 && dragRef.current.active) {
      const now = performance.now();
      const deltaTime = Math.max(8, now - dragRef.current.time);
      const deltaX = event.clientX - dragRef.current.last.x;
      const deltaY = event.clientY - dragRef.current.last.y;
      dragRef.current.velocity = { x: deltaX / deltaTime, y: deltaY / deltaTime };
      dragRef.current.last = { x: event.clientX, y: event.clientY };
      dragRef.current.time = now;
      const current = transformRef.current;
      applyTransform({ ...current, x: current.x + deltaX, y: current.y + deltaY });
    }
  };

  const startInertia = () => {
    if (shouldReduceMotion) return;
    let velocityX = dragRef.current.velocity.x;
    let velocityY = dragRef.current.velocity.y;
    if (Math.hypot(velocityX, velocityY) < 0.05) return;

    let previous = performance.now();
    const tick = (now: number) => {
      const delta = Math.min(28, now - previous);
      previous = now;
      velocityX *= 0.91;
      velocityY *= 0.91;
      const current = transformRef.current;
      applyTransform({
        ...current,
        x: current.x + velocityX * delta,
        y: current.y + velocityY * delta,
      });
      if (Math.hypot(velocityX, velocityY) > 0.025) {
        inertiaRef.current = requestAnimationFrame(tick);
      }
    };
    inertiaRef.current = requestAnimationFrame(tick);
  };

  const endPointer = (event: ReactPointerEvent<HTMLDivElement>) => {
    pointersRef.current.delete(event.pointerId);
    if (pointersRef.current.size === 0) {
      dragRef.current.active = false;
      pinchRef.current = null;
      startInertia();
    } else if (pointersRef.current.size === 1) {
      const [remaining] = Array.from(pointersRef.current.values());
      dragRef.current = {
        active: true,
        last: remaining,
        velocity: { x: 0, y: 0 },
        time: performance.now(),
      };
      pinchRef.current = null;
    }
  };

  const selectStation = (name: string) => {
    if (window.innerWidth < 1024) setLegendOpen(false);
    setStationInfoOpen(false);
    setSelectedStations((current) => {
      if (current.length === 0) return [name];
      if (current.length === 1) {
        if (current[0] === name) return [];
        return [current[0], name];
      }
      if (current.includes(name)) return [name];
      return [current[1], name];
    });
  };

  const setPhaseVisibility = (mode: FilterMode) => {
    setFilterMode(mode);
    setVisibleLines(
      new Set(
        metroLines
          .filter((line) => mode === 'all' || line.status === mode)
          .map((line) => line.id),
      ),
    );
  };

  const toggleLine = (lineId: string) => {
    setVisibleLines((current) => {
      const next = new Set(current);
      if (next.has(lineId)) next.delete(lineId);
      else next.add(lineId);
      return next;
    });
    setFilterMode('all');
  };

  const selectedRouteUsesFuture = routeLineSequence.some((lineId) => {
    const line = metroLines.find((item) => item.id === lineId);
    return line?.status !== 'operational';
  });

  return (
    <>
      <Hero onExplore={() => mapSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })} />
      <main
        ref={mapSectionRef}
        className="map-page map-section relative w-full overflow-hidden bg-[#eeece4] p-3 text-[#1c1914] md:p-5"
      >
      <AnimatePresence>{!ready && <LoadingScreen />}</AnimatePresence>

      <div className="relative h-full w-full overflow-hidden rounded-[28px] border border-black/[0.08] shadow-[0_20px_60px_rgba(35,30,20,0.12)]">
      <div
        ref={mapRef}
        className="map-surface map-cursor-grab absolute inset-0 touch-none select-none overflow-hidden"
        onWheel={handleWheel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={endPointer}
        onPointerCancel={endPointer}
        onPointerLeave={(event) => {
          if (overlayRef.current) overlayRef.current.style.opacity = '0';
          if (pointersRef.current.has(event.pointerId)) endPointer(event);
        }}
        onClick={() => {
          setHoveredStation(null);
          setHoveredLineId(null);
          setTooltip(null);
        }}
      >
        <div ref={overlayRef} className="cursor-spotlight pointer-events-none absolute inset-0 z-[1] opacity-0" />

        <svg className="absolute inset-0 z-[2] h-full w-full" aria-label="Interactive Delhi Metro network map">
          <defs>
            <linearGradient id="yamuna" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#0ea5e9" stopOpacity="0.1" />
              <stop offset="1" stopColor="#38bdf8" stopOpacity="0.02" />
            </linearGradient>
          </defs>

          <g ref={mapGroupRef}>
            <path
              d="M 1000 -80 C 1080 120 990 280 1052 445 C 1125 630 1055 790 1185 1120"
              fill="none"
              stroke="url(#yamuna)"
              strokeWidth="50"
              strokeLinecap="round"
            />
            <text x="1040" y="180" transform="rotate(65 1040 180)" className="river-label">
              YAMUNA
            </text>

            {metroLines.map((line, index) => {
              const visible = visibleLines.has(line.id);
              const focused = focusedLineIds.size === 0 || focusedLineIds.has(line.id);
              const opacity = visible ? (focused ? 1 : 0.2) : 0;
              const status = line.status ?? 'operational';
              const dash = line.dash;
              const routeActive = routeLineIds.has(line.id);

              return (
                <g key={line.id} className="transition-opacity duration-200" style={{ opacity }}>
                  {routeActive && (
                    <path
                      d={pathByLineId[line.id]}
                      fill="none"
                      stroke={line.color}
                      strokeWidth={7}
                      strokeOpacity={0.16}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      vectorEffect="non-scaling-stroke"
                    />
                  )}
                  <motion.path
                    d={pathByLineId[line.id]}
                    fill="none"
                    stroke={line.color}
                    strokeWidth={routeActive ? 4 : status === 'phase-va' ? 3.4 : 3}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeDasharray={dash}
                    vectorEffect="non-scaling-stroke"
                    initial={shouldReduceMotion ? false : { pathLength: 0, opacity: 0 }}
                    animate={{ pathLength: 1, opacity: 1 }}
                    transition={{
                      pathLength: { duration: 0.9, delay: index * 0.035, ease: [0.22, 1, 0.36, 1] },
                      opacity: { duration: 0.2 },
                    }}
                  />
                  {visible && (
                    <path
                      d={pathByLineId[line.id]}
                      fill="none"
                      stroke="transparent"
                      strokeWidth={16}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="cursor-pointer"
                      onPointerEnter={() => setHoveredLineId(line.id)}
                      onPointerLeave={() => setHoveredLineId((current) => (current === line.id ? null : current))}
                    />
                  )}
                </g>
              );
            })}

            {routeSegments.map((segment, index) => {
              const from = stationRecords.get(segment.from);
              const to = stationRecords.get(segment.to);
              const line = metroLines.find((item) => item.id === segment.lineId);
              if (!from || !to || !line) return null;
              return (
                <motion.line
                  key={`${segment.from}-${segment.to}-${segment.lineId}-${index}`}
                  x1={from.x}
                  y1={from.y}
                  x2={to.x}
                  y2={to.y}
                  stroke="#1c1914"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  vectorEffect="non-scaling-stroke"
                  initial={{ pathLength: 0, opacity: 0 }}
                  animate={{ pathLength: 1, opacity: 0.96 }}
                  transition={{ duration: 0.2, delay: index * 0.045, ease: 'easeOut' }}
                  className="route-trace"
                />
              );
            })}

            {stations.map((station, index) => {
              const lineIds = station.lines.map((line) => line.id);
              const visible = lineIds.some((lineId) => visibleLines.has(lineId));
              const focused = focusedLineIds.size === 0 || lineIds.some((lineId) => focusedLineIds.has(lineId));
              const hovered = hoveredStation === station.name;
              const selected = selectedStations.includes(station.name);
              const interchange = station.isInterchange || station.lines.length > 1;
              const offset = getLabelOffset(station.labelPosition, interchange);
              const primary = station.lines.find((line) => visibleLines.has(line.id)) ?? station.lines[0];
              const stationOpacity = visible ? (focused ? 1 : 0.28) : 0;

              return (
                <g
                  key={station.name}
                  className="station-enter"
                  style={{
                    opacity: stationOpacity,
                    animationDelay: `${Math.min(760, 140 + index * 4)}ms`,
                    pointerEvents: visible ? 'auto' : 'none',
                  }}
                >
                  {(hovered || selected) && (
                    <circle cx={station.x} cy={station.y} r="12" fill={primary.color} opacity="0.14" />
                  )}

                  {interchange ? (
                    <>
                      <circle
                        cx={station.x}
                        cy={station.y}
                        r={selected || hovered ? 6.6 : 5.6}
                        fill="#f5f3ec"
                        stroke="#1c1914"
                        strokeWidth="1.6"
                        vectorEffect="non-scaling-stroke"
                      />
                      <circle
                        cx={station.x}
                        cy={station.y}
                        r={selected || hovered ? 3.2 : 2.5}
                        fill={primary.color}
                        stroke={primary.color}
                        strokeWidth="1.2"
                        vectorEffect="non-scaling-stroke"
                      />
                    </>
                  ) : (
                    <circle
                      cx={station.x}
                      cy={station.y}
                      r={selected || hovered ? 4.4 : 3}
                      fill="#f5f3ec"
                      stroke={selected || hovered ? '#1c1914' : primary.color}
                      strokeWidth={selected || hovered ? 1.8 : 1.5}
                      vectorEffect="non-scaling-stroke"
                    />
                  )}

                  <circle
                    cx={station.x}
                    cy={station.y}
                    r="13"
                    fill="transparent"
                    className="cursor-pointer"
                    onPointerDown={(event) => event.stopPropagation()}
                    onPointerEnter={(event) => {
                      const rect = mapRef.current?.getBoundingClientRect();
                      setHoveredStation(station.name);
                      if (rect) {
                        setTooltip({ name: station.name, x: event.clientX - rect.left, y: event.clientY - rect.top });
                      }
                    }}
                    onPointerMove={(event) => {
                      const rect = mapRef.current?.getBoundingClientRect();
                      if (rect) {
                        setTooltip({ name: station.name, x: event.clientX - rect.left, y: event.clientY - rect.top });
                      }
                    }}
                    onPointerLeave={() => {
                      setHoveredStation(null);
                      setTooltip(null);
                    }}
                    onClick={(event) => {
                      event.stopPropagation();
                      selectStation(station.name);
                    }}
                  />

                  <text
                    x={station.x + offset.dx}
                    y={station.y + offset.dy}
                    textAnchor={offset.anchor}
                    dominantBaseline="middle"
                    className={`station-label ${interchange ? 'station-label--interchange' : ''} ${hovered || selected ? 'station-label--active' : ''}`}
                  >
                    {station.name}
                  </text>
                </g>
              );
            })}
          </g>
        </svg>

        <header className="pointer-events-none absolute inset-x-0 top-0 z-30 flex items-start justify-between gap-3 p-3 md:p-5">
          <div className="pointer-events-auto flex min-w-0 flex-col gap-2">
            <div className="flex min-w-0 items-center gap-3">
              <div className="chrome-panel flex h-11 items-center gap-3 rounded-2xl px-3.5 md:h-12 md:px-4">
                <div className="grid h-7 w-7 place-items-center rounded-full border border-red-500/25 bg-red-500/10 text-red-600">
                  <TrainFront size={15} />
                </div>
                <div className="hidden sm:block">
                  <p className="text-[9px] font-bold uppercase tracking-[0.28em] text-black/40">DMRC</p>
                  <h1 className="text-sm font-semibold tracking-tight text-[#1c1914] md:text-[15px]">Network Atlas</h1>
                </div>
              </div>

              <div className="chrome-panel relative w-[min(58vw,420px)] rounded-2xl">
                <div className="flex h-11 items-center gap-2 px-3 md:h-12 md:px-4">
                  <Search size={16} className="shrink-0 text-black/35" />
                  <input
                    ref={searchInputRef}
                    value={searchQuery}
                    onChange={(event) => {
                      setSearchQuery(event.target.value);
                      setSearchOpen(true);
                      setSearchActiveIndex(0);
                    }}
                    onFocus={() => setSearchOpen(true)}
                    onKeyDown={(event) => {
                      if (event.key === 'ArrowDown') {
                        event.preventDefault();
                        setSearchActiveIndex((index) => Math.min(index + 1, searchResults.length - 1));
                      } else if (event.key === 'ArrowUp') {
                        event.preventDefault();
                        setSearchActiveIndex((index) => Math.max(index - 1, 0));
                      } else if (event.key === 'Enter') {
                        const target = searchResults[searchActiveIndex] ?? searchResults[0];
                        if (target) focusStation(target);
                      } else if (event.key === 'Escape') {
                        setSearchOpen(false);
                      }
                    }}
                    placeholder="Search stations, interchanges, airport…"
                    className="min-w-0 flex-1 bg-transparent text-sm text-[#1c1914] outline-none placeholder:text-black/35"
                  />
                  {searchQuery ? (
                    <button
                      className="rounded-lg p-1 text-black/35 transition hover:bg-black/5 hover:text-[#1c1914]"
                      onClick={() => {
                        setSearchQuery('');
                        setSearchOpen(false);
                      }}
                      aria-label="Clear search"
                    >
                      <X size={16} />
                    </button>
                  ) : (
                    <kbd className="hidden shrink-0 rounded-md border border-black/10 bg-black/[0.03] px-1.5 py-0.5 text-[10px] font-semibold text-black/35 sm:block">
                      /
                    </kbd>
                  )}
                </div>

                <AnimatePresence>
                  {searchOpen && searchQuery && searchResults.length > 0 && (
                    <motion.div
                      initial={{ opacity: 0, y: -6 }}
                      animate={{ opacity: 1, y: 6 }}
                      exit={{ opacity: 0, y: -6 }}
                      className="absolute inset-x-0 top-full overflow-hidden rounded-2xl border border-black/10 bg-white/95 p-1.5 shadow-2xl backdrop-blur-2xl"
                    >
                      {searchResults.map((name, index) => {
                        const record = stationRecords.get(name)!;
                        const active = index === searchActiveIndex;
                        return (
                          <button
                            key={name}
                            onMouseEnter={() => setSearchActiveIndex(index)}
                            className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition ${
                              active ? 'bg-black/[0.05]' : 'hover:bg-black/[0.04]'
                            }`}
                            onClick={() => focusStation(name)}
                          >
                            <span className="min-w-0 truncate text-sm font-medium text-[#1c1914]">{name}</span>
                            <span className="flex shrink-0 gap-1">
                              {record.lines.slice(0, 4).map((line) => (
                                <span key={line.id} className="h-2 w-2 rounded-full" style={{ background: line.color }} />
                              ))}
                            </span>
                          </button>
                        );
                      })}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>

            <div className="chrome-panel pointer-events-auto hidden max-w-[min(78vw,620px)] items-center gap-2.5 overflow-x-auto rounded-full px-4 py-2 custom-scrollbar sm:flex">
              {metroLines.map((line) => {
                const visible = visibleLines.has(line.id);
                return (
                  <button
                    key={line.id}
                    onClick={() => toggleLine(line.id)}
                    className={`flex shrink-0 items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.08em] transition ${
                      visible ? 'text-black/55' : 'text-black/25'
                    }`}
                  >
                    <span className="h-[3px] w-4 rounded-full" style={{ background: line.color, opacity: visible ? 1 : 0.4 }} />
                    {line.shortName}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pointer-events-auto flex items-center gap-2">
            <div className="chrome-panel flex h-11 items-center gap-0.5 rounded-full px-1.5 md:h-12">
              <button
                className="map-control"
                onClick={() => {
                  const rect = mapRef.current?.getBoundingClientRect();
                  if (rect) zoomAt(rect.left + rect.width / 2, rect.top + rect.height / 2, transformRef.current.scale / 1.3);
                }}
                aria-label="Zoom out"
              >
                <Minus size={16} />
              </button>
              <span className="w-10 text-center text-[11px] font-semibold tabular-nums text-black/55">{zoomPercent}%</span>
              <button
                className="map-control"
                onClick={() => {
                  const rect = mapRef.current?.getBoundingClientRect();
                  if (rect) zoomAt(rect.left + rect.width / 2, rect.top + rect.height / 2, transformRef.current.scale * 1.3);
                }}
                aria-label="Zoom in"
              >
                <Plus size={16} />
              </button>
              <span className="mx-1 h-5 w-px bg-black/10" />
              <button className="map-control" onClick={() => fitMap(true)} aria-label="Reset view">
                <LocateFixed size={16} />
              </button>
            </div>
            <button
              className="chrome-panel grid h-11 w-11 place-items-center rounded-full text-black/55 transition hover:text-[#1c1914] md:h-12 md:w-12"
              onClick={() => setLegendOpen((open) => !open)}
              aria-label="Toggle layers panel"
            >
              <Layers3 size={17} />
            </button>
          </div>
        </header>

        <AnimatePresence>
          {tooltip && hoveredStation && (
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 4 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96 }}
              transition={{ duration: 0.12 }}
              className="pointer-events-none absolute z-50 min-w-52 rounded-2xl border border-black/10 bg-white/95 p-3 shadow-2xl backdrop-blur-xl"
              style={{
                left: Math.min(tooltip.x + 16, (mapRef.current?.clientWidth ?? 900) - 235),
                top: Math.max(76, tooltip.y - 18),
              }}
            >
              <p className="mb-2 text-sm font-semibold text-[#1c1914]">{tooltip.name}</p>
              <div className="flex flex-wrap gap-1.5">
                {stationRecords.get(tooltip.name)?.lines.map((line) => (
                  <span key={line.id} className="inline-flex items-center gap-1.5 rounded-full border border-black/8 bg-black/[0.03] px-2 py-1 text-[10px] text-black/60">
                    <span className="h-1.5 w-1.5 rounded-full" style={{ background: line.color }} />
                    {line.shortName}
                  </span>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {legendOpen && (
            <motion.aside
              initial={{ opacity: 0, x: 28 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 28 }}
              transition={{ type: 'spring', stiffness: 380, damping: 32 }}
              className="chrome-panel pointer-events-auto absolute bottom-4 right-4 z-30 flex h-[min(72vh,640px)] w-[calc(100%-2rem)] flex-col overflow-hidden rounded-[26px] sm:w-[340px] lg:bottom-4 lg:top-24 lg:h-auto lg:w-[330px] xl:w-[360px]"
            >
              <div className="border-b border-black/8 p-4">
                <div className="mb-4 flex items-center justify-between">
                  <div>
                    <p className="text-[9px] font-bold uppercase tracking-[0.28em] text-black/35">Network layers</p>
                    <h2 className="mt-1 text-lg font-semibold tracking-tight text-[#1c1914]">Lines & expansion</h2>
                  </div>
                  <button onClick={() => setLegendOpen(false)} className="rounded-xl p-2 text-black/35 transition hover:bg-black/5 hover:text-[#1c1914]">
                    <X size={17} />
                  </button>
                </div>

                <div className="grid grid-cols-4 gap-1 rounded-xl bg-black/[0.04] p-1">
                  {([
                    ['all', 'All'],
                    ['operational', 'Live'],
                    ['phase-iv', 'IV'],
                    ['phase-va', 'V-A'],
                  ] as Array<[FilterMode, string]>).map(([mode, label]) => (
                    <button
                      key={mode}
                      onClick={() => setPhaseVisibility(mode)}
                      className={`rounded-lg px-2 py-2 text-[11px] font-semibold transition ${
                        filterMode === mode ? 'bg-white text-[#1c1914] shadow-sm' : 'text-black/40 hover:text-black/65'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto p-3 custom-scrollbar">
                {(['operational', 'phase-iv', 'phase-va'] as NetworkStatus[]).map((status) => {
                  const lines = metroLines.filter((line) => (line.status ?? 'operational') === status);
                  return (
                    <section key={status} className="mb-4 last:mb-0">
                      <div className="mb-2 flex items-center justify-between px-1">
                        <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-black/35">{statusLabel[status]}</p>
                        <span className="text-[10px] text-black/30">{lines.length} corridors</span>
                      </div>
                      <div className="space-y-1">
                        {lines.map((line) => {
                          const visible = visibleLines.has(line.id);
                          return (
                            <button
                              key={line.id}
                              onClick={() => toggleLine(line.id)}
                              className={`group flex w-full items-start gap-3 rounded-xl px-2.5 py-2.5 text-left transition ${
                                visible ? 'bg-black/[0.025] hover:bg-black/[0.05]' : 'opacity-45 hover:opacity-70'
                              }`}
                            >
                              <span className="mt-1.5 h-1.5 w-8 shrink-0 rounded-full" style={{ background: line.color }} />
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-xs font-semibold text-black/75">{line.shortName}</span>
                                <span className="mt-0.5 block truncate text-[10px] text-black/40">{line.description ?? line.name}</span>
                              </span>
                              {visible ? <Eye size={14} className="mt-0.5 text-black/35" /> : <EyeOff size={14} className="mt-0.5 text-black/25" />}
                            </button>
                          );
                        })}
                      </div>
                    </section>
                  );
                })}
              </div>

              <div className="border-t border-black/8 p-4">
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl bg-black/[0.03] p-2.5">
                    <p className="text-base font-semibold text-[#1c1914]">{stations.length}</p>
                    <p className="text-[9px] uppercase tracking-[0.15em] text-black/35">Nodes</p>
                  </div>
                  <div className="rounded-xl bg-black/[0.03] p-2.5">
                    <p className="text-base font-semibold text-[#1c1914]">{metroLines.length}</p>
                    <p className="text-[9px] uppercase tracking-[0.15em] text-black/35">Layers</p>
                  </div>
                  <div className="rounded-xl bg-red-500/[0.06] p-2.5">
                    <p className="text-base font-semibold text-red-600">3</p>
                    <p className="text-[9px] uppercase tracking-[0.15em] text-red-600/50">V-A</p>
                  </div>
                </div>
              </div>
            </motion.aside>
          )}
        </AnimatePresence>

        <div
          className="chrome-panel pointer-events-auto absolute bottom-4 left-1/2 z-40 flex max-w-[min(92vw,640px)] -translate-x-1/2 items-center gap-2.5 rounded-full px-4 py-2.5 md:bottom-5"
        >
          {!selectedRecord ? (
            <>
              <CircleDot size={15} className="shrink-0 text-black/35" />
              <span className="text-xs font-semibold text-[#1c1914]">Select your first station</span>
              <span className="hidden shrink-0 whitespace-nowrap text-[11px] text-black/40 sm:inline">
                — click any station, or search above
              </span>
            </>
          ) : selectedStations.length === 2 ? (
                <>
                  <span className="flex min-w-0 items-center gap-1.5 truncate text-xs font-semibold text-[#1c1914]">
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
                    <span className="truncate">{selectedStations[0]}</span>
                  </span>
                  <button
                    onClick={() => setSelectedStations([selectedStations[1], selectedStations[0]])}
                    className="shrink-0 rounded-full p-1 text-black/30 transition hover:bg-black/[0.06] hover:text-[#1c1914]"
                    aria-label="Swap stations"
                  >
                    <ArrowLeftRight size={13} />
                  </button>
                  <span className="flex min-w-0 items-center gap-1.5 truncate text-xs font-semibold text-[#1c1914]">
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-red-500" />
                    <span className="truncate">{selectedStations[1]}</span>
                  </span>
                  <span className="mx-0.5 h-4 w-px shrink-0 bg-black/10" />
                  <span className="shrink-0 whitespace-nowrap text-[11px] text-black/45">{routeSegments.length} stops</span>
                  {routeFare !== null && (
                    <span className="shrink-0 whitespace-nowrap text-[11px] font-semibold text-black/55" title="Approximate fare, not official DMRC pricing">
                      ≈ ₹{routeFare}
                    </span>
                  )}
                  {selectedRouteUsesFuture && (
                    <span className="hidden shrink-0 items-center gap-1 whitespace-nowrap text-[10px] text-amber-600 sm:flex">
                      <Sparkles size={11} /> planned corridor
                    </span>
                  )}
                  <button
                    onClick={() => setSelectedStations([])}
                    className="ml-0.5 shrink-0 rounded-full bg-black/[0.04] px-2.5 py-1 text-[11px] font-semibold text-black/55 transition hover:bg-black/[0.08]"
                  >
                    Clear
                  </button>
                </>
              ) : (
                <>
                  <MapPin size={15} className="shrink-0 text-red-600" />
                  <span className="min-w-0 truncate text-xs font-semibold text-[#1c1914]">{selectedRecord.name}</span>
                  <span className="hidden shrink-0 items-center gap-1 sm:flex">
                    {selectedRecord.lines.slice(0, 5).map((line) => (
                      <span key={line.id} className="h-1.5 w-1.5 rounded-full" style={{ background: line.color }} />
                    ))}
                  </span>
                  <span className="hidden shrink-0 whitespace-nowrap text-[11px] text-black/40 sm:inline">select a destination</span>
                  {stationExtras[selectedRecord.name] && (
                    <button
                      onClick={() => setStationInfoOpen((open) => !open)}
                      className="ml-0.5 shrink-0 rounded-full p-1.5 text-black/45 transition hover:bg-black/[0.06] hover:text-[#1c1914]"
                      aria-label={stationInfoOpen ? 'Hide station info' : 'Show station info'}
                    >
                      {stationInfoOpen ? <ChevronDown size={13} /> : <ChevronUp size={13} />}
                    </button>
                  )}
                  <button
                    onClick={() => focusStation(selectedRecord.name, false)}
                    className="ml-0.5 shrink-0 rounded-full p-1.5 text-black/45 transition hover:bg-black/[0.06] hover:text-[#1c1914]"
                    aria-label="Focus station"
                  >
                    <Navigation size={13} />
                  </button>
                  <button
                    onClick={() => setSelectedStations([])}
                    className="shrink-0 rounded-full bg-black/[0.04] px-2.5 py-1 text-[11px] font-semibold text-black/55 transition hover:bg-black/[0.08]"
                  >
                    Clear
                  </button>
                </>
              )}
        </div>

        <AnimatePresence>
          {selectedRecord && stationInfoOpen && stationExtras[selectedRecord.name] && (
            <motion.div
              initial={{ opacity: 0, y: 10, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.98 }}
              transition={{ type: 'spring', stiffness: 380, damping: 32 }}
              className="chrome-panel pointer-events-auto absolute bottom-[76px] left-1/2 z-40 w-[min(90vw,340px)] -translate-x-1/2 rounded-2xl p-4 md:bottom-[84px]"
            >
              <p className="flex items-center gap-1.5 text-[9px] font-bold uppercase tracking-[0.22em] text-black/35">
                <MapPin size={11} /> Nearby
              </p>
              <p className="mt-1 text-xs font-medium text-black/70">{stationExtras[selectedRecord.name].landmark}</p>
              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
                <span className="text-[11px] text-black/55">{stationExtras[selectedRecord.name].gates} gates</span>
                {stationExtras[selectedRecord.name].facilities.map((facility) => {
                  const meta = facilityMeta[facility];
                  const Icon = meta.icon;
                  return (
                    <span key={facility} className="flex items-center gap-1.5 text-[11px] text-black/55">
                      <Icon size={13} className="text-black/40" />
                      {meta.label}
                    </span>
                  );
                })}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <div
          className={`chrome-pill pointer-events-none absolute bottom-4 left-4 z-20 hidden items-center gap-2 rounded-full px-3.5 py-2 text-[9px] font-semibold uppercase tracking-[0.16em] md:bottom-5 md:left-5 md:flex`}
        >
          <span>Drag to pan</span>
          <span className="h-1 w-1 rounded-full bg-white/30" />
          <span>Scroll to zoom</span>
          <span className="h-1 w-1 rounded-full bg-white/30" />
          <span>Click two stations</span>
        </div>

        <div
          className={`chrome-pill pointer-events-none absolute bottom-4 z-20 hidden items-center gap-2 rounded-full px-3.5 py-2 text-[9px] font-semibold uppercase tracking-[0.16em] md:bottom-5 md:flex ${
            legendOpen ? 'right-4 lg:right-[350px] xl:right-[380px]' : 'right-4 md:right-5'
          }`}
        >
          <span>{stations.length} nodes</span>
          <span className="h-1 w-1 rounded-full bg-white/30" />
          <span>{metroLines.length} lines</span>
          <span className="h-1 w-1 rounded-full bg-white/30" />
          <span>3 in planning</span>
        </div>
      </div>
      </div>
      </main>
    </>
  );
}
