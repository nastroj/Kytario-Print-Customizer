# Kytario Print Customizer

## Commands

- Use Node.js 22.18+ (also required by `package.json`).
- Install: `npm ci`
- Development server: `npm run dev` (Express + Vite at `http://localhost:3000`; API proxy: `/api/proxy/kytario`)
- Production preview: `npm run preview` (builds, then serves at `http://localhost:4173`)
- Build: `npm run build`
- TypeScript check: `npm run lint`
- ESLint: `npm run lint:eslint`
- Prettier check/write: `npm run format:check` / `npm run format`
- Tests: `npm test`
- Test watch mode: `npm run test:watch`
- Run one test file: `npm test -- src/utils/normalizeSongbook.test.ts`
- Run one test by name: `npm test -- src/utils/normalizeSongbook.test.ts -t "does not duplicate API songs"`
- Clean generated directories: `npm run clean`

Vitest is configured in `vite.config.ts` to run `src/**/*.test.{ts,tsx}` in the Node environment.

## Architecture

This is a React 19/TypeScript/Vite single-page app, with an Express server used for local/full-stack hosting and static deployment support.

- `src/App.tsx` owns the main application state and import workflow. It coordinates URL/file/paste/ZIP imports, draft/applied print settings, `viewMode` (`'print' | 'reading'`), `readingFontSize`, compact toolbar state (`isReadMode`), offline library state, and song selection.
- `src/components/` contains the UI. `src/components/sidebar/` is split into print-setting sections; `src/components/import/` contains the three import panels; `src/components/BottomToolbar.tsx` renders the responsive floating bottom toolbar (one-tap target `Read`/`Print` switch, auto-compact stage bar in Reading mode, and two wrapping rows without horizontal scrolling).
- `src/components/SongbookPreview.tsx` and `src/components/SongDisplay.tsx` render both preview modes:
  - **Print Mode**: Fixed sheet/N-up pages (`VirtualPage`, covers, ToC) sharing layout, smart-fit, headings, and margin behavior with native PDF output.
  - **Reading Mode**: Windowed vertical feed (`ReadingSongFeed`) of single-column, variable-height song pages driven by CSS custom properties (`--reading-lyrics-size`, etc.) for instant `A-`/`A+` font scaling, bypassing `useSmartFit` and column balancing.
- `src/utils/layoutEngine.ts`, `src/utils/songParser.ts`, `src/utils/layoutConstants.ts`, `src/utils/songHeading.ts`, and `src/utils/wordChordGroups.ts` form the shared layout, heading (title + artist without tonal key), and chord-grouping pipeline.
- `src/workers/pdfWorker.ts` generates native PDFs with `pdf-lib`; `src/hooks/useBackgroundPdfGenerator.ts` starts, monitors, cancels, and caches the worker output.
- `src/workers/importWorker.ts`, `src/hooks/useImportWorker.ts`, and `src/utils/zipParser.ts` handle off-thread JSON and multi-project ZIP archive parsing.
- `src/utils/normalizeSongbook.ts` and `src/utils/normalizeSong.ts` convert varied Kytario/API/AST payloads into `SongbookData`/`Song`. `src/utils/safeParseSongbook.ts` is the repair pipeline for pasted/truncated/NDJSON JSON. The raw-import contracts live in `src/types/rawSongbook.ts`.
- `src/utils/storage.ts` uses localStorage for small songbooks and IndexedDB for large songbooks and cached PDFs.
- `src/utils/api.ts` and `src/utils/urlSlug.ts` handle Kytario URL extraction, reserved-route filtering, and proxy/relay fallback; `server.ts` implements the same import proxy for Express deployments; `cloudflare-worker.js` provides it for static hosts such as GitHub Pages.
- `vite.config.ts` adds Tailwind, React, PWA/Workbox, GitHub Pages SPA fallback, chunking, base-path handling, and package-version injection.

Print-mode preview and PDF paths must remain behaviorally aligned. Layout code used in both paths belongs in `src/utils/`; changes to parsing, smart fit, headings, margins, column balancing, or page geometry should be covered in both DOM and worker consumers.

## Repository Conventions

- Keep print settings defined in `src/types.ts` and defaults/Reading Mode bounds in `src/config/constants.ts`. Persistence sanitization belongs in `src/utils/draftSettingsStorage.ts`; storage keys belong in `STORAGE_KEYS`.
- For raw imported JSON, use `JsonValue`, `RawLike`, `RawSongbookLike`, and helpers such as `isRecord`, `asRecord`, `rawString`, and `rawNumber` in `src/types/rawSongbook.ts`. Do not introduce unchecked casts at untrusted import boundaries.
- `src/utils.ts` is a compatibility barrel for JSON repair, normalization, ChordPro conversion, URL helpers, headings, word-chord grouping, and safe parsing. Add focused implementations under `src/utils/` and re-export them from this barrel when existing consumers are expected to import through it.
- Shared page geometry and print margins use `getPageMargins()`; account for `bookMode` inner/outer margins and alternating page sides rather than only single left/right values.
- Keep Reading Mode rendering fast: rely on windowing (`ReadingSongFeed`), CSS custom properties on `#reading-mode-feed`, and pre-measured ratio chord margins rather than triggering `useSmartFit` or layout reflows on font-size changes. Keep section marker struts free of `overflow-hidden` so Flexbox baseline alignment stays exact.
- Keep reserved Kytario route filtering aligned across `src/utils/urlSlug.ts`, `src/utils/api.ts`, `server.ts`, and `cloudflare-worker.js`—only filter genuine reserved system/portal paths, never generic words that can be user songbooks (e.g., `/pisnicky`, `/songbook`).
- Parsed song sections should use the precomputed `ParsedLine` width aggregates in layout loops. Avoid reparsing lyric markup or using fresh regex-heavy calculations in smart-fit/search hot paths.
- PDF worker messages and payload types are declared in `src/workers/pdfWorker.ts`. Worker APIs and progress phases must stay in sync with `src/hooks/useBackgroundPdfGenerator.ts`.
- LocalStorage and IndexedDB cache behavior is intentional: large songbooks go to IndexedDB and small songbooks may also receive a localStorage mirror. Preserve cache eviction and PDF-fingerprint behavior when changing storage.
- Environment variables are `BASE_PATH`, `DISABLE_HMR`, and `VITE_KYTARIO_PROXY_URL`; see `.env.example`, `vite.config.ts`, `server.ts`, and `vercel.json`. `APP_VERSION` is injected from `package.json` and should not be maintained separately.
- PWA and deployment behavior is significant: `vite.config.ts` owns the service worker/base configuration, and `vercel.json` configures production Vercel deployment. Do not commit `dist/`, `dev-dist/`, or `coverage/`.
- The Cloudflare proxy is plain JavaScript (`cloudflare-worker.js`) with a separate lint override. `ALLOWED_ORIGINS` is an environment variable for custom deployment domains.
