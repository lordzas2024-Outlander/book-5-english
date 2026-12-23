# English Lab — SPEC

Frontend-only study app (TanStack Start + React 19 + Tailwind v4) for English File 5 Workbook exercises.
No backend, no login: progress lives in localStorage (`english-lab-progress`), with JSON export/import backup.

## Data
- Units: `src/data/*.json` (1A, 1B, 2A, 2B, R1-2, 3A, 3B); exercises are `choice` or `gap`, optional `example`, `struck`, `explanation`.
- Progress per exercise key `${unit}:${id ?? question}` → attempts, correctAttempts, incorrectAttempts, pendingReview.

## Screens / flows
- Home (`EnglishLab.tsx`): sticky header (level badge + global %), hero with quick session (10) and error review,
  **Panel de progreso general** (global % superados, superados/total, hechos, precisión, unidades al 100%, level badge, review shortcut),
  colourful unit cards (theme per unit in `src/lib/unitTheme.ts`) with Empezar/Continuar, Reiniciar, Sesión de 10, Modo examen; backup section.
- Unit view: filters (bloque/tipo), exercise navigator, exercise card (choice/gap), hints, animated feedback (pop on correct, shake on wrong).
- StudySession (`StudySession.tsx`): quick session or exam (graded on submit), summary with stats; confetti on 100%.

## Design
"Colorido y divertido": Outfit (headings) + Plus Jakarta Sans (body) via Google Fonts link in `__root.tsx`;
tactile 3D buttons (`.btn3d*` in styles.css), keyframes lab-fade-up/shake/pop/shimmer/float/confetti. UI fully in Spanish; exercise content in English.

## Env notes
- `vite.config.ts` honours `PORT` outside Lovable sandbox (Emergent preview uses 3000). `/app/frontend` is a symlink to `/app` for supervisor.
