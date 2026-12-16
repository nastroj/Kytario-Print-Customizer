# Release Notes

## v1.9.9 - 2026-12-16

### Responsive Reading Mode, Mobile Fullscreen & Print Fixes, and Deploy-Only PWA Auto-Updates

- **Responsive Reading Mode Layout**: Updated Reading Mode song rendering to adapt cleanly to display size and orientation across desktop and mobile viewports.
- **Fullscreen State Synchronization**: Fixed mobile and desktop fullscreen exit handling so the fullscreen toolbar toggle reliably returns to its inactive state when leaving fullscreen.
- **Print Mode & CSS Isolation Fixes**: Fixed Reading-to-Print mode transitions, N-up sheet scroll resolution, windowed mounting on large songbooks, and isolated `@media screen` fullscreen rules from `@media print`.
- **Deploy-Only PWA Auto-Reload & Strict `sw.js` No-Cache Headers**: Added `no-cache, no-store, must-revalidate`, `Pragma: no-cache`, and `Expires: 0` headers for `/sw.js` and HTML entrypoints in both `vercel.json` and `server.ts`, alongside automatic Service Worker update checks that trigger a single reload only when a new build replaces an active Service Worker.

---

## v1.9.8 - 2026-12-15

### Read Mode Icon & Active State, Danger Button Clarity & Progress Bar Polish

- **Redesigned Read Mode Button & Active State**: Replaced the view toggle icon with an intuitive eye icon (`EyeIcon`) and maintained the active blue state when in Reading mode.
- **Enhanced Danger Button Contrast**: Standardized confirmation dialog danger buttons to display in clear red text and background styling by default with a subtle hover transition.
- **Stabilized PDF Progress Bar & Modal Header**: Fixed progress bar visibility and width jumps during background PDF compilation, and streamlined the modal header for clean counter display.

---

## v1.9.7 - 2026-12-07

### Song Navigation, Centered Mobile Toolbar & Vercel Deployment

