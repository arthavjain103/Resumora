# Resumora — “Your resume, reimagined.”

Turn a PDF resume into a premium portfolio website with zero manual data entry.
Upload a PDF → the backend extracts its text, embedded links and contact
details, structures the content (Groq LLM, or an offline heuristic fallback),
verifies every key fact against the source text, and the frontend renders a
real, editorial portfolio page at `/portfolio`.

![Landing](screenshots/landing.png)
![Portfolio](screenshots/portfolio.jpg)
![Portfolio2](screenshots/portfolio3.png)

## Repo layout

```
frontend/          React + Vite + TypeScript + Tailwind, Framer Motion, Lucide
backend/           FastAPI (app/ package), PyMuPDF, Groq, Pydantic v2
demo-resume.pdf    Synthetic resume for demos/tests (regenerate: see below)
screenshots/       Landing + generated portfolio captures
.env.example       Every configurable setting, annotated
```

## Quick start

### Backend (port 8000)

```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate   |   macOS/Linux: source .venv/bin/activate
pip install -r requirements-dev.txt   # runtime + pytest deps (or requirements.txt)
cp .env.example .env                  # set GROQ_API_KEY to enable LLM structuring
uvicorn app.main:app --reload --port 8000
```

Without `GROQ_API_KEY` the API still runs end-to-end in **offline mode**:
regex contact extraction + a deterministic, extractive heuristic parser (see
Architecture). `GET /api/health` reports `"llmEnabled": false` in that mode.

### Frontend (port 5173)

```bash
cd frontend
npm install
npm run dev
```

In dev, Vite proxies `/api` → `http://localhost:8000` (see
`frontend/vite.config.ts`), so no frontend env is needed. For production set
`VITE_API_BASE_URL` to the backend origin. To preview the UI with no backend
at all: `VITE_USE_MOCK_DATA=true` in `frontend/.env.local`.

### Try it

Open http://localhost:5173, drop `demo-resume.pdf` (repo root), click
**Generate portfolio**. You’ll land on Aarav Mehta’s generated portfolio.

Regenerate the demo PDF any time: `cd backend && python -m scripts.make_demo_pdf`

### Tests

```bash
cd backend && python -m pytest tests -q     # 16 tests, offline, no key needed
cd frontend && npm run build                # type-check + production build
```

## API

| Endpoint | Description |
| --- | --- |
| `GET /api/health` | `{"status": "ok", "llmEnabled": bool}` |
| `POST /api/generate` | multipart `file` (PDF ≤ 5 MB) → portfolio JSON |

Successful response (all fields optional/empty when absent from the resume):

```json
{
  "name": "string|null", "headline": "string|null", "about": "string|null",
  "contact": {"email": null, "phone": null, "location": null,
              "links": [{"label": "GitHub", "url": "https://…"}]},
  "skills": [{"category": "Frontend", "items": ["React"]}],
  "experience": [{"role": null, "company": null, "location": null,
                  "startDate": null, "endDate": null, "description": null, "bullets": []}],
  "education": [{"degree": null, "institution": null, "field": null,
                 "startDate": null, "endDate": null, "description": null}],
  "projects": [{"name": null, "description": null, "technologies": [], "links": []}],
  "certifications": [{"name": "…", "detail": null, "date": null}],
  "achievements": [{"name": "…", "detail": null, "date": null}]
}
```

Errors are always `{"code": "...", "message": "..."}`:

| code | HTTP | when |
| --- | --- | --- |
| `INVALID_FILE_TYPE` | 415 | wrong extension/MIME, or `%PDF-` magic bytes missing |
| `FILE_TOO_LARGE` | 413 | over `MAX_FILE_MB` (default 5) |
| `EMPTY_FILE` | 422 | zero-byte upload |
| `CORRUPTED_PDF` | 422 | PyMuPDF cannot open/parse the file |
| `PASSWORD_PROTECTED` | 422 | encrypted PDF |
| `SCANNED_PDF_NO_TEXT` | 422 | no extractable text layer (scanned image) |
| `NOT_A_RESUME` | 422 | text lacks contact info + resume section signals |
| `LLM_TIMEOUT` | 504 | Groq call timed out |
| `LLM_RATE_LIMITED` | 429 | Groq rate limit |
| `LLM_INVALID_RESPONSE` | 502 | invalid JSON/schema twice (one retry) |
| `LLM_AUTH_ERROR` / `LLM_ERROR` | 502 | bad key / other LLM failure |

## Configuration (backend `.env`)

| variable | default | notes |
| --- | --- | --- |
| `GROQ_API_KEY` | _(empty)_ | empty ⇒ offline heuristic mode |
| `GROQ_MODEL` | `llama-3.3-70b-versatile` | any Groq chat model name |
| `LLM_TIMEOUT_SECONDS` | `30` | per-call timeout |
| `MAX_FILE_MB` | `5` | upload cap |
| `CORS_ORIGINS` | `http://localhost:5173,…` | comma-separated |
| `LOG_LEVEL` | `INFO` | |

Secrets live only in `.env` (git-ignored); nothing is hardcoded.

## Architecture & key decisions

![Resumora architecture](screenshots/architecture.png)
*Request flow (frontend → backend → Groq) with the key optimizations marked.
Editable source: `architecture.excalidraw` (open at excalidraw.com); identical
render in `architecture.svg`.*

**Code splitting / lazy loading (backend).** The app is a package of small
modules (`backend/app/`): `config`, `errors`, `schemas`, `pdf_parser`,
`regex_extractor`, `llm_service`, `heuristic_extractor`, `pipeline`,
`routes/{health,generate}`, `main` (app factory). Heavy dependencies load
late: PyMuPDF is imported inside `parse_pdf()`, and the Groq SDK + client are
built on first use and cached (`lru_cache`) — so boot and `/api/health` stay
instant and failure-isolated. CPU-bound parsing and the sync Groq call run in
a thread (`asyncio.to_thread`) off the event loop; uploads are streamed in
1 MiB chunks with a hard size cap instead of being buffered whole.

**Pipeline** (`pipeline.py`): validate → PyMuPDF text + embedded links →
regex contact extraction → resume-likeness check → structure (Groq, else
heuristic) → anti-hallucination pass → respond. Routes stay thin.

**Anti-hallucination.** (1) The LLM prompt demands extraction-only JSON,
`null`/`[]` for anything missing, and treats resume text as untrusted data
(instructions inside it are ignored). (2) Regex + embedded-link contact facts
**override** LLM contact output; LLM links survive only if their URL appears
in the source. (3) Post-verification drops companies, institutions, project
names, skills and certifications that don’t appear in the resume text.

**Offline fallback** (`heuristic_extractor.py`). With no Groq key, a
deterministic section parser structures the same schema from the same text —
extractive only, so it cannot invent facts either. It powers the demo and CI.

**Frontend** is deliberately boring: React Router (`/` landing, `/portfolio`
renderer), a defensive normalize layer (`lib/normalize.ts`) that tolerates
API shape drift, `sessionStorage` so `/portfolio` survives refresh, and
Framer Motion reveals that respect `prefers-reduced-motion`. Landing is the
black “night” theme; generated portfolios are paper-themed by design.

## Tech stack

- Frontend: React 19, Vite, TypeScript, Tailwind CSS v4, Framer Motion, Lucide, React Router
- Backend: Python 3.12, FastAPI, Pydantic v2, pydantic-settings, Uvicorn
- PDF: PyMuPDF (text + link annotations) · LLM: Groq (model via env) · Regex: stdlib `re`
- No database, no auth — stateless per request, exactly as specified.
