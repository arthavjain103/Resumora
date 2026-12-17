import { AnimatePresence, motion } from "framer-motion";
import { AlertCircle, ArrowRight } from "lucide-react";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import CurvedLoop from "../components/CurvedLoop";
import DropletLens from "../components/DropletLens";
import Dropzone from "../components/Dropzone";
import PaperVisual from "../components/PaperVisual";
import ProcessingOverlay from "../components/ProcessingOverlay";
import Reveal from "../components/Reveal";
import { ApiError, generatePortfolio } from "../lib/api";

const MAX_BYTES = 5 * 1024 * 1024;

const STEPS = [
  {
    n: "01",
    title: "Drop",
    body: "Upload your resume as a PDF. No forms, no copy-pasting, no templates to pick from.",
  },
  {
    n: "02",
    title: "Read",
    body: "We read the text and links inside the file, then structure only what is actually there — nothing invented.",
  },
  {
    n: "03",
    title: "Publish",
    body: "Your portfolio appears as a real page: experience, projects, skills and a contact section, ready to share.",
  },
];

// Client-side checks mirror the backend rules so users get instant feedback.
// The backend still validates everything (extension, MIME, magic bytes, size).
async function validateFile(file: File): Promise<string | null> {
  if (file.size === 0) return "That file is empty. Please choose a resume PDF with content.";
  if (file.size > MAX_BYTES) return "That file is larger than 5 MB. Please upload a smaller PDF.";
  if (!file.name.toLowerCase().endsWith(".pdf")) return "That doesn't look like a PDF. Please upload a .pdf file.";
  if (file.type && file.type !== "application/pdf") return "That file type isn't supported. Please upload a PDF.";

  const header = await file.slice(0, 5).text();
  if (!header.startsWith("%PDF-")) return "This file isn't a valid PDF. Please try another resume file.";
  return null;
}

