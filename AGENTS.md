# Project Rules

## Exports
- **Never use `export default`** from any Custom component (e.g., `CustomCard`, `CustomButton`, `CustomDialog`, etc.).
- Always use **named exports**: `export function ComponentName` or `export const ComponentName`.
- Pages (e.g., `Home.tsx`, `About.tsx`) may use `export default` since they are registered in the router.

## Responsiveness
- **All code must be fully responsive** across all device sizes: smartwatch (< 200px), mobile (< 640px), tablet (640px–1024px), laptop (1024px–1440px), and desktop (1440px+).
- Use Tailwind responsive prefixes (`sm:`, `md:`, `lg:`, `xl:`, `2xl:`) for layout breakpoints.
- Never hardcode pixel dimensions — prefer relative units (`w-full`, `max-w-*`, `min-h-*`, percentage classes) for layout containers.

## Component Structure
- **Props interfaces and type definitions must be defined inside the component file** — not in separate files.
- Optional props must be marked with `?` and documented inline.

## Code Quality
- **DRY (Don't Repeat Yourself)** — No duplicated logic, styles, or helper code. Extract shared logic into utilities or sub-components.
- **No long files** — Keep each file concise and focused. If a file gets too long, split into smaller sub-components.
- **No hardcoded colors or values** — Colors, sizes, and thematic values must be passed via props or defined in `index.css` theme tokens. Never hardcode Tailwind classes for colors directly if a prop-driven approach already exists.

## Styling
- Use Tailwind utility classes for layout and spacing.
- Use `!` (Tailwind important modifier) when overriding global CSS rules (e.g., `!text-transparent` to bypass global `h1 { color }` overrides in `index.css`).
- Color overrides that are raw hex/RGB/HSL strings must be applied via inline `style` props — not as Tailwind class strings.

## Icons
- All icons must go through `<CustomIcon name="..." />` — never import directly from `lucide-react` or PrimeIcons in pages/components.
- PrimeIcons that don't exist in the `primereact/icons` package fallback automatically to Lucide — do not add invalid PrimeReact icon mappings.

## Visual Blending & Layout Grids
- **Text Blending Overlay**: Use `<CustomBlend />` for overlaying text onto graphics with a `mix-blend-difference` effect. Ensure overlaid text is solid high-contrast (e.g. `!text-white`) so blending colors invert cleanly.
- **Vertical Background Grid Lines**: Maintain a background grid layer of 5 faint, vertical dotted lines (`.vertical-grid-line`) that span within the main content container bounds (`max-w-7xl`). The lines must match or blend with the dark background color using a low opacity transition.

## Redux Standard Unidirectional Connection Flow
- **Strict Redux Cycle**: All application and shared domain state must strictly adhere to the standard Redux unidirectional data flow:
  1. **Component (UI)**: Invokes action creators and dispatches them via typed `useAppDispatch()`.
  2. **Action Creator / Actions**: Dispatches actions and forwards them to the Redux Store.
  3. **Store & Reducer**: Pure slice reducers handle actions and immutably update the centralized state tree.
  4. **State & Selectors**: Components consume state via typed `useAppSelector()`, reactively updating the UI.
- **No Disconnected Local State**: Never use isolated local `useState` for state that is already managed or intended for Redux slices (`auth`, `zone`, `metrics`, `alert`, `camera`, `ui`, `settings`). Always wire UI triggers to slice action creators and derive view state from selectors.
- **Typed Hooks Only**: Always use `useAppDispatch` and `useAppSelector` from `hooks/storeHooks.ts` — never use untyped raw `useDispatch` or `useSelector`.

# AGENTS.md

## Purpose

These rules apply to all AI agents and contributors working on this project.

The goal is to improve the codebase while minimizing unnecessary changes and preserving existing architecture.

---

# 1. Preserve Existing Architecture

DO NOT reorganize folders or move files unless explicitly instructed.

The current project structure is considered the source of truth.

Never introduce feature-based architecture, domain-driven architecture, or additional nesting unless requested.

---

# 2. Ask Before Structural Changes

If a task requires:

- moving files
- renaming folders
- creating new top-level directories
- splitting components
- merging components
- changing routing structure

STOP.

Create a plan explaining:

- Why the change is needed
- Benefits
- Files affected
- Migration steps
- Risks

Wait for approval before making structural changes.

---

# 3. Reuse Existing Components First

Before creating any component:

Search the project for an existing component that already solves the problem.

Prefer extending existing components over creating duplicates.

Avoid:

- Button2
- NewTable
- CustomDialogFinal

Instead improve the existing reusable component.

---

# 4. Minimize Code Changes

Only modify the files required for the task.

Avoid touching unrelated code.

Avoid formatting entire files.

Avoid changing import order unless necessary.

Avoid changing component organization unless required.

---

# 5. Keep Directory Structure Small

Do not create new folders unless there are at least three related files that justify one.

Prefer:

components/
    monitoring/

instead of

components/
    monitoring/
        cards/
        dialogs/
        tables/
        hooks/

Keep nesting shallow.

---

# 6. Respect Existing Styling

Use the existing styling approach.

Current stack:

- TailwindCSS
- PrimeReact

Do not introduce:

- styled-components
- emotion
- CSS modules
- inline styles (unless required)

---

# 7. PrimeReact Guidelines

Prefer existing PrimeReact components.

Do not recreate components already provided by PrimeReact.

Wrap PrimeReact components only when adding:

- shared styling
- shared logic
- application-wide behavior

---

# 8. Three.js Guidelines

Place Three.js components inside:

components/three/

Do not create a separate rendering framework.

Reuse existing scenes, materials, loaders, and controls whenever possible.

---

# 9. Motion Guidelines

Keep animations local to components whenever possible.

Only extract shared animations when used by multiple components.

Avoid animation abstraction for one-time usage.

---

# 10. TypeScript Rules

Avoid:

any

Prefer:

- explicit interfaces
- type aliases
- inferred types where appropriate

Never disable TypeScript errors without approval.

---

# 11. Component Rules

Components should have a single responsibility.

Large components should be broken into logical child components only when readability significantly improves.

Do not split components unnecessarily.

---

# 12. Naming

Use:

PascalCase

for:

- Components
- Pages

Use:

camelCase

for:

- hooks
- helpers
- utilities

Examples:

Dashboard.tsx
CameraCard.tsx
useCamera.ts
formatDate.ts

---

# 13. Imports

Prefer absolute imports if configured.

Group imports:

1. React
2. Libraries
3. Internal components
4. Hooks
5. Services
6. Types
7. Assets

Remove unused imports.

---

# 14. Avoid Duplicate Logic

Before writing logic:

Search the project.

If similar logic already exists:

Reuse it.

Do not copy and paste implementations.

---

# 15. Preserve Public APIs

Avoid changing:

- component props
- exported function signatures
- shared interfaces

unless explicitly requested.

Prefer backward-compatible additions.

---

# 16. Error Handling

Never silently ignore errors.

Handle:

- API failures
- loading states
- empty states

Use existing project patterns.

---

# 17. Performance

Avoid unnecessary:

- re-renders
- state duplication
- expensive calculations

Memoize only when there is measurable benefit.

Do not prematurely optimize.

---

# 18. Accessibility

Interactive elements should include:

- keyboard support
- accessible labels
- semantic HTML

Do not replace native elements unnecessarily.

---

# 19. Documentation

For non-obvious logic:

Add concise comments explaining "why", not "what".

Avoid redundant comments.

---

# 20. Dependencies

Do not add new npm packages without approval.

Prefer existing project dependencies.

If a package is required:

Document:

- reason
- size impact
- alternatives

---

# 21. File Creation

Before creating a new file:

Check whether the functionality belongs in an existing file.

Prefer extending existing files over creating many small files.

---

# 22. Keep Components Near Their Usage

If a component is only used in one page, keep it within the existing `components/` organization rather than creating a new architecture.

Avoid over-engineering.

---

# 23. Maintain Consistency

Follow existing project conventions.

Do not rewrite code simply because another style is preferred.

Consistency is more valuable than personal preference.

---

# 24. Refactoring

Do not refactor unrelated code while implementing a feature.

Only refactor when:

- fixing a bug
- removing duplication
- improving maintainability for the current task

Large refactors require approval.

---

# 25. Final Principle

When multiple solutions exist:

Choose the one that:

- changes the fewest files
- preserves the existing architecture
- reuses the most existing code
- is easiest for future developers to understand

Favor simplicity over cleverness.
Do not use static hardcoded data. Always use API calls to fetch data.

---

## 5. Frontend UI/UX Industrial Standards (Strict Anti-Cliché Policy)

### 5.1 Strictly Forbidden UI & Copy Patterns
Never generate or import any of the following patterns:
- **Visuals & Colors**: Pure `#FFFFFF` backgrounds, purple/black dark themes, neon colors, basic pastels, rainbow multi-color palettes, harsh gradients, radial blur orbs, or background dot grids.
- **Containers & Elevation**: Drop shadows (`shadow-md`, `shadow-lg`), soft rounded corners (`rounded-lg`, `rounded-xl`, `rounded-2xl`), or colored left border stripes (`border-l-4`) on cards/alerts.
- **Layouts**: 3-equal-feature-cards-in-a-row, Bento grids, fake macOS terminal windows, or 3-tier pricing cards.
- **Icons & Accents**: `lucide-react` icons, sparkle/AI stars, emojis anywhere in the UI or code, checkmark bullet lists, or sliding/bouncing hover arrows.
- **Typography & Copy**: `Inter`, `Geist`, or `Space Grotesk` fonts; em-dashes (`—`); rhetorical contrast copy ("It's not X; it's Y").
- **Interactions**: Hover animations on non-clickable containers, `scale` transforms on hover, missing loading states (raw "Loading..." text), or missing Terms of Service / Privacy Policy pages.

---

### 5.2 Required Design System & Replacements

#### A. Color Palette (Matte Technical Neutrals + Single Industrial Accent)
- **Light Mode Surfaces**:
  - Primary Canvas: `#F7F6F2` (Warm Alabaster)
  - Elevated Surface / Panel: `#EFECE6` (Stone 100)
  - Interactive / Hover Surface: `#E5E0D8`
  - Structural Hairline Border: `1px solid #D6D3CD`
  - Primary Text: `#141413` | Secondary Text: `#575653` | Muted Text: `#8A8884`
- **Dark Mode Surfaces (If Applicable)**:
  - Primary Canvas: `#0D0F11` (Carbon Slate)
  - Elevated Surface / Panel: `#14171A`
  - Structural Hairline Border: `1px solid #262A2E`
  - Primary Text: `#EDEDEC` | Secondary Text: `#9BA1A6`
- **Accent & Semantic Colors (Flat, High-Contrast, Non-Neon)**:
  - Primary Brand Accent: `#D94E1F` (Industrial Oxide Orange) or `#0F52BA` (Technical Cobalt)
  - Status Operational: `#15803D` | Status Warning: `#B45309` | Status Critical: `#B91C1C`

#### B. Typography & Numeric Discipline
- **UI Sans**: `Plus Jakarta Sans` or `IBM Plex Sans` (weights: `400`, `500`, `600`; tight tracking `-0.02em` on headings).
- **Technical & Data Mono**: `IBM Plex Mono` or `JetBrains Mono` with `font-variant-numeric: tabular-nums` mandatory on all table cells, timestamps, coordinates, IDs, counters, and badges.
- **Copywriting Rules**:
  - Use direct, engineering-grade, factual prose.
  - Replace all em-dashes (`—`) with colons (`:`), semicolons (`;`), or separate sentences.
  - Never use "It's not X; it's Y" phrasing. State what the system does and its measurable output.

#### C. Geometry, Borders & Layout Architecture
- **Corner Radius**: Maximum `2px` (`rounded-sm`) or `0px` (`rounded-none`) for panels, tables, inputs, and buttons.
- **Elevation**: Zero `box-shadow`. Separate sections using exposed `1px solid` hairline grids and subtle background contrast shifts.
- **Page Structure**:
  - Use **Asymmetric 2-Column Splits** (e.g., `4 cols` sticky context/controls on the left, `8 cols` live interactive workspace or specification ledger on the right).
  - Replace 3-card feature rows with **Full-Width Architectural Rows** divided by `1px` horizontal hairlines, indexed with monospaced numerals (`01`, `02`, `03`).
  - Replace Bento grids with **Structured Data Matrices** or **CAD-style Schematic Grids** where every cell has a functional purpose.
  - For pricing or tiering, use a **Single Specification Ledger** or an **Interactive Resource Calculator** (e.g., slider for active streams/nodes calculating exact cost).

#### D. Icons, Demonstrations & Micro-Interactions
- **Iconography**: Use `@phosphor-icons/react` (regular or light weight) or `@radix-ui/react-icons` only where functional (navigation, actions). Prefer monospaced text badges (`[LIVE]`, `[ERR]`, `[04]`) over decorative icons.
- **Product Demos**: Never use fake terminal windows or static marketing placeholders. Render **live interactive components** (e.g., a working filterable event log, interactive zone/camera telemetry table, or live threshold controls).
- **Motion & Hover**: Apply `transition-colors duration-100` only to clickable buttons, links, and table rows. Never animate layout position or scale on hover.
- **Async & Loading States**: Every data-fetching component must have a dedicated `<Skeleton />` state using a subtle neutral pulse (`#E5E0D8` to `#EFECE6`) that matches the exact dimensions of the loaded rows/panels.
- **Legal & Compliance Footer**: Every public layout must include a structured footer with links and functional routes for `/terms` (Terms of Service), `/privacy` (Privacy Policy), system build version, and live backend connection status.

---

## 6. Computer Vision, ByteTrack & Telemetry Lifecycle Rules

### 6.1 Model & Dataset Storage (`backend/ml/`)
- All YOLO object detection and pose estimation models and `data.yaml` files reside strictly inside `backend/ml/`:
  - Crowd Detection: `backend/ml/crowd_detection/data.yaml` & `backend/ml/crowd_detection/weights/`
  - Fall Pose Estimation: `backend/ml/fall_pose/data.yaml` & `backend/ml/fall_pose/weights/`
  - ByteTrack Config: `backend/ml/trackers/bytetrack.yaml`
- Load all model file paths via `resources/application.properties` (`app/core/config.py`).

### 6.2 Real-Time Tracking & State-Transition Alerting
- Every person detected in the stream must be tracked across frames using **ByteTrack** (`track_id`).
- Each tracked person's pose is evaluated per frame and assigned a state of `'NOT_FALL'` or `'FALL'`.
- **Alert Trigger Rule**: A fall alert is inserted into `alerts` (and increments `alerts_sent`) **only on state transition** when a `track_id` changes from `'NOT_FALL'` to `'FALL'` (or if a new `track_id` first appears in a confirmed `'FALL'` state for >N consecutive frames), preventing duplicate alert spam on every frame.

### 6.3 Database Table Lifecycles (Ephemeral vs. Persistent)
1. **`crowd_density` (Live Snapshot)**: Upserted every 5 seconds with current `person_count`, `density_value`, `density_level`, `camera_id`, `camera_url`, `zone_id`, and `timestamp`.
2. **`fall_tracks` (Ephemeral Session Table)**: Stores (`camera_id`, `track_id`, `status`, `confidence`, `timestamp`) while the stream is active. **MUST be cleared (`DELETE FROM fall_tracks WHERE camera_id = ?`) immediately when the user stops/closes the stream.**
3. **`detection_histories` (Persistent Historical Ledger for Chart.js)**: Appended every 5 seconds with (`camera_id`, `zone_id`, `person_count`, `density_value`, `fall_count`, `alerts_sent`, `timestamp`). **NEVER delete or nullify rows in `detection_histories` when a stream ends.**