- **One-Tap Song Navigation Buttons (`<` and `>`)**: Added previous and next song navigation controls immediately to the right of the "Go to Top" button in the floating bottom toolbar. Smoothly scrolls the virtualized preview to the adjacent song and automatically handles boundary states (disabled at first or last song).
- **Centered Floating Bottom Toolbar on Mobile**: Balanced and centered both rows of the Material 3 bottom floating toolbar on mobile and compact viewports (`< 480px`) using `items-center` and `mx-auto` alignment.
- **Production Deployment to Vercel**: Configured deployment target and live links for [kytario-print-customizer.vercel.app](https://kytario-print-customizer.vercel.app) with optimized serverless API proxies via `api/proxy.ts` and `vercel.json`.

---

## v1.9.6 - 2026-11-13

### Windows 11–Style Color Picker & Periodic Draft Auto-Save

- **Touch-Friendly Windows 11–Style Color Picker**: Replaced the native browser `<input type="color">` dialog with a custom color picker modal tailored for Android touchscreens and desktop control. Includes a 2D saturation/brightness spectrum pad with pointer capture (`touch-action: none`), full-width hue slider, Old/New split preview (tap Old to revert), editable `#HEX` input with one-tap copy, switchable `RGB` / `HSV` numeric inputs, 16 curated print-safe swatches, 8 recent colors persisted in `localStorage`, and a one-tap **Default** reset action.
- **Expanded Android Tap Targets**: Updated typography color rows and accent color cards (`Markers`, `Verse Line`, `Refrain Line`, `Separator`, `ToC Authors`, `ToC Page Nums`) so tapping either the label or swatch opens the color picker for that element.
- **Periodic Draft Settings Auto-Save & Crash Recovery**: Automatically saves unapplied print settings drafts to `localStorage` (`kytario-draft-settings-v2`) every 5 seconds—and immediately on tab hide, `pagehide`, or `beforeunload`—restoring unsaved changes with a recovery banner after an unexpected tab crash or reload and clearing the draft snapshot upon Apply, Save, Discard, or Reset.

---

## v1.9.5 - 2026-11-13

### Project Songbook Discovery, Playlist Support, Extended Route Title Extraction & Cache Fixes

- **Project Page Songbook Discovery & Chooser Modal**: When `kytario.com/<token>` does not exist (or when opening `/projects/<token>` / `/cs/projekty/<token>`), looks up the project page, extracts songbook anchor links directly from HTML content (without requiring embedded JSON), imports single-songbook projects automatically, and opens a songbook selection modal when multiple songbooks are found.
- **Playlist Support (`?playlist=` & `/playlists/<token>`)**: Added full playlist extraction and song merging (preserving playlist order, capo, transposition, and combined songbook/playlist title) in the Cloudflare Worker, Express proxy, and client fallback relays.
- **Title Extraction & Locale Route Hardening**: Extended `isPageForKytarioToken` and slug parsing to support `/songbook(s)/`, `/zpevnik(y)/`, `/pisnicka|pisnicky/`, `/projects/`, `/cs/projekty/`, `/song/`, and `/cs/skladba/` after locale segments (`cs`, `sk`, `en`, `de`, `pl`); added browser `User-Agent` headers, full HTML metadata fallback (`<h1>`, `og:title`, `twitter:title`, `<title>`, JSON-LD), and `no-store` Cache-Control on unresolved fallback titles.
- **Title Fetch Diagnostics**: Added `X-Kytario-Title-Source` and `X-Kytario-Title-Debug` CORS-exposed headers, `?debug=1` probe breakdown in the Cloudflare Worker, and `[Kytario Title Debug]` DevTools console logging on fallback titles.
- **Complete "Forget" Cache Cleanup**: Updated the "Forget" action on the remembered-songbook prompt to clear `localStorage`, IndexedDB cached songbook/PDF entries, and the corresponding IndexedDB offline library record.
- **Deployment & Build Stability**: Added `render.yaml` Blueprint with `engines.node >= 22.18.0` for Render deployment and deduplicated React in Vite (`resolve.dedupe` & `optimizeDeps.include`).

---

## v1.9.4 - 2026-11-12

### Compact Uniform Table of Contents, Full Offline PWA, Parallel URL Imports & Preview UX

- **Compact & Consistent Table of Contents (ToC)**: Removed the secondary `"Table of Contents..."` line and `(continued)` suffix, and unified subsequent ToC page headers (matching page 1 font size and spacing, with the header underline removed) across both preview and PDF export.
- **Book Mode Default & Cleaner Settings UI**: Enabled **Book Mode** (with outer page numbers) by default, removed the auto-save notice in settings, kept only the Table of Contents jump button in the quick-jump bar, and removed the redundant Manage Song Visibility button from the ToC modal.
- **Full Offline PWA Access**: Enhanced PWA manifest, Workbox precaching, immediate service worker registration, and IndexedDB offline songbook caching so previously opened songbooks remain accessible offline.
- **Fast Parallel Kytario URL Imports**: Replaced sequential multi-endpoint and CORS relay loops with bounded `Promise.any` parallel racing, project token re-resolution, and clean upstream timeout handling.
- **Accurate Progress & Blurred Preview Update Lock**: Replaced premature `"Ready! Layout complete"` stalls with `"Almost ready..."` synced to preview mount readiness, and added a centered blurred blocking `"Updating preview..."` overlay so layout recalculations cannot be overlapped by toasts or interrupted.
- **Runtime & Build Fixes**: Turned off Song Fit Debug HUD by default/in production, prevented unnecessary 404 PDF title warnings, and eliminated Vite HMR WebSocket errors when HMR is disabled.

---

## v1.9.3 - 2026-11-05

### Single Source of Truth for Version Display

- **Version Display Fix**: The in-app version badge (sidebar and header) was hardcoded to `1.9.1` in `src/config.ts` and drifted out of sync with the actual release. It is now sourced directly from `package.json` via Vite's `define` configuration, so the displayed version can never drift again — bumping the package version automatically updates the UI.
- **Build-Time Injection**: Added `APP_VERSION` injection in `vite.config.ts` with a safe `0.0.0` fallback if undefined at build time, keeping local builds and GitHub Pages deployments consistent.
- **Documentation Sync**: Updated README and Release Notes to reflect the deployed 1.9.3 state on GitHub Pages.

---

## v1.9.1 - 2026-11-04

### Accurate Page Heading Extraction, Cover Display Link Fix & Contributor Metadata Isolation

- **Authoritative Page Heading Extraction**: Songbook titles are now extracted authoritatively from the primary `<h1>` heading of Kytario pages at `kytario.com/<input url>` (with fallback to `kytario.com/<input url>/index-1` metadata), cleanly stripped of site prefixes. Songbooks whose names match their slug (such as *PRO RADOST* from `bodg`) are preserved rather than rejected.
- **Accurate Cover Page URL & QR Code Links**: Imported Kytario songbooks strictly preserve the user-requested URL above cover QR codes (displayed with `https://` cleanly stripped, e.g. `kytario.com/kytarove-sedanky-brno`) rather than resolving to non-existent contributor profile paths.
- **Contributor Project Isolation**: Eliminated cross-contamination where individual song contributor metadata (e.g. author `project.urlToken` like `vaclav-dressler-49` or song creator project names) hijacked top-level songbook URLs and titles.
- **Guarded Playlist vs. Full Songbook Imports**: Entire songbooks containing playlists now import all songs without being replaced or truncated by sub-playlists unless explicitly requested via `?playlist=`.
- **Displayed Song Page Navigation**: Updated the "Go to page" jump function to scroll directly to the song page number displayed on each song's badge (and Table of Contents), without counting front cover, Table of Contents, or back cover pages in the song page numbering. Added direct jump buttons for Cover and ToC.
- **Scoped Project Resolution**: Restricts project resolution strictly to `/projekty/` and `/projects/` routes.
- **Production Asset Audit**: Pruned obsolete test scripts and verified clean TypeScript compilation.

---

## v1.9.0 - 2026-11-02

### Modular Architecture, Code-Splitting, Draft Settings Tracking & URL Resolution Fixes

- **Modular Architecture & Code-Splitting**: Decomposed monolithic sidebar and import workflows into clean subcomponents and added dynamic code-splitting for `SongbookPreview`.
- **Draft Settings & Unapplied Changes Tracking**: Real-time settings diffing across 40+ layout and typography parameters with an interactive unapplied changes banner.
- **URL & Slug Resolution Hardening**: Improved Kytario URL parsing and slug extraction to correctly ignore trailing action paths (`/songs`, `/print`) and prevent mismatched songbook associations.
- **Concurrent Performance & Caching**: React 19 concurrent transitions and hybrid IndexedDB storage for large songbooks (250+ songs).

---

## v1.8.17 - 2026-10-30

### Cover Footer Cleanup, Full English Localization & Production Build Fixes

- **Clean Covers (Default Footer Removed)**: Completely removed default promotional attribution footer text (`DEFAULT_FOOTER_TEXT`) from front and back covers. Cover pages now default to a clean, watermark-free presentation unless explicitly toggled on and customized by the user.
- **Complete English Localization**: Translated all remaining Czech status messages during PDF generation (such as "Generating cover page...", "Preparing songs...", "Generating table of contents...", and "Finalizing PDF...") for consistent language throughout the app.
- **Workbox Pre-cache & Large Worker Fix**: Configured `maximumFileSizeToCacheInBytes: 6 * 1024 * 1024` in `vite.config.ts`, ensuring large assets like `pdfWorker.js` (2.21 MiB containing `pdf-lib` and fontkit) are pre-cached properly without throwing Workbox build limit errors.
- **Resilient Server Port Resolution**: Updated `server.ts` to support CLI `--port` flags and default cleanly to port 3000 in development, preventing port collisions with container environment variables (`PORT=8080`).
- **Build & Lockfile Synchronization**: Synchronized `package.json` and `package-lock.json` for reliable CI/CD deployment on GitHub Pages and Cloudflare Pages.

---

## v1.8.16 - 2026-10-21

### Kytario ZIP Song Ordering & Real Songbook Name Extraction

- **Original Project Song Ordering**: When importing from a Kytario export ZIP archive, the songs now strictly preserve their authentic chronological project creation order (based on song creation timestamps) instead of defaulting to alphabetical sorting.
- **Real Songbook Name Detection**: Automatically extracts the true songbook name from `project.json` (such as `"PRO RADOST"` for the `bodg` token) inside the `songbooks` list, falling back gracefully to project name or slug only when necessary.
- **Song Selection Sorting Options**: Added a versatile sorting dropdown inside the Manage Songs modal to sort tracks on-the-fly by **Title**, **Artist**, or **Original Songbook Order**.
- **Responsive Floating Toolbar & Scroll-to-Top**:
  - Floating action bar now wraps responsively on mobile portrait viewports to ensure zero hidden or clipped buttons.
  - Repositioned the floating "Scroll to Top" button to stay comfortably above the bottom controls, eliminating any overlap on all screen sizes.
  - Aligned the Table of Contents jump popover flush with the right end of the toolbar.
- **Sleek Dark Zinc Aesthetic**: Replaced the indigo accents with an elegant dark gray / zinc theme across the bottom toolbar, modals, backdrop blurs (`backdrop-blur-md`), and status toasts.
- **Rendering Performance & Windowing**: Added `content-visibility: auto` to virtualized pages and applied `React.memo` / `useMemo` optimizations to song layout rendering for butter-smooth scrolling.
- **Unique Child Keys**: Enforced guaranteed unique keys across all song list iterations to prevent React duplicate key warnings and maintain component identity.

---

## v1.8.15 - 2026-10-19

### "Updating Preview..." Feedback Overlay & Deferred Transition Indicator

- **Instant Preview Feedback Pill**: Automatically displays the floating black "Updating preview..." spinner pill overlay whenever selection changes are processing in the background.
- **Immediate Toast Confirmation**: Triggers an informative toast message ("Updating preview with X visible songs...") the moment you click "Apply Selection" in the Manage Songs modal.
- **Non-blocking Concurrent Rendering**: Leverages React `useDeferredValue` and transition hooks to ensure seamless updates without dropping frames.

---

## v1.8.14 - 2026-10-19

### Concurrent React Transitions & Debounced Song Selection

- **Transition Wrapper**: Wrapped all `selectedSongIds` state updates in React's `useTransition` hook (`startSongSelectionTransition`) to keep UI interactions at top priority.
- **Debounced Updates**: Added a configurable debounced state updater to absorb high-frequency toggling without triggering redundant recalculations.
- **Deferred Preview Rendering**: Decoupled the heavy songbook preview from selection changes via `useDeferredValue(selectedSongIds)`, ensuring the UI never lags or drops frames during rapid toggles.

---

## v1.8.13 - 2026-10-19

### Control Buttons Optimization & Collision Elimination

- **Integrated "Manage Songs" Button**: Removed the rogue floating button that previously collided with the zoom pod on mobile. "Manage Songs" is now a first-class button integrated directly inside the primary actions pod with active count badge.
- **Enhanced ToC & Jump Navigator**: Upgraded the Table of Contents button in the bottom bar with clear "ToC" labeling. Positioned the jump popover cleanly above the bottom toolbar (`bottom-[135px] sm:bottom-[84px]`, `z-50`) with an outside-click backdrop so it never renders behind other buttons.
- **Dedicated ToC Page Jump**: Added a prominent "Go to Table of Contents" banner button and real-time search within the Jump navigator.
- **Non-Colliding Floating Layout**: Structured bottom controls into stacked tiers (`flex-col sm:flex-row`) ensuring no overlapping buttons across all device screen sizes.

---

## v1.8.12 - 2026-10-19

### Instant 0ms Song Visibility Toggling (Zero Freezing)

- **Staged Local Modal State**: Checkbox clicks in the Manage Songs modal now update local component state in <0.5ms without triggering expensive background songbook re-rendering.
- **Batch Application & Concurrent Transitions**: Selection changes are committed in a single batch when clicking "Apply Selection", with React transitions (`startTransition`) to keep the user interface 100% fluid and responsive.
- **Preview Data Memoization**: Wrapped preview data object generation in `useMemo` to eliminate unnecessary document reflows.

---

## v1.8.11 - 2026-10-19

### Fix React 19 Internal Error ("Expected static flag was missing")

- **Hook Rules Compliance**: Moved early return statements in `SongSelectionModal` after all React hooks, eliminating the React 19 internal error caused by conditional hook execution.
- **Conditional Mounting**: Updated `App.tsx` to conditionally mount `SongSelectionModal` only when opened, ensuring clean lifecycle management and zero hook mismatch.

---

## v1.8.10 - 2026-10-19

### Reliable Native Virtualization in Song Manager

- **Zero-Dependency Virtual Scroll**: Replaced external virtual list packages with a rock-solid, zero-dependency virtual windowing component that guarantees songs are always visible, smooth, and instant to render.
- **Robust ID Fallbacks**: Added index fallbacks for songs without explicit IDs and automatic synchronization on songbook load so songs are never omitted or hidden by default.
- **Fixed CI/CD Missing File**: Fully committed `SongSelectionModal.tsx` and dependencies to git to resolve the GitHub Actions build error.

---

## v1.8.9 - 2026-10-19

### Song Visibility Modal Container Fix

- **AutoSizer Container Height**: Fixed a layout bug where the virtualized song list container had zero height inside the flex modal, causing songs to be invisible. Added a guaranteed minimum height (`min-h-[380px]`) and relative positioning to ensure proper AutoSizer measurements and song rendering.

---

## v1.8.8 - 2026-10-19

### List Virtualization

- **React Window Integration**: Integrated `react-window` and `react-virtualized-auto-sizer` to virtualize the song list in the Manage Songs modal.
- **Improved Performance**: Resolved the UI freeze when opening the modal for large collections by rendering only the visible subset of songs, significantly reducing DOM nodes and memory overhead.

---

## v1.8.7 - 2026-10-17

### Instant Song Manager Opening & Lightweight Memoization

- **Early-Exit Guard**: Added an immediate `if (!isOpen) return null;` check at the top of `SongSelectionModal` to prevent unnecessary hook evaluation and filtering overhead when the modal is closed.
- **Lightweight Song References**: Stripped out massive lyrics and section arrays during modal filtering, referencing only lightweight song metadata (`id`, `title`, `artist`) to achieve instant response times with zero lag or freezing on large songbooks (250+ songs).

---

## v1.8.6 - 2026-10-17

### Performance Optimization for Manage Songs Modal

- **Paginated Song List**: Resolved UI freeze issues when opening the song visibility manager for large songbooks (250+ songs) by implementing page-based virtualization (50 items per page).
- **Smooth Search & Filtering**: Optimized live search and batch selection (`Select/Deselect Filtered`) to run instantly without blocking the main browser thread.

---

## v1.8.5 - 2026-10-17

### Song Visibility Manager

- **Interactive Song List**: Added a new "Manage Songs" modal accessible from the bottom right, listing all imported songs.
- **Granular Toggle Control**: Users can now toggle the visibility of individual songs via checkboxes, allowing for custom selection before final PDF compilation.
- **Batch Selection**: Includes "Select All" / "Deselect All" controls for rapid batch updates.
- **Search & Filter**: Integrated real-time search functionality to quickly locate specific songs in large imported collections.

---

## v1.8.4 - 2026-10-17

### Privacy Filtering in ZIP Import

- **Public-Only Import Filter**: Added an "Import only public songs" checkbox in the project selection modal. When selected, the importer will filter out all songs marked as private in the Kytario export ZIP.
- **Privacy Detection**: Enhanced `normalizeSingleSong` to detect private status (`isPrivate: true`) based on `isPrivate` or `visibility: 'private'` flags in raw Kytario JSON data.
- **Robust ZIP Import Pipeline**: Updated import handling to properly pass filtering settings during project selection, ensuring user privacy settings are respected in generated PDF songbooks.

---

## v1.8.3 - 2026-10-17

### Fix for Project Import Freeze & Responsiveness

- **Deferred Heavy Processing**: Wrapped project import logic in a `setTimeout` to ensure the modal transitions and loading overlay are rendered before the heavy songbook parsing begins, preventing main-thread UI freezes.
- **Optimized Storage Sync**: Refactored `saveCachedSongbookToStorage` to bypass synchronous `localStorage` writes for large songbooks (over 40 songs), relying exclusively on asynchronous IndexedDB to keep the UI snappy.
- **Improved Loading Feedback**: Added `isSubmitting` spinners to the project selection dialog to prevent race conditions during import.

---

## v1.8.2 - 2026-10-17

### Fix for Project Import Freeze & Responsiveness

- **Smooth Loading State Hand-off**: Resolved a state synchronization bug where selecting a project from the multi-project modal could hide the progress overlay before the layout transition began, causing the UI to appear frozen.
- **Button Debouncing & Loading Feedback**: Added active submission indicators (`isSubmitting`) with spinner state to the project selection dialog to prevent duplicate clicks and ensure instant user feedback.
- **Yielded Layout Transition**: Yielded thread control before mounting large songbooks (e.g. 250+ songs) so the progress bar renders cleanly before intensive DOM operations occur.
- **Storage Serialization Optimization**: Prevented 2MB+ synchronous string serializations in `localStorage` for large songbooks, exclusively utilizing background IndexedDB persistence.

---

## v1.8.1 - 2026-10-17

### Multi-Project Selection Modal for Kytario Export ZIPs

- **Interactive Project Picker**: When importing a Kytario account export `.zip` containing multiple projects or songbooks (e.g. `BODG` and `Zkouska`), the app now displays a sleek interactive selection modal.
- **Project Inspection**: Each project card displays its display name, URL slug, description, and song count, with the primary project flagged automatically.
- **Combined Import Option**: Added a 1-click option to "Combine All Projects" into a single master songbook, retaining all songs across all archives with sequential indexing.
- **Instant Double-Click**: Allows double-clicking any project card to import and load immediately.
- **Validation**: Tested against multi-project archives and single-project ZIPs.

---

## v1.8.0 - 2026-10-17

### Kytario Export ZIP & Multi-File Import Support

- **Full ZIP Export Parsing**: Directly drag and drop or browse Kytario account data export ZIP archives. Automatically extracts `projects/{project}/project.json` and all song JSON files (`projects/{project}/songs/*.json`) in-memory using `jszip`.
- **Batch Multi-File Upload**: Users can select multiple song `.json` files simultaneously; the app automatically bundles and normalizes them into a unified songbook.
- **Multi-Project Detection**: When an export archive contains multiple projects, the app identifies all detected projects and defaults to the primary project with the most songs.

### Enhanced Kytario API Integration & Title Resolution

- **Canonical Songbook Title via PDF Endpoint**: Proxy now queries `HEAD /api/songbooks/{slug}/pdf` to retrieve authentic songbook titles (e.g. "PRO RADOST") from the `Content-Disposition: filename*=UTF-8''...` header.
- **Accurate Artist Attribution**: Differentiates between Kytario's `interpreter` (performing artist/band) and `author` (composer/lyricist), correctly mapping performers on covers, headers, and the Table of Contents.
- **Musical Metadata Capture**: Extracts and preserves musical key (`tonalKey`), capo fret position (`capo`), tempo, and release year.
- **Single Song URL Support**: Enhanced proxy and HTML parser to extract song data from individual song pages (`/cs/skladba/{slug}-{id}`) and JSON-LD structured data.

### Large Songbook Reliability & React Stability

- **IndexedDB Large Songbook Caching**: Large songbooks (e.g. 250+ songs, 2+ MB) are now saved safely in IndexedDB, preventing `QuotaExceededError` crashes in browser `localStorage`.
- **React Key Hardening**: Eliminated duplicate key warnings by using unique compound keys for virtual pages, Table of Contents rows, and multi-column section blocks.
- **Error Boundary Hardening**: Upgraded React error boundaries for reliable error capture and recovery.

### Validation

- `npm run lint` (`tsc --noEmit`)
- `npm run build` (`vite build`)
- Tested against full Kytario export archives (e.g. 256 songs) and live API endpoints.

### Deployment

Published as GitHub Release `v1.8.0` and deployed to GitHub Pages via `.github/workflows/deploy.yml`.

---

## v1.7.1 - 2026-10-12

### Dynamic Responsive Settings Sidebar

- **Adaptive Viewport Scaling**: Implemented a dynamic height calculation for the Settings drawer that scales between 88% and 94% on smaller screens to maximize usable space, while capping cleanly (max 920px) on large high-resolution desktop monitors.
- **Content-Fitted Height**: Eliminated forced flex expansion that previously left empty white gaps between settings controls and bottom action buttons; the drawer now fits its content snugly.
- **Enhanced Internal Scrolling**: Settings sections scroll smoothly within `min-h-0 overflow-y-auto` while keeping the grab handle header and bottom action bar pinned and accessible.

### Scroll to Top Snapback & Lag Elimination

- **Removed `contentVisibility: auto` Thrashing**: Removed `content-visibility: auto` and `contain-intrinsic-size` from preview pages. This eliminates massive layout shifts and main-thread freezes when jumping to the top of large songbooks.
- **Disabled Browser Scroll Anchoring**: Enforced `overflow-anchor: none` on the scroll container and page wrappers (`.print-scroll-container` and `.song-page-outer-wrapper`), preventing Chromium from automatically snapping scroll position back down after scrolling up.
- **Smooth Native Scrolling**: Replaced conflicting touch handlers with a clean, smooth `useCallback` scroll implementation (`el.scrollTo({ top: 0, left: 0, behavior: 'smooth' })`).

### Toolbar Ergonomics & Page Cleanliness

- **Table of Contents Relocation**: Moved the **Content** (Table of Contents / Jump to Song) trigger button directly adjacent to the **Fit** zoom toggle in the View & Navigation toolbar pod.
- **Floating Pagination Cleanup**: Removed the bottom-left floating `<- page / total ->` widget to keep the preview canvas unobstructed.

### Build & GitHub Pages Deployment Pipeline

- **Subpath Base Path Configuration**: Added full `BASE_PATH` support (defaulting to `/Kytario-Print-Customizer/`) across `vite.config.ts`, `server.ts`, and `.env` to ensure seamless GitHub Pages deployment without broken asset paths.
- **Selective HMR Control**: Implemented `DISABLE_HMR` toggle across both Vite client and Express server to disable file-watching and WebSocket servers in environments where live reload is not desired.
- **SPA Fallback Verification**: Ensured `dist/404.html` and `dist/index.html` are generated and verified on production builds.

### Validation

- `npm run lint` (`tsc --noEmit`)
- `npm run build` (`vite build`)

### Deployment

This release is prepared for GitHub Pages deployment via the `.github/workflows/deploy.yml` workflow.

---

## v1.7.0 - 2026-10-06

### Separated View & Action Toolbar Pods (Responsive UX Overhaul)

- **Sleek Dual Floating Pods**: Split the crowded bottom bar into two centered floating capsules:
  - **Pod 1 (Navigation & View)**: Groups all inspection tools (`Zoom Out`, `Zoom % Display & Reset`, `Zoom In`, `Fit Width/Page`, and the `Content` [Song Navigation] popover).
  - **Pod 2 (Workflow & Output)**: Dedicated to core document operations (`Import`, `Settings`, and `Export PDF`).
- **Flexible Wrapping & Stacking**: Designed both pods to automatically wrap and stack vertically on narrow mobile viewports or high browser zoom levels, maintaining comfortable, large touch targets and preventing any clipping or visual overflow.
- **Wider, High-End Layout**: Expanded the main Actions capsule to provide elegant, roomy spacing between primary buttons on desktop screens.

### Smart Click-Outside Dismissal (React Stability Fix)

- **Connectedness Validation**: Added safety connectedness checks (`!target.isConnected || !document.body.contains(target)`) to the document-level click outside listener.
- **Elimination of Accidental Dismissals**: Prevents the sidebar or song drawer from closing when users click dynamic elements (like stepper buttons, select dropdowns, toggles, or color card dots) that React unmounts or replaces in the DOM synchronously during state changes.

### Sidebar Layout & Scroll Navigation Enhancements

- **Logical Customization Flow**: Relocated the granular **Page Margins** settings section in the sidebar to sit immediately after the **Orientation** card for a more intuitive design configuration sequence.
- **Auto-Scroll to Uncollapsed Sections**: Added a smart `scrollSectionIntoView` utility that triggers whenever a collapsible section (Page Margins, Smart Auto-scale, Front Cover, Back Cover, and Font and Colors) is expanded.
- **Intelligent View Positioning**: Automatically computes section height and scroll bounds. If the expanded card fits in the sidebar viewport, it brings the entire card in view; if the card is taller than the viewport, it aligns the top cleanly so the user can easily interact with it.

### GitHub CI/CD Pipeline Resiliency

- **Lockfile Generation**: Created a fully resolved root `package-lock.json` file in the project.
- **Actions Optimization**: Resolved the `actions/setup-node@v4` caching failure (`cache: 'npm'`), resulting in faster, robust, and reproducible builds in GitHub Actions.

---

## v1.6.0 - 2026-10-05

### Complete Theme Overhaul & Monotheme Migration

- **Dark Mode Removal**: Completely removed all dark mode logic, classes, and settings persistence. The application now uses a clean, high-contrast light theme optimized for both screen preview and physical printing.
- **Simplified Color Logic**: Cleaned up color utility functions (removed `getDisplayColor` inversion) as the UI now strictly mirrors the intended print output colors at all times.

### Sidebar Navigation & UI Redesign

- **App Branding & Header Layout**: Reorganized the Sidebar header to place the **application name** at the top, with the **Settings** menu and version info positioned logically below it.
- **Clutter-Free Interface**: Removed redundant section-level text headers ("Page layout, fonts & colors") to streamline the user experience and maximize vertical space.
- **Collapsible Smart Auto-scale**: Restyled the **Smart Auto-scale** settings card to be collapsible (collapsed by default), matching the design pattern of the Cover Page sections for a unified feel.

### Navigation & UX Enhancements

- **Floating Bar Navigation**: Relocated the **"Nav" (Table of Contents)** icon to the floating bottom bar, positioned between Settings and Export for better thumb-reach and accessibility.
- **Nav Menu Bug Fix**: Fixed a critical issue where the song navigation menu would immediately close upon clicking the toggle button due to a click-outside detection conflict.
- **Visual Feedback**: Increased the songbook import progress modal duration to 2000ms, ensuring users can clearly see the 100% completion state before the preview renders.

### Import & Persistence Improvements

- **Songbook Caching**: Implemented persistent **songbook caching** in browser `localStorage`. Imported songbooks now survive page refreshes, tab closures, or environment resets (like system appearance changes), eliminating the need for frequent re-imports.
- **Reset Reliability**: Refined the **Reset Songbook** flow to correctly clear all cached data and return the user to a clean initial state.

### Validation

- `npm run lint` (`tsc --noEmit`)
- `npm run build` (`vite build`)

### Deployment

This release is prepared for GitHub Pages deployment via the `.github/workflows/deploy.yml` workflow.

---

## v1.5.0 - 2026-10-04

### Local Settings Persistence & Streamlined System Actions

- **Separated Light & Dark Mode Saved Settings**: Introduced a **Save Settings** button that explicitly saves current preferences to browser `localStorage` under `kytario-print-settings-v2_light` (for Light Mode) or `kytario-print-settings-v2_dark` (for Dark Mode).
- **Single "Reset Defaults" Button**: Consolidated scattered section-level "Defaults" buttons across sidebar cards into **one single, centralized "Reset Defaults" button** that resets all settings for the active mode and clears saved `localStorage` overrides.
- **Space-Saving Footer Relocation & Color Sync**: Relocated the Save Settings and Reset Defaults buttons to the footer action buttons area in the sidebar, freeing up massive vertical space at the top of the settings page. Styled both buttons in a matching, clean zinc theme with concise labels (removing redundant `(Light)` and `(Dark)` suffixes).

### Fine-Grained Table of Contents Colors

- **ToC Author Name & Page Number Color Customization**: Added specialized controls for **ToC Authors** (`tocArtistColor`) and **ToC Page Nums** (`tocPageColor`) in the Table of Contents Typography settings card. Users can now individually customize the colors of song titles, author names, and page numbers/headers in the Table of Contents, with full parity between the interactive on-screen preview and the generated PDF.

### Smart Auto-scale & Layout Refinements

- **Smart Auto-scale Controls**: Replaced single-toggle section filling with two precise steppers: **Max. Line Height** and **Section Margin Cap**, located directly under the **Smart Auto-scale** settings card.
- **Max Font Cap Distribution**: When font size hits the user-configured **Max Font Cap**, remaining vertical column height is smoothly distributed across section padding (65%) and line margins (35%), maintaining uniform visual rhythm and eliminating bottom voids.

### Book Mode & Page Number Positioning

- **Default Page Positioning**:
  - When **Book Mode is OFF**, page numbers default to **Right** and the "Outer (Alternating)" choice is hidden.
  - When **Book Mode is ON**, page numbers default to **Outer (Alternating)**.
- **Physical Page Accounting**: Updated page alternating logic to account for total preceding pages (Front Cover + Table of Contents page count), ensuring odd physical pages (recto) place numbers on the right and even physical pages (verso) place numbers on the left.
- **PDF Parity**: Both web preview and background `pdfWorker` share exact page number positioning calculations.

### Validation

- `npm run lint` (`tsc --noEmit`)
- `npm run build` (`vite build`)

### Deployment

This release is prepared for GitHub Pages deployment via the `.github/workflows/deploy.yml` workflow.

### Release checklist

- Version aligned across `package.json`, `package-lock.json`, `src/config.ts`, `README.md`, and `RELEASE_NOTES.md`: `1.5.0`
- PDF export verified and aligned with browser preview
- Ready to push to `main` for deployment

---

### Import Flow Cleanup

- **Removed PDF Import**: Removed the unreliable PDF import UI and parser, along with the parser-only `pdfjs-dist` dependency. PDF generation and export are unchanged.
- **Reordered Import Tabs**: The import screen now presents Kytario URL, Paste JSON, and JSON File in that order, with Kytario URL selected by default.

### Validation

- `npm run lint` (`tsc --noEmit`)
- `npm run build` (`vite build`)

### Deployment

This release is prepared for GitHub Pages deployment via the `.github/workflows/deploy.yml` workflow.

### Release checklist

- Version aligned across `package.json`, `package-lock.json`, `src/config.ts`, `README.md`, and `RELEASE_NOTES.md`: `1.4.9`
- PDF export remains available
- Ready to push to `main` for deployment

---

## v1.4.8 - 2026-09-29

### Kytario Songbook Name Extraction, GitHub Pages Optimization & Asset Audit

- **Human-Readable Songbook Title Extraction**: Upgraded the Kytario API proxy and parser to retrieve the authentic songbook title (e.g. _"PRO RADOST"_) from public page metadata (JSON-LD `MusicAlbum`, HTML `<title>`, OpenGraph tags) instead of defaulting to the technical URL/project token (`"YOUR-SONGBOOK"`).
- **Edge-Case Validation for URL & Language Slugs**: Hardened `extractKytarioSlug` across client and server to prevent false matches against language prefixes (such as `/cs`, `/en`), query parameters, or hash fragments, returning informative user-facing alerts instead of uncaught 404 network errors.
- **GitHub Pages Static Host Fallback & 1-Click JSON Helper**: Added client-side fallback strategies (direct fetch, public CORS proxies) when deployed to static hosting environments like GitHub Pages where no Express proxy backend runs. If browser CORS restrictions block automated background requests, the app displays an actionable guidance card with a 1-click link to open the raw JSON in a new browser tab and instantly switch to the Paste tab.
- **Redundant Asset & Binary Cleanup**:
  - Removed obsolete 1.08 MB `public/pdf.worker.min.js` (PDF parsing runs in-thread with `disableWorker: true`, eliminating unnecessary distribution payload).
  - Pruned unused `public/fonts/Roboto-*.ttf` font binaries (412 KB saved; web preview uses Google Fonts and PDF worker uses embedded Unicode Inter typography).
  - Deleted legacy `bun.lock` (161 KB) and unused `src/lib/utils.ts` boilerplate.
  - Removed dead `motion-vendor` rollup chunk rule from `vite.config.ts`.
- **GitHub Pages SPA Routing (`404.html`)**: Added automated generation of `404.html` during the production build to ensure clean SPA direct routing and refreshes on static GitHub Pages hosting.
- **Optimized PWA Precache**: Reduced service worker precache footprint by over 30% (~5.3 MB to ~2.8 MB), accelerating offline caching, PWA installation, and initial load performance on GitHub Pages.

### Validation

- `npm run lint` (`tsc --noEmit`)
- `npm run build` (`vite build`)

### Deployment

This release is prepared for GitHub Pages deployment via the `.github/workflows/deploy.yml` workflow.

### Release checklist

- Version aligned across `package.json`, `package-lock.json`, `src/config.ts`, `README.md`, and `RELEASE_NOTES.md`: `1.4.8`
- Legacy and redundant assets completely pruned
- Build artifact includes `404.html` for GitHub Pages
- Ready to push to `main` for deployment

---

## v1.4.7 - 2026-09-26

### Book Printing, Performance, & Build Audit

- **Double-Sided Book Printing Registration**: Enhanced the dynamic `@page` print setup to inject precise `:left` and `:right` pseudo-classes, supporting gutter binding margins for double-sided printouts.
- **Smart Section Separators with Top-of-Column Filtering**: Introduced clean horizontal section dividers that automatically suppress when appearing at the top of a column, preserving visual cleanliness.
- **High-Performance Worker Serialization**: Upgraded the background PDF worker communication with Zero-Copy Serialization (transferring binary `ArrayBuffer` payloads) and asynchronous chunked loops, preventing main-thread freezes during large songbook exports.
- **Advanced Import Capabilities**: Added direct importing from Kytario URLs via a server-side proxy and PDF text/chord parser recovery for orphaned documents.
- **Redundant Asset & Artifact Cleanup**: Pruned unnecessary files (such as leftover `bun.lock` files) to ensure a pristine, lean deployment for GitHub Pages.

### Validation

- `npm run lint` (`tsc --noEmit`)
- `npm run build` (`vite build`)

### Deployment

This release is prepared for GitHub Pages deployment via the `.github/workflows/deploy.yml` workflow.

### Release checklist

- Version aligned across `package.json`, `package-lock.json`, `src/config.ts`, and `README.md`: `1.4.7`
- Printing configuration verified across major browser engines
- Project-wide audit completed and legacy artifacts removed
- Ready to push to `main` for deployment

---

## v1.4.4 - 2026-09-26

### Print Optimization & Code Audit

- **Robust Printing Configuration**: Updated `@page` and `@media print` rules in `index.html` to suppress registration marks (`marks: none`, `bleed: 0mm`), reset margins, and enforce color preservation (`color-adjust: exact`).
- **Back Cover Synchronization**: Fixed a discrepancy where the PDF back cover defaulted to a hardcoded title and black-and-white colors; it now correctly mirrors the songbook title and active color palette from the web preview.
- **Consolidated Print CSS**: Refactored `src/index.css` to use a shared `.print-page-base` utility class for all page containers, improving maintainability and ensuring consistent layout behavior.
- **Project-Wide Audit & Pruning**: Removed redundant legacy `assets/` directory, unused lockfiles (`bun.lock`), and pruned unreferenced dependencies (`motion`, `@google/genai`) to ensure a clean, production-optimized codebase.
- **Improved PDF Page Stability**: Standardized `print-cover-container` and `print-page-container` usage across `SongbookPreview.tsx` to prevent unintended page breaks or clipping.

### Validation

- `npm run lint` (`tsc --noEmit`)
- `npm run build` (`vite build`)

### Deployment

This release is prepared for GitHub Pages deployment via the `.github/workflows/deploy.yml` workflow.

### Release checklist

- Version aligned across `package.json`, `package-lock.json`, `src/config.ts`, and `README.md`: `1.4.4`
- Printing configuration verified across major browser engines
- Project-wide audit completed and legacy artifacts removed
- Ready to push to `main` for deployment

---

## v1.4.3 - 2026-09-26

### PDF Rendering & Print Audit

- **Fixed missing page numbers in generated PDFs**: Migrated top-of-page number badges to resilient inline SVG paths (`<svg>` DOM elements and native PDF vector paths), preventing browser print stripping when "Background graphics" is unchecked.
- **Synchronized document page indexing (`docPageIndex`)**: Page indices now accurately account for front cover and Table of Contents pages, ensuring outer/inner margin alternating badges and margins in book mode match actual physical book spreads.
- **Deep audit of `@media print` and `@page` rules**: Removed legacy padding overrides from `src/index.css`, cleaned up dynamic `@page` rule injection, and ensured `.print-page-container` preserves flex column layout without page-break clip issues.
- **Fixed Back Cover Title & Styling in PDF Export**: Updated `renderBackCoverPage` in `pdfWorker.ts` to correctly fallback to the songbook title (`songbookData.title`) instead of hardcoded `"ZADNÍ STRANA"`. Improved color alignment by utilizing `separatorLineColor` and applying opacities to match the web preview's visual hierarchy.
- **Legacy artifact and asset cleanup**: Deleted redundant lockfile (`bun.lock`), pruned unused duplicate SVGs (`icon.svg`, `icon-maskable.svg`), removed 110+ unused packages (purged native `@resvg/resvg-js` binaries, unneeded server packages `express`, `@types/express`, `dotenv`, `autoprefixer`, and `class-variance-authority`), and deduplicated PWA manifest icon declarations.
- **Optimized Vite build process**: Implemented Rollup `manualChunks` in `vite.config.ts` splitting `react-vendor` and `icons-vendor` into separate cacheable chunks under 400 kB, converted `index.html` asset tags to `%BASE_URL%`, and added Schema.org JSON-LD structured data.

### Validation

- `npm run lint` (`tsc --noEmit`)
- `npm run build` (`vite build`)

### Deployment

This release is prepared for GitHub Pages deployment. The workflow in `.github/workflows/deploy.yml` builds with Node.js 22 and deploys the generated `dist` output from the `main` branch.

### Release checklist

- Version aligned across `package.json`, `package-lock.json`, `src/config.ts`, and `README.md`: `1.4.3`
- Dynamic base path support verified for GitHub Pages
- Ready to push to `main` for deployment

---

## v1.4.2 - 2026-09-24

### Reading and layout improvements

- Reduced desktop title-block spacing from 24px to 16px to save page space while preserving readability.
- Synchronized title spacing and SmartFit height estimates between preview and PDF output.
- Kept the on-screen preview and background PDF renderer synchronized.
- Improved release consistency across the app metadata and documentation.

### Validation

- `npm run lint`
- `npm run build`

### Deployment

This release is prepared for GitHub Pages deployment. The workflow in `.github/workflows/deploy.yml` builds with Node.js 22 and deploys the generated `dist` output from the `main` branch.

### Release checklist

- Version aligned across the app and package metadata: `1.4.2`
- Documentation synced with the current GitHub Pages workflow
- Ready to push to `main` for deployment
