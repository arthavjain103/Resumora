import type {
  ContactLink,
  EducationItem,
  ExperienceItem,
  NamedItem,
  Portfolio,
  ProjectItem,
  SkillGroup,
} from "./types";

// The backend is the source of truth, but field names / shapes can drift
// between LLM output and regex extraction. normalizePortfolio() turns any
// plausible API payload into our strict Portfolio type and drops empties,
// so the renderer never has to guess. It never invents values.

type Raw = Record<string, unknown>;

function str(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function pick(obj: Raw, keys: string[]): unknown {
  for (const key of keys) {
    if (obj[key] !== undefined && obj[key] !== null && obj[key] !== "") return obj[key];
  }
  return undefined;
}

function strList(value: unknown): string[] {
  if (typeof value === "string") {
    const s = value.trim();
    return s ? [s] : [];
  }
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (const item of value) {
    if (typeof item === "string" && item.trim()) out.push(item.trim());
    else if (item && typeof item === "object") {
      const o = item as Raw;
      const text = str(pick(o, ["name", "title", "label", "text", "value"]));
      if (text) out.push(text);
    }
  }
  return out;
}

function labelFromUrl(url: string): string {
  try {
    const host = new URL(url).hostname.replace(/^www\./, "");
    const name = host.split(".")[0];
    return name ? name[0].toUpperCase() + name.slice(1) : url;
  } catch {
    return url;
  }
}

function toHref(url: string): string | null {
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (/^(https?:|mailto:|tel:)/i.test(trimmed)) return trimmed;
  if (trimmed.startsWith("www.")) return `https://${trimmed}`;
  // Bare domains like github.com/user
  if (/^[a-z0-9-]+(\.[a-z]{2,})(\/|$)/i.test(trimmed)) return `https://${trimmed}`;
  return null;
}

export function toLink(value: unknown): ContactLink | null {
  if (typeof value === "string") {
    const href = toHref(value);
    return href ? { label: labelFromUrl(href), url: href } : null;
  }
  if (value && typeof value === "object") {
    const o = value as Raw;
    const rawUrl = str(pick(o, ["url", "href", "link", "value"]));
    if (!rawUrl) return null;
    const href = toHref(rawUrl);
    if (!href) return null;
    const label = str(pick(o, ["label", "title", "name", "text", "platform"])) ?? labelFromUrl(href);
    return { label, url: href };
  }
  return null;
}

function linkList(value: unknown): ContactLink[] {
  if (!Array.isArray(value)) {
    const single = toLink(value);
    return single ? [single] : [];
  }
  const seen = new Set<string>();
  const out: ContactLink[] = [];
  for (const item of value) {
    const link = toLink(item);
    if (link && !seen.has(link.url)) {
      seen.add(link.url);
      out.push(link);
    }
  }
  return out;
}

function normalizeSkills(value: unknown): SkillGroup[] {
  if (Array.isArray(value)) {
    const groups: SkillGroup[] = [];
    for (const item of value) {
      if (typeof item === "string" && item.trim()) {
        groups.push({ category: "Skills", items: [item.trim()] });
      } else if (item && typeof item === "object") {
        const o = item as Raw;
        const category = str(pick(o, ["category", "label", "group", "name", "title"])) ?? "Skills";
        const items = strList(pick(o, ["items", "skills", "values", "list"]));
        if (items.length) groups.push({ category, items });
      }
    }
    // Merge duplicate categories (e.g. flat strings under "Skills")
    const merged = new Map<string, SkillGroup>();
    for (const g of groups) {
      const existing = merged.get(g.category);
      if (existing) existing.items.push(...g.items);
      else merged.set(g.category, { ...g });
    }
    return [...merged.values()];
  }
  if (value && typeof value === "object") {
    return Object.entries(value as Raw)
      .map(([category, items]) => ({ category, items: strList(items) }))
      .filter((g) => g.items.length > 0);
  }
  return [];
}

function dateRange(obj: Raw): { startDate: string | null; endDate: string | null } {
  return {
    startDate: str(pick(obj, ["startDate", "start_date", "start", "from"])),
    endDate: str(pick(obj, ["endDate", "end_date", "end", "to"])),
  };
}

function normalizeExperience(value: unknown): ExperienceItem[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((i) => i && typeof i === "object")
    .map((i) => {
      const o = i as Raw;
      const bulletsRaw = pick(o, ["bullets", "highlights", "responsibilities", "achievements"]);
      return {
        role: str(pick(o, ["role", "title", "position", "jobTitle", "job_title"])),
        company: str(pick(o, ["company", "organization", "organisation", "employer"])),
        location: str(o.location),
        ...dateRange(o),
        description: str(pick(o, ["description", "summary", "details"])),
        bullets: strList(bulletsRaw),
      };
    })
    .filter((e) => e.role || e.company || e.description || e.bullets.length);
}

function normalizeEducation(value: unknown): EducationItem[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((i) => i && typeof i === "object")
    .map((i) => {
      const o = i as Raw;
      return {
        degree: str(pick(o, ["degree", "title", "qualification"])),
        institution: str(pick(o, ["institution", "university", "school", "college"])),
        field: str(pick(o, ["field", "major", "fieldOfStudy", "course"])),
        ...dateRange(o),
        description: str(pick(o, ["description", "details", "summary"])),
      };
    })
    .filter((e) => e.degree || e.institution);
}

function normalizeProjects(value: unknown): ProjectItem[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((i) => i && typeof i === "object")
    .map((i) => {
      const o = i as Raw;
      const links = linkList(pick(o, ["links", "urls"]));
      for (const key of ["link", "url", "github", "liveUrl", "live_url", "website"]) {
        const link = toLink(o[key]);
        if (link && !links.some((l) => l.url === link.url)) {
          links.push({ ...link, label: key === "github" ? "GitHub" : link.label });
        }
      }
      return {
        name: str(pick(o, ["name", "title", "project"])),
        description: str(pick(o, ["description", "summary", "details"])),
        technologies: strList(pick(o, ["technologies", "techStack", "tech_stack", "tech", "stack", "tags"])),
        links,
      };
    })
    .filter((p) => p.name || p.description);
}

function normalizeNamed(value: unknown): NamedItem[] {
  if (!Array.isArray(value)) return [];
  const out: NamedItem[] = [];
  for (const item of value) {
    if (typeof item === "string" && item.trim()) {
      out.push({ name: item.trim(), detail: null, date: null });
    } else if (item && typeof item === "object") {
      const o = item as Raw;
      const name = str(pick(o, ["name", "title", "certification", "achievement"]));
      if (!name) continue;
      out.push({
        name,
        detail: str(pick(o, ["issuer", "organization", "organisation", "description", "details"])),
        date: str(pick(o, ["date", "year", "issued"])),
      });
    }
  }
  return out;
}

export function normalizePortfolio(raw: unknown): Portfolio {
  const data = (raw && typeof raw === "object" ? raw : {}) as Raw;
  const contact = (data.contact && typeof data.contact === "object" ? data.contact : {}) as Raw;

  return {
    name: str(data.name),
    headline: str(pick(data, ["headline", "title", "role", "tagline"])),
    about: str(pick(data, ["about", "summary", "bio", "objective"])),
    contact: {
      email: str(pick(contact, ["email", "emailAddress"])),
      phone: str(pick(contact, ["phone", "phoneNumber", "telephone"])),
      location: str(pick(contact, ["location", "address"])),
      links: linkList(contact.links),
    },
    skills: normalizeSkills(data.skills),
    experience: normalizeExperience(data.experience),
    education: normalizeEducation(data.education),
    projects: normalizeProjects(data.projects),
    certifications: normalizeNamed(data.certifications),
    achievements: normalizeNamed(data.achievements),
  };
}

export function initialsOf(name: string | null): string {
  if (!name) return "R";
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return parts
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join("");
}

export function formatDateRange(start: string | null, end: string | null): string | null {
  if (start && end) return `${start} — ${end}`;
  return start ?? end;
}
