import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { CSSProperties, PointerEvent as ReactPointerEvent } from "react";

interface CurvedLoopProps {
  text?: string;
  fontFamily?: string;
  fontStyle?: string;
  fontSize?: number;
  letterSpacing?: string;
  color?: string;
  /** px per second in viewBox units (sign via direction). */
  speed?: number;
  direction?: "left" | "right";
  /** Negative = arc bulges up, positive = bulges down. */
  curveAmount?: number;
  gap?: number;
  fadePercent?: number;
  draggable?: boolean;
  style?: CSSProperties;
  className?: string;
}

const VIEW_W = 1440;
const VIEW_H = 800;
const BASE_Y = 400;

/**
 * A curved, draggable marquee. The phrase is repeated along an SVG arc;
 * tspans are nudged every frame and wrapped around, and dragging throws
 * them with decaying velocity. Respects prefers-reduced-motion (static).
 */
export default function CurvedLoop({
  text = "Your resume, reimagined.",
  fontFamily = "'Young Serif', Georgia, serif",
  fontStyle = "italic",
  fontSize = 72,
  letterSpacing = "0px",
  color = "#F4F1EA",
  speed = 90,
  direction = "left",
  curveAmount = -150,
  gap = 36,
  fadePercent = 12,
  draggable = true,
  style,
  className,
}: CurvedLoopProps) {
  const measureRef = useRef<SVGTextElement>(null);
  const pathRef = useRef<SVGPathElement>(null);
  const tspansRef = useRef<(SVGTSpanElement | null)[]>([]);
  const [pathLength, setPathLength] = useState(0);
  const [textWidth, setTextWidth] = useState(0);

  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const pathId = `curve-${uid}`;
  const fadeId = `fade-${uid}`;
  const maskId = `fadeMask-${uid}`;
  const pathD = `M-100,${BASE_Y} Q720,${BASE_Y + curveAmount} 1540,${BASE_Y}`;

  const reduceMotion = useMemo(
    () =>
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    [],
  );

  const spacing = textWidth + gap;
  const repeats = spacing > 0 ? Math.ceil(pathLength / spacing) + 2 : 0;
  const ready = pathLength > 0 && spacing > 0;

  // Measure text + path once mounted and after webfonts arrive.
  useEffect(() => {
    let alive = true;
    const measure = () => {
      if (!alive) return;
      if (measureRef.current) setTextWidth(measureRef.current.getComputedTextLength());
      if (pathRef.current) setPathLength(pathRef.current.getTotalLength());
    };
    measure();
    document.fonts?.ready.then(measure).catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [text, fontSize, curveAmount]);

  const wrapRef = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  // Pointer deltas accumulate here (viewBox units) and are consumed once per
  // frame — movement feels identical at 60/120/144 Hz.
  const dragDelta = useRef(0);
  // Throw velocity after release, in units/sec, decaying exponentially.
  const throwVelocity = useRef(0);
  const lastX = useRef(0);
  const lastMoveAt = useRef(0);

  useEffect(() => {
    if (!ready || reduceMotion) return;
    const baseVelocity = (direction === "left" ? -1 : 1) * speed;
    let raf = 0;
    let running = false;
    let inView = true;
    let last = performance.now();

    const tick = (now: number) => {
      running = false;
      if (!inView) return; // paused off-screen; observer restarts us
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;

      let moveBy: number;
      if (dragging.current) {
        moveBy = dragDelta.current;
        dragDelta.current = 0;
      } else {
        moveBy = baseVelocity * dt + throwVelocity.current * dt;
        throwVelocity.current *= Math.exp(-dt * 1.8);
        if (Math.abs(throwVelocity.current) < 1) throwVelocity.current = 0;
      }

      const spans = tspansRef.current;
      if (spans.length && moveBy !== 0) {
        const cycle = spans.length * spacing;
        for (const tspan of spans) {
          if (!tspan) continue;
          let x = parseFloat(tspan.getAttribute("x") || "0") + moveBy;
          if (x < -spacing) x += cycle;
          else if (x > (spans.length - 1) * spacing) x -= cycle;
          tspan.setAttribute("x", x.toString());
        }
      }
      running = true;
      raf = requestAnimationFrame(tick);
    };

    const wake = () => {
      if (!running && inView) {
        last = performance.now();
        running = true;
        raf = requestAnimationFrame(tick);
      }
    };

    const io = new IntersectionObserver(
      (entries) => {
        inView = entries[0]?.isIntersecting ?? true;
        if (inView) wake();
      },
      { threshold: 0 },
    );
    if (wrapRef.current) io.observe(wrapRef.current);
    wake();

    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
      running = false;
    };
  }, [ready, spacing, speed, direction, reduceMotion]);

  const toSvgUnits = (clientDelta: number, el: Element) => {
    const rect = el.getBoundingClientRect();
    return rect.width > 0 ? clientDelta * (VIEW_W / rect.width) : clientDelta;
  };

  const onPointerDown = (e: ReactPointerEvent<SVGTextElement>) => {
    if (!draggable || reduceMotion) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    e.currentTarget.style.cursor = "grabbing";
    dragging.current = true;
    dragDelta.current = 0;
    throwVelocity.current = 0;
    lastX.current = e.clientX;
    lastMoveAt.current = performance.now();
  };
  const onPointerMove = (e: ReactPointerEvent<SVGTextElement>) => {
    if (!draggable || !dragging.current) return;
    const delta = toSvgUnits(e.clientX - lastX.current, e.currentTarget);
    dragDelta.current += delta;
    const now = performance.now();
    const dt = (now - lastMoveAt.current) / 1000;
    if (dt > 0.001) {
      const instant = delta / dt;
      const clamped = Math.max(-2600, Math.min(2600, instant));
      throwVelocity.current = throwVelocity.current * 0.6 + clamped * 0.4;
    }
    lastX.current = e.clientX;
    lastMoveAt.current = now;
  };
  const endDrag = (e: ReactPointerEvent<SVGTextElement>) => {
    if (!draggable) return;
    dragging.current = false;
    e.currentTarget.style.cursor = draggable ? "grab" : "default";
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      /* already released */
    }
  };

  return (
    <div
      ref={wrapRef}
      className={className}
      aria-hidden
      style={{ position: "relative", width: "100%", height: 240, overflow: "hidden", ...style }}
    >
      <svg
        viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
        style={{
          position: "absolute",
          top: "50%",
          left: "50%",
          transform: "translate(-50%, -50%)",
          width: "100%",
          aspectRatio: `${VIEW_W} / ${VIEW_H}`,
          overflow: "visible",
          display: "block",
          fill: color,
          fontFamily,
          fontStyle,
          fontSize,
          letterSpacing,
          userSelect: "none",
        }}
      >
        <text ref={measureRef} xmlSpace="preserve" style={{ visibility: "hidden", opacity: 0 }}>
          {text}
        </text>
        <defs>
          <path ref={pathRef} id={pathId} d={pathD} fill="none" stroke="transparent" />
          <linearGradient id={fadeId} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="white" stopOpacity="0" />
            <stop offset={`${fadePercent}%`} stopColor="white" stopOpacity="1" />
            <stop offset={`${100 - fadePercent}%`} stopColor="white" stopOpacity="1" />
            <stop offset="100%" stopColor="white" stopOpacity="0" />
          </linearGradient>
          <mask id={maskId}>
            <rect width="100%" height="100%" fill={`url(#${fadeId})`} />
          </mask>
        </defs>
        {ready && (
          <text
            xmlSpace="preserve"
            mask={`url(#${maskId})`}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            style={{ cursor: draggable && !reduceMotion ? "grab" : "default", touchAction: "pan-y" }}
          >
            <textPath href={`#${pathId}`} xmlSpace="preserve">
              {Array.from({ length: repeats }).map((_, i) => (
                <tspan
                  key={i}
                  x={i * spacing}
                  ref={(el) => {
                    tspansRef.current[i] = el;
                  }}
                >
                  {text}
                </tspan>
              ))}
            </textPath>
          </text>
        )}
      </svg>
    </div>
  );
}