export default function LandingPage() {
  const navigate = useNavigate();
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);

  // Dark landing: paint the page background black too (restored on unmount,
  // so the paper portfolio keeps its own background).
  useEffect(() => {
    const prev = document.body.style.backgroundColor;
    document.body.style.backgroundColor = "#100f0e";
    return () => {
      document.body.style.backgroundColor = prev;
    };
  }, []);

  const handleFile = async (picked: File) => {
    setError(null);
    const problem = await validateFile(picked);
    if (problem) {
      setFile(picked); // keep it visible so the user can remove / replace it
      setError(problem);
      return;
    }
    setFile(picked);
  };

  const handleGenerate = async () => {
    if (!file || processing) return;
    setError(null);
    setProcessing(true);
    try {
      const portfolio = await generatePortfolio(file);
      // sessionStorage so /portfolio survives a refresh in this tab.
      sessionStorage.setItem("resumora-portfolio", JSON.stringify(portfolio));
      navigate("/portfolio", { state: { portfolio } });
    } catch (err) {
      setProcessing(false);
      setError(
        err instanceof ApiError
          ? err.message
          : "Something went wrong while reading your resume. Please try again.",
      );
    }
  };

  return (
    <div className="min-h-screen bg-night text-paper">
      {/* ---------- Nav ---------- */}
      <header className="border-b border-line-dark">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4 sm:px-8">
          <a href="/" className="font-display text-2xl tracking-tight text-paper" aria-label="Resumora home">
            Resumora<span className="text-tangerine">.</span>
          </a>
          <nav aria-label="Main">
            <a
              href="#how-it-works"
              className="font-mono text-[11px] font-medium tracking-[0.18em] text-paper/70 uppercase transition-colors hover:text-ice"
            >
              How it works
            </a>
          </nav>
        </div>
      </header>

      {/* ---------- Hero ---------- */}
      <main>
        <section className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-14 px-5 pt-14 pb-16 sm:px-8 lg:grid-cols-12 lg:gap-8 lg:pt-20 lg:pb-24">
          <div className="lg:col-span-6 xl:col-span-6">
            <motion.p
              className="font-mono text-[11px] tracking-[0.22em] text-ice uppercase"
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, ease: "easeOut" }}
            >
              PDF → Personal website
            </motion.p>
            <motion.h1
              className="mt-5 font-display text-[2.9rem] leading-[1.02] tracking-tight text-paper sm:text-6xl lg:text-7xl"
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
            >
              Your resume,
              <br />
              <span className="text-ice italic">reimagined.</span>
            </motion.h1>
            <motion.p
              className="mt-6 max-w-md text-lg leading-relaxed text-paper/65"
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.16, ease: [0.22, 1, 0.36, 1] }}
            >
              Drop in a PDF resume and get a polished portfolio website back — structured from
              what's actually on the page, nothing added.
            </motion.p>

            <motion.div
              className="mt-9 max-w-md"
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.24, ease: [0.22, 1, 0.36, 1] }}
            >
              <Dropzone
                file={file}
                hasError={Boolean(error)}
                disabled={processing}
                onFile={handleFile}
                onRemove={() => {
                  setFile(null);
                  setError(null);
                }}
              />

              <button
                type="button"
                onClick={handleGenerate}
                disabled={!file || Boolean(error) || processing}
                className="mt-4 flex w-full items-center justify-center gap-2 rounded-md bg-paper px-6 py-3.5 text-base font-semibold text-ink transition-all duration-300 hover:bg-cobalt hover:text-paper disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-paper disabled:hover:text-ink"
              >
                Generate portfolio
                <ArrowRight className="h-4 w-4" aria-hidden />
              </button>

              <AnimatePresence>
                {error && (
                  <motion.p
                    role="alert"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.3 }}
                    className="mt-4 flex items-start gap-2 rounded-md border border-tangerine/60 bg-tangerine/10 px-4 py-3 text-sm text-paper"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-tangerine" aria-hidden />
                    <span>{error}</span>
                  </motion.p>
                )}
              </AnimatePresence>

              <p className="mt-4 font-mono text-[10px] tracking-[0.18em] text-paper/45 uppercase">
                PDF up to 5 MB · No sign-up · Nothing to fill in
              </p>
            </motion.div>
          </div>

          <div className="lg:col-span-6">
            <motion.div
              initial={{ opacity: 0, y: 32 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, delay: 0.2, ease: [0.22, 1, 0.36, 1] }}
            >
              <PaperVisual />
            </motion.div>
          </div>
        </section>

        {/* ---------- Curved marquee divider ---------- */}
        <section aria-hidden>
          <CurvedLoop
            text="Paper in. Portfolio out."
            fontFamily="'Young Serif', Georgia, serif"
            fontStyle="italic"
            fontSize={56}
            color="#F4F1EA"
            speed={60}
            direction="left"
            curveAmount={-100}
            gap={90}
            style={{ height: 180 }}
          />
        </section>

        {/* ---------- Droplet lens poster ---------- */}
        <section
          aria-label="Your resume, reimagined. Move your pointer across the words and watch a glass droplet magnify them."
          className="relative border-t border-line-dark"
        >
          <p className="pointer-events-none absolute top-5 left-5 z-10 font-mono text-[10px] tracking-[0.22em] text-ice uppercase sm:left-8">
            Move your cursor — the drop magnifies
          </p>
          <DropletLens
            lines={["Your resume,", "reimagined."]}
            background="#100F0E"
            textColor="#F4F1EA"
            fontFamily="'Young Serif', Georgia, serif"
            fontSize={175}
            blobSize={340}
            scale={82}
            lag={5}
            style={{ height: "min(540px, 72vw)" }}
          />
          <p className="sr-only">Your resume, reimagined.</p>
        </section>

        {/* ---------- How it works ---------- */}
        <section id="how-it-works" className="scroll-mt-20 border-t border-line-dark">
          <div className="mx-auto max-w-7xl px-5 py-16 sm:px-8 lg:py-20">
            <Reveal>
              <p className="font-mono text-[11px] tracking-[0.22em] text-ice uppercase">How it works</p>
              <h2 className="mt-3 font-display text-3xl text-paper sm:text-4xl">Paper to page, in three moves.</h2>
            </Reveal>

            <div className="mt-12 grid grid-cols-1 gap-10 md:grid-cols-3 md:gap-8">
              {STEPS.map((step, i) => (
                <Reveal key={step.n} delay={i * 0.12}>
                  <div className="border-t-2 border-paper pt-5">
                    <span className="font-mono text-sm font-semibold text-ice">{step.n}</span>
                    <h3 className="mt-3 font-display text-2xl text-paper">{step.title}</h3>
                    <p className="mt-3 leading-relaxed text-paper/60">{step.body}</p>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        </section>
      </main>

      {/* ---------- Footer ---------- */}
      <footer className="border-t border-line-dark">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-3 px-5 py-8 sm:flex-row sm:items-center sm:px-8">
          <p className="font-display text-lg text-paper">
            Resumora<span className="text-tangerine">.</span>
          </p>
          <p className="font-mono text-[10px] tracking-[0.18em] text-paper/45 uppercase">
            Your resume, reimagined · {new Date().getFullYear()}
          </p>
        </div>
      </footer>

      <AnimatePresence>
        {processing && file && <ProcessingOverlay fileName={file.name} />}
      </AnimatePresence>
    </div>
  );
}
