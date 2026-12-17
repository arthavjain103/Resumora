import { ArrowLeft, ArrowUpRight, Award, MapPin, Phone } from "lucide-react";
import { useMemo } from "react";
import { Link, useLocation } from "react-router-dom";
import Reveal from "../components/Reveal";
import { formatDateRange, initialsOf, normalizePortfolio } from "../lib/normalize";
import type { Portfolio } from "../lib/types";

const STORAGE_KEY = "resumora-portfolio";

function usePortfolio(): Portfolio | null {
  const location = useLocation();
  return useMemo(() => {
    const fromState = (location.state as { portfolio?: unknown } | null)?.portfolio;
    if (fromState) return normalizePortfolio(fromState);
    try {
      const saved = sessionStorage.getItem(STORAGE_KEY);
      return saved ? normalizePortfolio(JSON.parse(saved)) : null;
    } catch {
      return null;
    }
  }, [location.state]);
}

// ---------- Section heading: "01 — Experience" with a hairline rule ----------
function SectionHeading({ number, title, dark = false }: { number: string; title: string; dark?: boolean }) {
  return (
    <div className={`flex items-baseline gap-4 border-t pt-6 ${dark ? "border-paper/25" : "border-line"}`}>
      <span className={`font-mono text-xs ${dark ? "text-paper/45" : "text-ink/40"}`}>{number}</span>
      <h2 className={`font-display text-3xl sm:text-4xl ${dark ? "text-paper" : "text-ink"}`}>{title}</h2>
    </div>
  );
}

