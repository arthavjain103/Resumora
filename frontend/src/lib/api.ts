import { normalizePortfolio } from "./normalize";
import type { Portfolio } from "./types";

// Empty in dev: Vite proxies /api -> http://localhost:8000 (see vite.config.ts).
// In production set VITE_API_BASE_URL to the backend origin, e.g. https://… .
const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? "";
const USE_MOCK = import.meta.env.VITE_USE_MOCK_DATA === "true";

export class ApiError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

/**
 * Sends the PDF to POST /api/generate and returns a normalized Portfolio.
 * Throws ApiError with the backend's { code, message } on failure.
 */
export async function generatePortfolio(file: File): Promise<Portfolio> {
  if (USE_MOCK) {
    // Dev-only: lets you preview the portfolio UI before the backend runs.
    await new Promise((resolve) => setTimeout(resolve, 2200));
    return normalizePortfolio(MOCK_PORTFOLIO);
  }

  const form = new FormData();
  form.append("file", file);

  let response: Response;
  try {
    response = await fetch(`${API_BASE}/api/generate`, { method: "POST", body: form });
  } catch {
    throw new ApiError(
      "NETWORK_ERROR",
      "Could not reach the server. Is the backend running on port 8000?",
    );
  }

  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }

  if (!response.ok) {
    const err = (body ?? {}) as { code?: string; message?: string };
    throw new ApiError(
      err.code ?? `HTTP_${response.status}`,
      err.message ?? "Something went wrong while reading your resume. Please try again.",
    );
  }

  return normalizePortfolio(body);
}

// Synthetic demo persona, used ONLY when VITE_USE_MOCK_DATA=true.
// Mirrors /demo-resume.pdf so frontend and backend can be tested independently.
const MOCK_PORTFOLIO = {
  name: "Aarav Mehta",
  headline: "Product Engineer building calm, fast web apps",
  about:
    "Software engineer with five years of experience shipping consumer web products, from early prototypes to services used by millions. I care about readable code, honest metrics, and interfaces that respect the reader's time.",
  contact: {
    email: "aarav.mehta@example.com",
    phone: "+91 98200 00000",
    location: "Bengaluru, India",
    links: [
      { label: "GitHub", url: "https://github.com/aaravmehta" },
      { label: "LinkedIn", url: "https://www.linkedin.com/in/aaravmehta" },
      { label: "Website", url: "https://aaravmehta.dev" },
    ],
  },
  skills: {
    Frontend: ["React", "TypeScript", "Tailwind CSS", "Vite"],
    Backend: ["Python", "FastAPI", "PostgreSQL", "Redis"],
    Tools: ["Git", "Docker", "Linux"],
  },
  experience: [
    {
      role: "Senior Software Engineer",
      company: "Northwind Labs",
      location: "Bengaluru",
      startDate: "2022",
      endDate: "Present",
      description: null,
      bullets: [
        "Led the rebuild of the customer dashboard in React and TypeScript, cutting load time by 40%.",
        "Designed the API layer used by web and mobile clients serving 2M monthly users.",
      ],
    },
    {
      role: "Software Engineer",
      company: "Craftbase Studio",
      location: "Pune",
      startDate: "2020",
      endDate: "2022",
      description: null,
      bullets: ["Built marketing sites and internal tools for 15 clients across fintech and retail."],
    },
  ],
  education: [
    {
      degree: "B.Tech, Computer Science",
      institution: "Institute of Technology, Pune",
      field: null,
      startDate: "2016",
      endDate: "2020",
      description: null,
    },
  ],
  projects: [
    {
      name: "PaperTrail",
      description: "A reading-list app that turns saved articles into a weekly digest email.",
      technologies: ["React", "FastAPI", "PostgreSQL"],
      links: [{ label: "GitHub", url: "https://github.com/aaravmehta/papertrail" }],
    },
    {
      name: "LedgerLite",
      description: "Personal budgeting dashboard with local-first storage.",
      technologies: ["TypeScript", "Vite"],
      links: [],
    },
  ],
  certifications: [
    { name: "AWS Certified Solutions Architect — Associate", issuer: "Amazon Web Services", date: "2023" },
  ],
  achievements: [{ name: "Best Performance Award", detail: "Northwind Labs, 2023" }],
};
