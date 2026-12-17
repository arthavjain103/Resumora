# Resumora — frontend

React + Vite + TypeScript + Tailwind CSS v4, Framer Motion, Lucide icons, React Router.

## Run

```bash
npm install
npm run dev        # http://localhost:5173  (proxies /api to http://localhost:8000)
npm run build      # type-check + production build
```

## Preview without the backend

Set `VITE_USE_MOCK_DATA=true` in `.env.local` (see `.env.example`) and the upload
flow returns a synthetic demo portfolio instead of calling the API. Dev only.

## How it fits together

| File | Job |
| --- | --- |
| `src/lib/types.ts` | The portfolio contract shared with the backend |
| `src/lib/normalize.ts` | Defensive cleanup of API payloads (aliases, link/domain fixes, drop empties) |
| `src/lib/api.ts` | `POST /api/generate`, `{ code, message }` errors, dev mock |
| `src/components/Dropzone.tsx` | Upload states: idle / drag-over / selected / error, keyboard accessible |
| `src/components/ProcessingOverlay.tsx` | Full-screen scan-line processing state, no fake percentages |
| `src/components/PaperVisual.tsx` | Hero visual: paper resume morphs into a mini portfolio (HTML/CSS) |
| `src/components/CurvedLoop.tsx` | Curved draggable marquee divider (SVG text on an arc) |
| `src/components/DropletLens.tsx` | WebGL droplet that roams/follows the pointer and magnifies the headline |
| `src/pages/LandingPage.tsx` | `/` — hero, upload, CTA, How it works |
| `src/pages/PortfolioPage.tsx` | `/portfolio` — renders real sections only, renumbered, empty ones hidden |

The result is kept in `sessionStorage`, so `/portfolio` survives a refresh in the same tab.
Production: set `VITE_API_BASE_URL` to the backend origin (in dev, Vite proxies `/api`).