export default function PortfolioPage() {
  const portfolio = usePortfolio();

  if (!portfolio) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center px-6 text-center">
        <p className="font-mono text-[11px] tracking-[0.22em] text-cobalt uppercase">Resumora</p>
        <h1 className="mt-4 font-display text-4xl text-ink">No portfolio yet</h1>
        <p className="mt-3 max-w-sm text-ink/65">
          Upload a resume PDF and we'll compose your portfolio page here.
        </p>
        <Link
          to="/"
          className="mt-8 inline-flex items-center gap-2 rounded-md bg-ink px-6 py-3 font-semibold text-paper transition-colors duration-300 hover:bg-cobalt"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden /> Create one from a resume
        </Link>
      </div>
    );
  }

  const p = portfolio;
  const displayName = p.name ?? p.headline ?? "Portfolio";

  // Build the section list dynamically: hide empty sections, renumber the rest.
  type Section = { id: string; label: string };
  const sections: Section[] = [];
  if (p.about) sections.push({ id: "about", label: "About" });
  if (p.experience.length) sections.push({ id: "experience", label: "Experience" });
  if (p.projects.length) sections.push({ id: "projects", label: "Projects" });
  if (p.skills.length) sections.push({ id: "skills", label: "Stack" });
  if (p.education.length) sections.push({ id: "education", label: "Education" });
  if (p.certifications.length || p.achievements.length)
    sections.push({ id: "recognition", label: "Awards" });
  if (p.contact.email || p.contact.phone || p.contact.location || p.contact.links.length)
    sections.push({ id: "contact", label: "Contact" });

  const num = (id: string) => {
    const i = sections.findIndex((s) => s.id === id);
    return String(i + 1).padStart(2, "0");
  };

  return (
    <div className="min-h-screen">
      {/* ---------- Sticky nav: initials + links to available sections only ---------- */}
      <header className="sticky top-0 z-40 border-b border-line bg-paper/90 backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl items-center gap-5 px-5 py-3 sm:px-8">
          <a
            href="#top"
            className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-sm border border-ink/70 font-display text-sm text-ink transition-colors hover:border-cobalt hover:text-cobalt"
            aria-label={`${displayName} — back to top`}
          >
            {initialsOf(p.name)}
          </a>
          <nav aria-label="Portfolio sections" className="scrollbar-none flex flex-1 items-center gap-4 overflow-x-auto whitespace-nowrap lg:gap-5">
            {sections.map((s) => (
              <a
                key={s.id}
                href={`#${s.id}`}
                className="font-mono text-[11px] tracking-[0.16em] text-ink/65 uppercase transition-colors hover:text-cobalt"
              >
                <span className="text-ink/35">{num(s.id)}</span>&nbsp; {s.label}
              </a>
            ))}
          </nav>
          <Link
            to="/"
            className="inline-flex shrink-0 items-center gap-1.5 font-mono text-[11px] tracking-[0.16em] text-ink/65 uppercase transition-colors hover:text-cobalt"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
            <span className="hidden lg:inline">New resume</span>
          </Link>
        </div>
      </header>

      <main id="top" className="mx-auto max-w-7xl px-5 sm:px-8">
        {/* ---------- Hero ---------- */}
        <section className="pt-14 pb-12 sm:pt-20 sm:pb-16">
          <Reveal>
            {!p.name && (
              <p className="font-mono text-[11px] tracking-[0.22em] text-ink/50 uppercase">Portfolio</p>
            )}
            <h1 className="mt-4 font-display text-5xl leading-[1.02] tracking-tight break-all text-ink sm:text-7xl lg:text-8xl">
              {displayName}
            </h1>
            {p.name && p.headline && (
              <p className="mt-5 max-w-2xl text-xl leading-relaxed text-ink/70 sm:text-2xl">{p.headline}</p>
            )}

            {(p.contact.location || p.contact.email || p.contact.phone) && (
              <ul className="mt-8 flex flex-wrap items-center gap-x-3 gap-y-2 font-mono text-xs tracking-wide text-ink/60">
                {p.contact.location && <li>{p.contact.location}</li>}
                {p.contact.location && (p.contact.email || p.contact.phone) && (
                  <li aria-hidden className="text-ink/30">·</li>
                )}
                {p.contact.email && (
                  <li>
                    <a href={`mailto:${p.contact.email}`} className="underline decoration-line underline-offset-4 transition-colors hover:text-cobalt hover:decoration-cobalt">
                      {p.contact.email}
                    </a>
                  </li>
                )}
                {p.contact.email && p.contact.phone && (
                  <li aria-hidden className="text-ink/30">·</li>
                )}
                {p.contact.phone && (
                  <li>
                    <a href={`tel:${p.contact.phone.replace(/\s+/g, "")}`} className="underline decoration-line underline-offset-4 transition-colors hover:text-cobalt hover:decoration-cobalt">
                      {p.contact.phone}
                    </a>
                  </li>
                )}
              </ul>
            )}

            {p.contact.links.length > 0 && (
              <div className="mt-7 flex flex-wrap gap-x-6 gap-y-2">
                {p.contact.links.map((link) => (
                  <a
                    key={link.url}
                    href={link.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-sm font-medium text-ink underline decoration-line underline-offset-4 transition-colors hover:text-cobalt hover:decoration-cobalt"
                  >
                    {link.label}
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
                  </a>
                ))}
              </div>
            )}
          </Reveal>
        </section>

        {/* ---------- 01 About ---------- */}
        {p.about && (
          <section id="about" className="scroll-mt-24 py-14 sm:py-20">
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
              <div className="lg:col-span-3">
                <SectionHeading number={num("about")} title="About" />
              </div>
              <Reveal className="lg:col-span-9">
                <p className="max-w-3xl font-display text-2xl leading-snug text-ink sm:text-[2rem] sm:leading-[1.35]">
                  {p.about}
                </p>
              </Reveal>
            </div>
          </section>
        )}

        {/* ---------- Experience ---------- */}
        {p.experience.length > 0 && (
          <section id="experience" className="scroll-mt-24 py-14 sm:py-20">
            <SectionHeading number={num("experience")} title="Experience" />
            <div className="mt-10 space-y-12">
              {p.experience.map((job, i) => {
                const dates = formatDateRange(job.startDate, job.endDate);
                return (
                  <Reveal key={i} delay={Math.min(i * 0.08, 0.3)}>
                    <article className="grid grid-cols-1 gap-3 sm:grid-cols-12 sm:gap-6">
                      <div className="sm:col-span-3">
                        {dates && <p className="font-mono text-xs tracking-wider text-ink/55 sm:pt-1.5">{dates}</p>}
                        {job.location && (
                          <p className="mt-1 font-mono text-[11px] tracking-wider text-ink/50 uppercase">{job.location}</p>
                        )}
                      </div>
                      <div className="border-l-2 border-line pl-5 sm:col-span-9 sm:border-l-0 sm:pl-0">
                        {job.role && <h3 className="font-display text-2xl text-ink">{job.role}</h3>}
                        {job.company && <p className="mt-1 font-medium text-ink/60">{job.company}</p>}
                        {job.description && <p className="mt-3 leading-relaxed text-ink/70">{job.description}</p>}
                        {job.bullets.length > 0 && (
                          <ul className="mt-3 space-y-2">
                            {job.bullets.map((bullet, j) => (
                              <li key={j} className="flex gap-3 leading-relaxed text-ink/70">
                                <span className="mt-[0.7rem] h-px w-4 shrink-0 bg-ink/35" aria-hidden />
                                <span>{bullet}</span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </article>
                  </Reveal>
                );
              })}
            </div>
          </section>
        )}

        {/* ---------- Projects ---------- */}
        {p.projects.length > 0 && (
          <section id="projects" className="scroll-mt-24 py-14 sm:py-20">
            <SectionHeading number={num("projects")} title="Projects" />
            <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2 md:gap-8 md:pb-10">
              {p.projects.map((project, i) => (
                <Reveal key={i} delay={Math.min(i * 0.08, 0.3)} className={i % 2 === 1 ? "md:translate-y-10" : ""}>
                  <article className="flex h-full flex-col border-t-2 border-ink pt-5">
                    {project.name && <h3 className="font-display text-2xl text-ink">{project.name}</h3>}
                    {project.description && <p className="mt-3 leading-relaxed text-ink/70">{project.description}</p>}
                    {project.technologies.length > 0 && (
                      <p className="mt-5 font-mono text-[11px] leading-relaxed tracking-[0.08em] text-ink/70 uppercase">
                        <span className="text-ink/35">Stack&nbsp;&nbsp;</span>
                        {project.technologies.join(" · ")}
                      </p>
                    )}
                    {project.links.length > 0 && (
                      <div className="mt-auto flex flex-wrap gap-x-5 gap-y-1 pt-6">
                        {project.links.map((link) => (
                          <a
                            key={link.url}
                            href={link.url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-sm font-medium text-ink underline decoration-cobalt decoration-2 underline-offset-4 transition-colors hover:text-cobalt"
                          >
                            {link.label}
                            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
                          </a>
                        ))}
                      </div>
                    )}
                  </article>
                </Reveal>
              ))}
            </div>
          </section>
        )}

        {/* ---------- Skills ---------- */}
        {p.skills.length > 0 && (
          <section id="skills" className="scroll-mt-24 border-t border-line py-14 sm:py-20">
            <SectionHeading number={num("skills")} title="Skills" />
            <div className="mt-10 grid grid-cols-1 gap-x-10 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
              {p.skills.map((group, i) => (
                <Reveal key={`${group.category}-${i}`} delay={Math.min(i * 0.06, 0.3)}>
                  <div className="border-t-2 border-ink pt-4">
                    <h3 className="font-mono text-[11px] font-semibold tracking-[0.18em] text-cobalt uppercase">
                      {group.category}
                    </h3>
                    <p className="mt-3 leading-loose text-ink/75">
                      {group.items.map((item, j) => (
                        <span key={j}>
                          {item}
                          {j < group.items.length - 1 && <span className="text-tangerine"> · </span>}
                        </span>
                      ))}
                    </p>
                  </div>
                </Reveal>
              ))}
            </div>
          </section>
        )}

        {/* ---------- Education ---------- */}
        {p.education.length > 0 && (
          <section id="education" className="scroll-mt-24 border-t border-line py-14 sm:py-20">
            <SectionHeading number={num("education")} title="Education" />
            <div className="mt-8">
              {p.education.map((edu, i) => {
                const dates = formatDateRange(edu.startDate, edu.endDate);
                const title = [edu.degree, edu.field].filter(Boolean).join(", ");
                return (
                  <Reveal key={i} delay={Math.min(i * 0.08, 0.3)}>
                    <article className="flex flex-col gap-1 border-b border-line py-6 last:border-b-0 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6">
                      <div>
                        {title && <h3 className="font-display text-xl text-ink sm:text-2xl">{title}</h3>}
                        {edu.institution && <p className="mt-1 text-ink/65">{edu.institution}</p>}
                        {edu.description && <p className="mt-2 max-w-2xl leading-relaxed text-ink/65">{edu.description}</p>}
                      </div>
                      {dates && <p className="shrink-0 font-mono text-xs tracking-wider text-ink/55">{dates}</p>}
                    </article>
                  </Reveal>
                );
              })}
            </div>
          </section>
        )}

        {/* ---------- Certifications & Achievements ---------- */}
        {(p.certifications.length > 0 || p.achievements.length > 0) && (
          <section id="recognition" className="scroll-mt-24 border-t border-line py-14 sm:py-20">
            <SectionHeading number={num("recognition")} title="Certifications & Achievements" />
            <div className="mt-10 grid grid-cols-1 gap-10 md:grid-cols-2">
              {p.certifications.length > 0 && (
                <div>
                  <h3 className="font-mono text-[11px] font-semibold tracking-[0.18em] text-cobalt uppercase">Certifications</h3>
                  <ul className="mt-4 divide-y divide-line">
                    {p.certifications.map((cert, i) => (
                      <li key={i} className="flex gap-3 py-3.5">
                        <Award className="mt-0.5 h-4 w-4 shrink-0 text-tangerine" aria-hidden />
                        <div>
                          <p className="font-medium text-ink">{cert.name}</p>
                          {(cert.detail || cert.date) && (
                            <p className="mt-0.5 text-sm text-ink/60">
                              {[cert.detail, cert.date].filter(Boolean).join(" · ")}
                            </p>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {p.achievements.length > 0 && (
                <div>
                  <h3 className="font-mono text-[11px] font-semibold tracking-[0.18em] text-cobalt uppercase">Achievements</h3>
                  <ul className="mt-4 divide-y divide-line">
                    {p.achievements.map((item, i) => (
                      <li key={i} className="flex gap-3 py-3.5">
                        <Award className="mt-0.5 h-4 w-4 shrink-0 text-tangerine" aria-hidden />
                        <div>
                          <p className="font-medium text-ink">{item.name}</p>
                          {(item.detail || item.date) && (
                            <p className="mt-0.5 text-sm text-ink/60">
                              {[item.detail, item.date].filter(Boolean).join(" · ")}
                            </p>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </section>
        )}
      </main>

      {/* ---------- Contact: full-width ink section ---------- */}
      {(p.contact.email || p.contact.phone || p.contact.location || p.contact.links.length > 0) && (
        <section id="contact" className="scroll-mt-24 bg-ink text-paper">
          <div className="mx-auto max-w-7xl px-5 py-16 sm:px-8 sm:py-24">
            <SectionHeading number={num("contact")} title="Contact" dark />
            {p.contact.email ? (
              <Reveal>
                <a
                  href={`mailto:${p.contact.email}`}
                  className="mt-10 block font-display text-3xl leading-tight break-all text-paper underline decoration-cobalt decoration-4 underline-offset-8 transition-colors duration-300 hover:text-cobalt sm:text-5xl lg:text-6xl"
                >
                  {p.contact.email}
                </a>
              </Reveal>
            ) : (
              <Reveal>
                <p className="mt-10 font-display text-3xl text-paper sm:text-5xl">Say hello</p>
              </Reveal>
            )}

            <div className="mt-12 flex flex-wrap items-center gap-x-8 gap-y-3 border-t border-paper/20 pt-8">
              {p.contact.phone && (
                <a href={`tel:${p.contact.phone.replace(/\s+/g, "")}`} className="inline-flex items-center gap-2 font-mono text-xs tracking-wide text-paper/75 transition-colors hover:text-tangerine">
                  <Phone className="h-4 w-4" aria-hidden /> {p.contact.phone}
                </a>
              )}
              {p.contact.location && (
                <span className="inline-flex items-center gap-2 font-mono text-xs tracking-wide text-paper/75">
                  <MapPin className="h-4 w-4" aria-hidden /> {p.contact.location}
                </span>
              )}
              {p.contact.links.map((link) => (
                <a
                  key={link.url}
                  href={link.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full border border-paper/30 px-4 py-1.5 text-sm font-medium text-paper transition-all duration-300 hover:-translate-y-0.5 hover:border-tangerine hover:text-tangerine"
                >
                  {link.label}
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
                </a>
              ))}
            </div>
          </div>
        </section>
      )}

      <footer className="bg-ink text-paper">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-3 border-t border-paper/15 px-5 py-6 sm:flex-row sm:items-center sm:px-8">
          <p className="font-display text-base">
            {displayName}<span className="text-tangerine">.</span>
          </p>
          <p className="font-mono text-[10px] tracking-[0.18em] text-paper/45 uppercase">
            Composed from a resume with Resumora
          </p>
        </div>
      </footer>
    </div>
  );
}
