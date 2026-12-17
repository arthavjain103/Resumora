import { useEffect, useRef } from "react";
import type { CSSProperties } from "react";

interface DropletLensProps {
  lines?: string[];
  background?: string;
  textColor?: string;
  fontFamily?: string;
  /** px at the 1200×740 reference frame; shrinks with the box. */
  fontSize?: number;
  /** Big drop diameter at the reference frame. */
  blobSize?: number;
  /** Overall scale of text + drop inside the frame, %. */
  scale?: number;
  /** 0 = glued to pointer, 10 = lazy trail. */
  lag?: number;
  style?: CSSProperties;
  className?: string;
}

const REF_W = 1200;
const REF_H = 740;
const REF_ASPECT = REF_W / REF_H;

const VERT = `#version 300 es
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

// One fullscreen triangle; the fragment shader marches a soft-body drop
// (main sphere + small satellite droplets fused with smooth-min) and
// refracts the text canvas texture through it, with a little chromatic
// dispersion, a cobalt/tangerine thin-film rim, and two key glints.
const FRAG = `#version 300 es
precision highp float;
uniform vec2 uSize;
uniform float uScale;
uniform float uBufH;
uniform float uDpr;
uniform sampler2D uTex;
uniform vec4 uBg;
uniform vec4 uB[4];
uniform vec3 uStretch;
uniform float uTime;
out vec4 outColor;

float smin(float a, float b, float k) {
  float h = max(k - abs(a - b), 0.0) / k;
  return min(a, b) - h * h * k * 0.25;
}

float sdMain(vec3 p) {
  vec4 b = uB[0];
  float R = max(b.w, 1e-3);
  vec3 q = p - b.xyz;
  float e = 1.0 + uStretch.z;
  float f = inversesqrt(e);
  float a = dot(q.xy, uStretch.xy);
  vec2 pp = q.xy - a * uStretch.xy;
  vec3 r = vec3(pp / f + uStretch.xy * (a / e), q.z / f);
  float d = (length(r) - R) * f;
  vec3 n = q / R;
  float w = sin(n.x * 2.3 + uTime * 0.9) * sin(n.y * 1.9 - uTime * 0.7 + 1.3)
          * sin(n.z * 2.1 + uTime * 0.6 + 0.4);
  return d - 0.035 * R * w;
}

float map(vec3 p) {
  float d = sdMain(p);
  for (int i = 1; i < 4; i++) {
    vec4 b = uB[i];
    if (b.w > 0.0) {
      float s = length(p - b.xyz) - b.w;
      d = smin(d, s, 0.35 * b.w + 6.0);
    }
  }
  return d;
}

vec3 calcNormal(vec3 p) {
  const vec2 k = vec2(1.0, -1.0);
  const float h = 0.6;
  return normalize(k.xyy * map(p + k.xyy * h) + k.yyx * map(p + k.yyx * h) +
                   k.yxy * map(p + k.yxy * h) + k.xxx * map(p + k.xxx * h));
}

vec4 pageAt(vec2 s, float lod) {
  vec2 uv = s / uSize;
  if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return uBg;
  vec4 t = textureLod(uTex, uv, lod);
  return t + uBg * (1.0 - t.a);
}

vec3 filmColor(float az) {
  float t = 0.5 + 0.5 * sin(az + uTime * 0.15);
  vec3 ice = vec3(0.42, 0.50, 1.0);
  vec3 tang = vec3(1.0, 0.42, 0.21);
  vec3 tint = mix(ice, tang, pow(t, 1.6) * 0.6);
  return mix(vec3(1.0), tint, 0.45);
}

