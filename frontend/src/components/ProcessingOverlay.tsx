import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useEffect, useState } from "react";

const STATUSES = ["Reading your resume", "Finding your story", "Composing your portfolio"];

// Full-screen processing view: a document scanned by a cobalt line,
// rotating status text. Deliberately no fake percentages.
export default function ProcessingOverlay({ fileName }: { fileName: string }) {
  const reduceMotion = useReducedMotion();
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (reduceMotion) return;
    const id = setInterval(() => setIndex((i) => (i + 1) % STATUSES.length), 1800);
    return () => clearInterval(id);
  }, [reduceMotion]);

  return (
    <motion.div
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-night px-6"
      role="status"
      aria-live="polite"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.35 }}
    >
      <div className="relative w-full max-w-xs">
        {/* Sheet */}
        <div className="relative overflow-hidden rounded-md border border-line bg-card px-6 py-7 shadow-[0_24px_60px_-24px_rgba(0,0,0,0.85)]">
          <p className="font-display text-lg text-ink">Resume</p>
          <p className="mt-0.5 max-w-full truncate font-mono text-[10px] tracking-wide text-ink/45 uppercase">
            {fileName}
          </p>
          <div className="mt-5 space-y-2.5" aria-hidden>
            <div className="h-2 w-3/4 rounded-full bg-ink/15" />
            <div className="h-2 w-full rounded-full bg-ink/10" />
            <div className="h-2 w-5/6 rounded-full bg-ink/10" />
            <div className="mt-4 h-2 w-1/2 rounded-full bg-cobalt/40" />
            <div className="h-2 w-full rounded-full bg-ink/10" />
            <div className="h-2 w-2/3 rounded-full bg-ink/10" />
          </div>

          {/* Cobalt scan line */}
          {reduceMotion ? (
            <div className="absolute right-0 left-0 top-1/2 h-0.5 bg-cobalt" aria-hidden />
          ) : (
            <motion.div
              className="absolute right-0 left-0 h-0.5 bg-cobalt shadow-[0_0_12px_rgba(36,56,232,0.7)]"
              aria-hidden
              animate={{ top: ["12%", "88%", "12%"] }}
              transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }}
            />
          )}
        </div>
      </div>

      <div className="mt-10 h-8 text-center">
        <AnimatePresence mode="wait">
          <motion.p
            key={reduceMotion ? "static" : index}
            className="font-mono text-xs tracking-[0.18em] text-ice uppercase"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.35 }}
          >
            {STATUSES[reduceMotion ? 0 : index]}…
          </motion.p>
        </AnimatePresence>
      </div>
      <p className="mt-2 text-sm text-paper/55">This usually takes a few seconds.</p>
    </motion.div>
  );
}
