import { motion, useReducedMotion } from "framer-motion";
import { ArrowUpRight } from "lucide-react";

// Signature visual: a tilted paper resume that morphs into a mini
// portfolio website on a slow loop. Pure HTML/CSS + framer-motion.
// With reduced-motion it renders a static split view instead.

function ResumeSheet() {
  return (
    <div className="flex h-full flex-col rounded-md border border-line bg-card p-6 shadow-[0_32px_70px_-28px_rgba(0,0,0,0.85)] sm:p-8" aria-hidden>
      <div className="flex items-baseline justify-between border-b border-line pb-3">
        <span className="font-display text-xl text-ink sm:text-2xl">Aarav Mehta</span>
        <span className="font-mono text-[9px] tracking-widest text-ink/40 uppercase">Resume · PDF</span>
      </div>
      <div className="mt-4 h-2 w-2/5 rounded-full bg-cobalt/70" />
      <div className="mt-5 space-y-2">
        <div className="h-2 w-full rounded-full bg-ink/15" />
        <div className="h-2 w-11/12 rounded-full bg-ink/15" />
        <div className="h-2 w-3/5 rounded-full bg-ink/15" />
      </div>
      <div className="mt-6 border-t border-line pt-4">
        <div className="h-2 w-1/3 rounded-full bg-ink/25" />
        <div className="mt-3 space-y-2">
          <div className="h-2 w-full rounded-full bg-ink/10" />
          <div className="h-2 w-4/5 rounded-full bg-ink/10" />
          <div className="h-2 w-2/3 rounded-full bg-ink/10" />
        </div>
      </div>
      <div className="mt-6 border-t border-line pt-4">
        <div className="h-2 w-1/4 rounded-full bg-ink/25" />
        <div className="mt-3 flex flex-wrap gap-1.5">
          <span className="h-4 w-14 rounded-full bg-ink/10" />
          <span className="h-4 w-20 rounded-full bg-ink/10" />
          <span className="h-4 w-12 rounded-full bg-cobalt/30" />
        </div>
      </div>
    </div>
  );
}

function PortfolioSheet() {
  // The generated portfolio is a paper page — on the black landing it pops
  // exactly like the resume sheet does, so the morph reads clearly.
  return (
    <div className="flex h-full flex-col overflow-hidden rounded-md border border-line bg-card text-ink shadow-[0_32px_70px_-28px_rgba(0,0,0,0.85)]" aria-hidden>
      <div className="flex items-center justify-between border-b border-line px-6 py-3 sm:px-8">
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-cobalt font-display text-xs text-paper">A</span>
        <span className="font-mono text-[9px] tracking-widest text-ink/50 uppercase">About · Work · Contact</span>
      </div>
      <div className="flex flex-1 flex-col justify-center px-6 py-6 sm:px-8">
        <span className="font-mono text-[9px] tracking-widest text-tangerine uppercase">Portfolio</span>
        <span className="mt-2 font-display text-4xl leading-none sm:text-5xl">
          Aarav<br />
          <span className="text-cobalt">Mehta</span>
        </span>
        <span className="mt-3 block h-2 w-3/4 rounded-full bg-ink/15" />
        <span className="mt-2 block h-2 w-1/2 rounded-full bg-ink/10" />
        <div className="mt-5 flex flex-wrap gap-2">
          <span className="rounded-full bg-cobalt px-3 py-1 font-mono text-[9px] tracking-widest text-paper uppercase">See work</span>
          <span className="rounded-full border border-ink/30 px-3 py-1 font-mono text-[9px] tracking-widest text-ink/70 uppercase">Contact</span>
        </div>
      </div>
      <div className="flex items-center gap-1.5 border-t border-line px-6 py-3 sm:px-8">
        <ArrowUpRight className="h-3 w-3 text-tangerine" />
        <span className="font-mono text-[9px] tracking-widest text-ink/50 uppercase">aaravmehta.dev</span>
      </div>
    </div>
  );
}

export default function PaperVisual() {
  const reduceMotion = useReducedMotion();

  if (reduceMotion) {
    return (
      <div className="grid grid-cols-2 gap-4" role="img" aria-label="A paper resume transforming into a portfolio website">
        <div className="-rotate-2"><ResumeSheet /></div>
        <div className="rotate-2 translate-y-4"><PortfolioSheet /></div>
      </div>
    );
  }

  return (
    <div className="relative mx-auto w-full max-w-[480px]" role="img" aria-label="A paper resume transforming into a portfolio website">
      {/* tangerine stamp */}
      <div className="absolute -top-4 -right-2 z-20 rotate-6 rounded-sm bg-tangerine px-3 py-1.5 font-mono text-[10px] font-semibold tracking-widest text-ink uppercase shadow-md sm:-right-4">
        PDF → Portfolio
      </div>

      <motion.div
        className="relative aspect-[4/5] sm:aspect-[5/5]"
        animate={{ rotate: [-4, -4, 0, 0, -4, -4] }}
        transition={{ duration: 7, repeat: Infinity, ease: "easeInOut", times: [0, 0.35, 0.47, 0.85, 0.97, 1] }}
      >
        {/* Paper resume layer */}
        <motion.div
          className="absolute inset-0"
          animate={{ opacity: [1, 1, 0, 0, 1, 1], scale: [1, 1, 0.97, 0.97, 1, 1] }}
          transition={{ duration: 7, repeat: Infinity, ease: "easeInOut", times: [0, 0.35, 0.47, 0.85, 0.97, 1] }}
        >
          <ResumeSheet />
        </motion.div>

        {/* Portfolio layer */}
        <motion.div
          className="absolute inset-0"
          animate={{ opacity: [0, 0, 1, 1, 0, 0], scale: [0.97, 0.97, 1, 1, 0.97, 0.97] }}
          transition={{ duration: 7, repeat: Infinity, ease: "easeInOut", times: [0, 0.35, 0.47, 0.85, 0.97, 1] }}
        >
          <PortfolioSheet />
        </motion.div>

        {/* cobalt scan sweep during the morph */}
        <motion.div
          className="pointer-events-none absolute right-0 left-0 z-10 h-0.5 bg-cobalt"
          animate={{ top: ["8%", "92%", "8%"], opacity: [0, 1, 1, 0, 1, 0] }}
          transition={{ duration: 7, repeat: Infinity, ease: "easeInOut", times: [0, 0.2, 0.45, 0.55, 0.8, 1] }}
          aria-hidden
        />
      </motion.div>

      <p className="mt-5 text-center font-mono text-[10px] tracking-[0.2em] text-paper/45 uppercase">
        Paper in — page out
      </p>
    </div>
  );
}
