# Frontend Project Rules & Industrial Standards

## 1. Exports
- **Never use `export default`** from any Custom component (e.g., `CustomCard`, `CustomButton`, `CustomDialog`, etc.).
- Always use **named exports**: `export function ComponentName` or `export const ComponentName`.
- Pages (e.g., `Home.tsx`, `Dashboard.tsx`, `Login.tsx`) may use `export default` since they are registered in the router.

## 2. Responsiveness
- **All code must be fully responsive** across all device sizes: smartwatch (< 200px), mobile (< 640px), tablet (640px–1024px), laptop (1024px–1440px), and desktop (1440px+).
- Use Tailwind responsive prefixes (`sm:`, `md:`, `lg:`, `xl:`, `2xl:`) for layout breakpoints.
- Never hardcode pixel dimensions — prefer relative units (`w-full`, `max-w-*`, `min-h-*`, percentage classes) for layout containers.

## 3. Component Structure & Quality
- **Props interfaces and type definitions must be defined inside the component file** — not in separate files.
- Optional props must be marked with `?` and documented inline.
- **DRY (Don't Repeat Yourself)** — No duplicated logic, styles, or helper code. Extract shared logic into utilities or sub-components.
- **No long files** — Keep each file concise and focused. If a file gets too long, split into smaller sub-components.
- **No hardcoded colors or values** — Colors, sizes, and thematic values must be passed via props or defined in `index.css` theme tokens. Never hardcode Tailwind classes for colors directly if a prop-driven approach already exists.

## 4. Redux Standard Unidirectional Connection Flow
- **Strict Redux Cycle**: All application and shared domain state must strictly adhere to the standard Redux unidirectional data flow:
  1. **Component (UI)**: Invokes action creators and dispatches them via typed `useAppDispatch()`.
  2. **Action Creator / Actions**: Dispatches actions and forwards them to the Redux Store.
  3. **Store & Reducer**: Pure slice reducers handle actions and immutably update the centralized state tree.
  4. **State & Selectors**: Components consume state via typed `useAppSelector()`, reactively updating the UI.
- **No Disconnected Local State**: Never use isolated local `useState` for state that is already managed or intended for Redux slices (`auth`, `zone`, `metrics`, `alert`, `camera`, `ui`, `settings`, `contact`). Always wire UI triggers to slice action creators and derive view state from selectors.
- **Typed Hooks Only**: Always use `useAppDispatch` and `useAppSelector` from `hooks/storeHooks.ts` — never use untyped raw `useDispatch` or `useSelector`.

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
