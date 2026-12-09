import { motion, useReducedMotion } from 'framer-motion';
import { ArrowDown, TrainFront } from 'lucide-react';
import { useRef, type PointerEvent as ReactPointerEvent } from 'react';
import { metroLines, allStationNames } from '../data/dmrcData';

const decorativeLines = [
  { color: '#f59e0b', d: 'M -50 620 C 250 560, 420 700, 720 560 S 1180 520, 1650 610', delay: 0 },
  { color: '#e11d48', d: 'M -50 180 C 300 120, 500 260, 820 190 S 1300 90, 1650 210', delay: 0.6 },
  { color: '#2563eb', d: 'M -50 420 C 320 480, 560 340, 880 410 S 1350 470, 1650 380', delay: 1.2 },
  { color: '#16a34a', d: 'M -50 760 C 280 700, 480 820, 760 740 S 1200 660, 1650 760', delay: 1.8 },
  { color: '#7c3aed', d: 'M -50 300 C 260 380, 540 220, 900 300 S 1400 360, 1650 280', delay: 2.4 },
  { color: '#db2777', d: 'M -50 520 C 300 440, 620 560, 980 480 S 1420 400, 1650 500', delay: 3 },
];

const stats: Array<[string, string]> = [
  [String(allStationNames.length), 'Stations'],
  [String(metroLines.length), 'Lines'],
  ['3', 'In planning'],
];

interface HeroProps {
  onExplore: () => void;
}

export default function Hero({ onExplore }: HeroProps) {
  const shouldReduceMotion = useReducedMotion();
  const spotlightRef = useRef<HTMLDivElement>(null);

  const handlePointerMove = (event: ReactPointerEvent<HTMLElement>) => {
    if (!spotlightRef.current) return;
    const rect = event.currentTarget.getBoundingClientRect();
    spotlightRef.current.style.setProperty('--spot-x', `${event.clientX - rect.left}px`);
    spotlightRef.current.style.setProperty('--spot-y', `${event.clientY - rect.top}px`);
  };

  return (
    <section
      className="hero-section hero-grid relative flex h-screen w-full flex-col overflow-hidden text-white"
      onPointerMove={shouldReduceMotion ? undefined : handlePointerMove}
    >
      <div ref={spotlightRef} className="hero-spotlight pointer-events-none absolute inset-0 z-0" />
      <svg
        className="pointer-events-none absolute inset-0 h-full w-full opacity-70"
        viewBox="0 0 1600 900"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      >
        {decorativeLines.map((line, index) => (
          <path
            key={index}
            d={line.d}
            fill="none"
            stroke={line.color}
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeOpacity="0.4"
            strokeDasharray="10 14"
            className={shouldReduceMotion ? undefined : 'hero-line'}
            style={{ animationDelay: `${line.delay}s` }}
          />
        ))}
        {[
          [220, 160], [1380, 210], [760, 120], [180, 700], [1450, 650], [960, 780], [560, 500],
        ].map(([cx, cy], index) => (
          <circle
            key={index}
            cx={cx}
            cy={cy}
            r="3"
            fill="#7dd3fc"
            className={shouldReduceMotion ? undefined : 'hero-glow'}
            style={{ animationDelay: `${index * 0.5}s` }}
          />
        ))}
      </svg>

      <header className="relative z-10 flex items-center gap-3 p-5 md:p-8">
        <div className="grid h-9 w-9 place-items-center rounded-full border border-red-400/40 bg-red-500/10 text-red-300">
          <TrainFront size={17} />
        </div>
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.32em] text-sky-300/70">DMRC</p>
          <p className="text-sm font-semibold tracking-tight text-white">Network Atlas</p>
        </div>
      </header>

      <div className="relative z-10 flex flex-1 flex-col items-center justify-center px-6 text-center">
        <motion.p
          initial={shouldReduceMotion ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
          className="mb-4 text-[11px] font-bold uppercase tracking-[0.4em] text-sky-300/70"
        >
          Delhi Metro · Interactive Network Atlas
        </motion.p>
        <motion.h1
          initial={shouldReduceMotion ? false : { opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
          className="max-w-3xl text-4xl font-bold tracking-tight text-white sm:text-5xl md:text-6xl"
        >
          Delhi, mapped end to end.
        </motion.h1>
        <motion.p
          initial={shouldReduceMotion ? false : { opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, delay: 0.2, ease: [0.22, 1, 0.36, 1] }}
          className="mt-5 max-w-xl text-sm text-slate-300/85 sm:text-base"
        >
          Search any station, trace a route across every line, and explore the full network —
          operational, Phase IV, and Phase V-A — in one interactive atlas.
        </motion.p>

        <motion.button
          initial={shouldReduceMotion ? false : { opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, delay: 0.32, ease: [0.22, 1, 0.36, 1] }}
          whileHover={shouldReduceMotion ? undefined : { scale: 1.045 }}
          whileTap={shouldReduceMotion ? undefined : { scale: 0.96 }}
          onClick={onExplore}
          className="group mt-9 inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-semibold text-[#0a1420] shadow-[0_18px_40px_rgba(56,189,248,0.18)] transition hover:bg-sky-100"
        >
          Explore the network
          <ArrowDown size={16} className="transition group-hover:translate-y-0.5" />
        </motion.button>

        <motion.div
          initial={shouldReduceMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.7, delay: 0.5 }}
          className="mt-12 flex items-center gap-6 sm:gap-10"
        >
          {stats.map(([value, label]) => (
            <div key={label} className="text-center">
              <p className="text-xl font-bold text-white sm:text-2xl">{value}</p>
              <p className="text-[10px] uppercase tracking-[0.2em] text-slate-400">{label}</p>
            </div>
          ))}
        </motion.div>
      </div>

      <motion.button
        onClick={onExplore}
        initial={shouldReduceMotion ? false : { opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.7, delay: 0.7 }}
        whileHover={shouldReduceMotion ? undefined : { y: 3 }}
        className="relative z-10 mb-6 flex flex-col items-center gap-1.5 self-center text-[10px] font-semibold uppercase tracking-[0.24em] text-slate-400 transition hover:text-slate-200"
        aria-label="Scroll to map"
      >
        Scroll to explore
        <ArrowDown size={14} className={shouldReduceMotion ? undefined : 'animate-bounce'} />
      </motion.button>
    </section>
  );
}