void main() {
  vec2 px = vec2(gl_FragCoord.x, uBufH - gl_FragCoord.y) / uScale;

  // Cull to the neighbourhood of the balls.
  float bound = 1e9;
  for (int i = 0; i < 4; i++) {
    vec4 b = uB[i];
    if (b.w > 0.0) bound = min(bound, length(px - b.xy) - b.w - 24.0);
  }
  if (bound > 0.0) discard;

  vec4 m = uB[0];
  float bm = m.w * (1.0 + uStretch.z) + 8.0;
  vec2 dm = px - m.xy;
  float z0 = sqrt(max(bm * bm - dot(dm, dm), 0.0));
  vec3 p = vec3(px, min(z0, bm + 40.0));
  float best = 1e9;
  vec3 bp = p;
  bool hit = false;
  for (int i = 0; i < 48; i++) {
    float d = map(p);
    if (d < best) { best = d; bp = p; }
    if (d < 0.3) { hit = true; break; }
    p.z -= max(d * 0.8, 0.3);
    if (p.z < -1.0) break;
  }
  float cov = hit ? 1.0 : clamp(1.0 - best * uScale, 0.0, 1.0);
  if (cov <= 0.0) discard;
  vec3 sp = hit ? p : bp;
  vec3 n = normalize(calcNormal(sp) + vec3(0.0, 0.0, 1e-4));
  n.z = max(n.z, 0.12);
  n = normalize(n);

  float nz = n.z;
  float w = 1.0 - nz;
  float zp = max(sp.z, 0.0);
  vec3 I = vec3(0.0, 0.0, -1.0);

  // Mip level from how much page a pixel spans near the rim.
  vec3 tg = refract(I, n, 1.0 / 1.52);
  vec2 sg = sp.xy + tg.xy * (zp / max(-tg.z, 0.15));
  float span = max(length(dFdx(sg)), length(dFdy(sg))) * uDpr;
  float lod = clamp(log2(max(span, 1.0)), 0.0, 4.0);

  // Refraction with dispersion: one IOR per channel.
  vec3 tr;
  float ta = 0.0;
  for (int c = 0; c < 3; c++) {
    float ior = 1.52 + (float(c) - 1.0) * 0.018;
    vec3 t = refract(I, n, 1.0 / ior);
    vec2 spos = sp.xy + t.xy * (zp / max(-t.z, 0.15));
    vec4 s = pageAt(spos, lod);
    tr[c] = s[c];
    ta += s.a;
  }
  ta /= 3.0;

  // Reflection: dim slate sky / warm floor, thin-film rim at grazing angles.
  float az = atan(n.y, n.x);
  vec3 film = filmColor(az);
  float F = 0.04 + 0.96 * pow(w, 5.0);
  vec3 R = reflect(I, n);
  vec3 env = mix(vec3(0.07, 0.08, 0.15), vec3(0.13, 0.11, 0.07), smoothstep(-0.4, 0.4, -R.y));
  float back = smoothstep(0.0, -0.7, R.z);
  back *= back;
  vec3 refl = mix(env, film * 1.1, back * 0.6);
  float rimW = max(F, back * 0.5);

  float band = smoothstep(0.25, 0.8, w);
  tr = mix(tr, tr * film * 1.5, band * 0.16);

  // Key glints, top-left.
  vec3 k1 = normalize(vec3(-0.47, -0.56, 0.68));
  vec3 k2 = normalize(vec3(-0.20, -0.74, 0.64));
  float hl = pow(max(dot(n, k1), 0.0), 80.0) * 1.1
           + pow(max(dot(n, k2), 0.0), 50.0) * 0.45;

  vec3 col = tr * (1.0 - rimW) + refl * rimW + vec3(hl);
  float a = clamp(ta + max(max(refl.r, refl.g), refl.b) * rimW + hl, 0.0, 1.0);
  outColor = vec4(col * a, a) * cov;
}`;

/**
 * A liquid-glass droplet that chases the pointer (or roams on its own) across
 * big lines of text, magnifying and refracting them. Text is drawn to a 2D
 * canvas; a WebGL2 drop on top refracts that canvas. Without WebGL2 the
 * text still shows. Honours prefers-reduced-motion (drop rests at centre).
 */
export default function DropletLens({
  lines = ["Your resume,", "reimagined."],
  background = "#100F0E",
  textColor = "#F4F1EA",
  fontFamily = "'Young Serif', Georgia, serif",
  fontSize = 175,
  blobSize = 340,
  scale = 82,
  lag = 5,
  style,
  className,
}: DropletLensProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLCanvasElement>(null);
  const glRef = useRef<HTMLCanvasElement>(null);

  const linesKey = lines.join("\n");

  useEffect(() => {
    const root = rootRef.current;
    const textCanvasEl = textRef.current;
    const glCanvasEl = glRef.current;
    if (!root || !textCanvasEl || !glCanvasEl) return;
    const textCanvas: HTMLCanvasElement = textCanvasEl;
    const glCanvas: HTMLCanvasElement = glCanvasEl;
    const ctx = textCanvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let W = 0;
    let H = 0;
    let disposed = false;
    let raf = 0;
    let running = false;
    let visible = true;
    let hidden = document.visibilityState === "hidden";
    let uploadDirty = true;
    let seen = false;
    let entranceStart = 0;
    let lastNow = 0;
    let time = 0;

    const reducedMq = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reduced = reducedMq.matches;

    const unit = () => (Math.min(H, W / REF_ASPECT) / REF_H) * (scale / 100);
    const clampN = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
    const smooth = (a: number, b: number, x: number) => {
      const t = clampN((x - a) / (b - a), 0, 1);
      return t * t * (3 - 2 * t);
    };

    const familyCss = fontFamily.includes(",")
      ? fontFamily
      : /^["']/.test(fontFamily)
        ? `${fontFamily}, serif`
        : `"${fontFamily}", serif`;

    function drawContent() {
      if (W === 0 || H === 0) return;
      ctx!.setTransform(1, 0, 0, 1, 0, 0);
      ctx!.clearRect(0, 0, textCanvas.width, textCanvas.height);
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      const fontPx = Math.max(8, fontSize * unit());
      ctx!.font = `${fontPx}px ${familyCss}`;
      ctx!.fillStyle = textColor;
      ctx!.textAlign = "center";
      ctx!.textBaseline = "middle";
      const lh = fontPx * 1.08;
      const list = linesKey.split("\n").filter((l) => l.trim());
      let y = H / 2 - ((list.length - 1) * lh) / 2;
      for (const line of list) {
        ctx!.fillText(line, W / 2, y);
        y += lh;
      }
      uploadDirty = true;
    }

    // ---- WebGL setup (optional) ----
    let gl: WebGL2RenderingContext | null = null;
    let prog: WebGLProgram | null = null;
    let tex: WebGLTexture | null = null;
    let vao: WebGLVertexArrayObject | null = null;
    const U: Record<string, WebGLUniformLocation | null> = {};
    try {
      gl = glCanvas.getContext("webgl2", { alpha: true, antialias: false, depth: false });
    } catch {
      gl = null;
    }
    if (gl) {
      const compile = (type: number, src: string) => {
        const sh = gl!.createShader(type)!;
        gl!.shaderSource(sh, src);
        gl!.compileShader(sh);
        if (!gl!.getShaderParameter(sh, gl!.COMPILE_STATUS)) {
          console.warn("DropletLens shader:", gl!.getShaderInfoLog(sh));
          gl!.deleteShader(sh);
          return null;
        }
        return sh;
      };
      const vs = compile(gl.VERTEX_SHADER, VERT);
      const fs = compile(gl.FRAGMENT_SHADER, FRAG);
      if (vs && fs) {
        prog = gl.createProgram();
        gl.attachShader(prog, vs);
        gl.attachShader(prog, fs);
        gl.linkProgram(prog);
        if (gl.getProgramParameter(prog, gl.LINK_STATUS)) {
          tex = gl.createTexture();
          gl.bindTexture(gl.TEXTURE_2D, tex);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
          vao = gl.createVertexArray();
          gl.useProgram(prog);
          gl.bindVertexArray(vao);
          gl.uniform1i(gl.getUniformLocation(prog, "uTex"), 0);
          gl.enable(gl.BLEND);
          gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
          for (const name of [
            "uSize", "uScale", "uBufH", "uDpr", "uBg", "uB", "uStretch", "uTime",
          ]) {
            U[name] = gl.getUniformLocation(prog, name);
          }
        } else {
          prog = null;
        }
      }
      if (!prog) {
        gl = null;
      }
    }

    const parseHex = (hex: string): [number, number, number, number] => {
      const h = hex.replace("#", "");
      const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
      if (/^[0-9a-f]{6}$/i.test(full)) {
        return [
          parseInt(full.slice(0, 2), 16) / 255,
          parseInt(full.slice(2, 4), 16) / 255,
          parseInt(full.slice(4, 6), 16) / 255,
          1,
        ];
      }
      return [0.06, 0.06, 0.055, 1];
    };

    // ---- Physics state (layout px) ----
    interface Body { x: number; y: number; vx: number; vy: number }
    const main: Body = { x: 0, y: 0, vx: 0, vy: 0 };
    const bead: Body = { x: 0, y: 0, vx: 0, vy: 0 };
    const tail1: Body = { x: 0, y: 0, vx: 0, vy: 0 };
    const tail2: Body = { x: 0, y: 0, vx: 0, vy: 0 };
    const stretch = { x: 1, y: 0, vx: 0, vy: 0 };
    let placed = false;
    let pulse = 0;
    let hasPointer = false;
    let pointer = { x: 0, y: 0 };

    const spring = (b: Body, tx: number, ty: number, stiffness: number, damping: number, dt: number) => {
      b.vx += ((tx - b.x) * stiffness - b.vx * damping) * dt;
      b.vy += ((ty - b.y) * stiffness - b.vy * damping) * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
    };

    const balls = new Float32Array(16);

    function render() {
      if (!gl || !prog) return;
      if (uploadDirty) {
        uploadDirty = false;
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
        try {
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, textCanvas);
          gl.generateMipmap(gl.TEXTURE_2D);
        } catch {
          /* tainted canvas — keep last texture */
        }
      }
      gl.viewport(0, 0, glCanvas.width, glCanvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);

      const tSince = entranceStart ? (performance.now() - entranceStart) / 1000 : 0;
      const et = clampN(tSince / 1.0, 0, 1);
      const easeOutBack = 1 + 2.2 * Math.pow(et - 1, 3) + 1.2 * Math.pow(et - 1, 2);
      const grow = seen ? (reduced ? 1 : Math.max(0.01, easeOutBack)) : 0.01;

      const u = unit();
      const R = ((blobSize / 2) * u * grow * (1 - pulse * 0.1)) || 0;

      balls[0] = main.x; balls[1] = main.y; balls[2] = 0; balls[3] = R;
      const distToPointer = Math.hypot(pointer.x - main.x, pointer.y - main.y);
      const beadGrow = smooth(R * 0.5, R * 1.5, distToPointer);
      const bodies: [Body, number][] = [
        [bead, R * 0.16 * beadGrow],
        [tail1, R * 0.11 * beadGrow],
        [tail2, R * 0.08 * beadGrow],
      ];
      bodies.forEach(([b, r], i) => {
        const o = 4 + i * 4;
        const d = Math.hypot(b.x - main.x, b.y - main.y);
        balls[o] = b.x;
        balls[o + 1] = b.y;
        balls[o + 2] = r > 0 ? R * 0.85 * Math.sqrt(Math.max(0, 1 - (d / Math.max(R, 1)) ** 2)) : 0;
        balls[o + 3] = r;
      });

      const [br, bgc, bb, ba] = parseHex(background);
      gl.useProgram(prog);
      gl.bindVertexArray(vao);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.uniform2f(U.uSize, W, H);
      gl.uniform1f(U.uScale, glCanvas.width / Math.max(W, 1));
      gl.uniform1f(U.uBufH, glCanvas.height);
      gl.uniform1f(U.uDpr, dpr);
      gl.uniform4f(U.uBg, br * ba, bgc * ba, bb * ba, ba);
      gl.uniform4fv(U.uB, balls);
      gl.uniform3f(U.uStretch, stretch.x, stretch.y, Math.hypot(stretch.x, stretch.y) * 0 + stretchAmt);
      gl.uniform1f(U.uTime, time);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    let stretchAmt = 0;

    function tick(now: number) {
      raf = 0;
      if (disposed || !visible || hidden) {
        running = false;
        return;
      }
      const dt = clampN(lastNow ? (now - lastNow) / 1000 : 1 / 60, 0.001, 0.033);
      lastNow = now;
      if (!reduced) time += dt;

      if (!placed && W > 0) {
        placed = true;
        for (const b of [main, bead, tail1, tail2]) {
          b.x = W / 2;
          b.y = H / 2;
        }
      }

      // Target: pointer, else a slow roam across the words, else centre.
      let tx = W / 2;
      let ty = H / 2;
      if (hasPointer) {
        tx = pointer.x;
        ty = pointer.y;
      } else if (!reduced) {
        tx = W / 2 + Math.sin(time * 0.45) * W * 0.26;
        ty = H / 2 + Math.sin(time * 0.8 + 1) * Math.min(70, H * 0.12);
      }
      tx = clampN(tx, 0, W);
      ty = clampN(ty, 0, H);

      const stiffness = 60 - (lag / 10) * 48; // lag 0..10 → 60..12
      const damping = 2 * Math.sqrt(stiffness) * 0.9;
      for (let s = 0; s < 2; s++) {
        const h = dt / 2;
        spring(main, tx, ty, stiffness, damping, h);
        spring(bead, hasPointer ? pointer.x : main.x, hasPointer ? pointer.y : main.y, 140, 20, h);
        spring(tail1, (bead.x + main.x) / 2, (bead.y + main.y) / 2, 45, 11, h);
        spring(tail2, (tail1.x + main.x) / 2, (tail1.y + main.y) / 2, 30, 9, h);
      }

      // Stretch follows velocity (direction stored in stretch.x/y as a unit-ish vector).
      const speed = Math.hypot(main.vx, main.vy);
      const targetAmt = clampN((speed / Math.max(blobSize * unit(), 1)) * 0.35, 0, 0.3);
      stretchAmt += (targetAmt - stretchAmt) * Math.min(1, dt * 8);
      if (speed > 1) {
        stretch.x = main.vx / speed;
        stretch.y = main.vy / speed;
      }
      pulse *= Math.exp(-dt * 5);

      render();

      const entranceDone = !entranceStart || (performance.now() - entranceStart) / 1000 > 1.2;
      if (!(reduced && entranceDone && !hasPointer)) {
        raf = requestAnimationFrame(tick);
      } else {
        running = false;
      }
    }

    function wake() {
      if (disposed || running || !visible || hidden) return;
      running = true;
      lastNow = 0;
      raf = requestAnimationFrame(tick);
    }

    // ---- Sizing ----
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0].contentRect;
      W = Math.max(1, rect.width);
      H = Math.max(1, rect.height);
      textCanvas.width = Math.round(W * dpr);
      textCanvas.height = Math.round(H * dpr);
      glCanvas.width = Math.round(W * dpr);
      glCanvas.height = Math.round(H * dpr);
      drawContent();
      // Keep the drop inside after a resize.
      main.x = clampN(main.x || W / 2, 0, W);
      main.y = clampN(main.y || H / 2, 0, H);
      wake();
    });
    ro.observe(root);

    // ---- Visibility / entrance ----
    const io = new IntersectionObserver(
      (entries) => {
        visible = entries[0]?.isIntersecting ?? true;
        if (visible) {
          if (!seen) {
            seen = true;
            entranceStart = performance.now() + 150;
          }
          wake();
        }
      },
      { threshold: 0 },
    );
    io.observe(root);

    const onVis = () => {
      hidden = document.visibilityState === "hidden";
      if (!hidden) wake();
    };
    document.addEventListener("visibilitychange", onVis);

    const onMq = () => {
      reduced = reducedMq.matches;
      wake();
    };
    reducedMq.addEventListener?.("change", onMq);

    // ---- Pointer (coordinates only; the frame loop reads them) ----
    const toLocal = (e: PointerEvent) => {
      const r = root.getBoundingClientRect();
      return { x: ((e.clientX - r.left) / Math.max(r.width, 1)) * W, y: ((e.clientY - r.top) / Math.max(r.height, 1)) * H };
    };
    const onMove = (e: PointerEvent) => {
      pointer = toLocal(e);
      hasPointer = true;
      wake();
    };
    const onDown = (e: PointerEvent) => {
      onMove(e);
      if (!reduced) pulse = 1;
      wake();
    };
    const onLeave = () => {
      hasPointer = false;
      wake();
    };
    root.addEventListener("pointermove", onMove);
    root.addEventListener("pointerdown", onDown);
    root.addEventListener("pointerleave", onLeave);

    // ---- Fonts: redraw when Young Serif arrives ----
    document.fonts
      ?.load(`400 ${Math.round(fontSize)}px ${familyCss}`)
      .then(() => {
        drawContent();
        wake();
      })
      .catch(() => undefined);
    document.fonts?.ready
      .then(() => {
        drawContent();
        wake();
      })
      .catch(() => undefined);

    wake();

    return () => {
      disposed = true;
      if (raf) cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      reducedMq.removeEventListener?.("change", onMq);
      root.removeEventListener("pointermove", onMove);
      root.removeEventListener("pointerdown", onDown);
      root.removeEventListener("pointerleave", onLeave);
    };
    // Rebuild the engine only when the drawn content/settings actually change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linesKey, textColor, fontFamily, fontSize, blobSize, scale, lag, background]);

  return (
    <div
      ref={rootRef}
      className={className}
      style={{
        position: "relative",
        width: "100%",
        height: "100%",
        aspectRatio: `${REF_W} / ${REF_H}`,
        overflow: "hidden",
        background,
        touchAction: "pan-y",
        userSelect: "none",
        WebkitUserSelect: "none",
        ...style,
      }}
    >
      <canvas ref={textRef} className="absolute inset-0 block h-full w-full" />
      <canvas ref={glRef} className="pointer-events-none absolute inset-0 block h-full w-full" aria-hidden />
    </div>
  );
}
