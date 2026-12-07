# EdoBu — Design guide

*v1.0 "Midnight" — chosen by Edoardo, 1 Dec 2026. Replaces the v0.1 "squared notebook" draft. Updated 1 Dec 2026 with navigation and phases B–H.*
*Reference mock-up: `design/mockups/direction.html?d=a` (open via the dev server).*

## Concept: Midnight

A premium, dark finance app with the calm confidence of a good banking app. The look comes straight from the **EB icon**: deep navy, a gradient from near-black (top-left) to ink blue (bottom-right), white and light-blue type. Depth instead of flat lines: soft cards that sit slightly above the background, gentle glows, rounded shapes.

Inspiration (principles only, never layouts or branding): the polish of **Copilot Money**, the clarity of **Monarch**, the confident darkness of modern banking apps.

**Always dark.** EdoBu has one look, on every device and whatever the phone's light/dark setting.

**One focal moment per screen.** On Home it's the hero card: the big amount on the icon's gradient. Everything else is calmer.

## Colour

| Token | Value | Use |
|---|---|---|
| `canvas` | `#0A0F1E` | Page background |
| `surface` | `#131B33` → `#10172C` (top → bottom) | Cards, sheets |
| `raised` | `#1A2442` | Inputs, chips, segmented control, hover |
| `line` | `rgba(143,176,255,.10)` | Card borders, dividers, chart grid |
| `fg` | `#EEF2FA` | Main text, big numbers |
| `muted` | `#8C97B2` | Secondary text, labels, axis text |
| `accent` | `#8FB0FF` | Links, active tab, chart line, focus ring |
| `accent-strong` | `#3C63E0` | Primary buttons (gradient `#8FB0FF → #3C63E0`) |
| `positive` | `#7FE0B0` | Money in (`+€300,00`) |
| `danger` | `#FF6B7A` | Overspending and errors only — always with an icon and words, never colour alone |
| Hero gradient | `#0E1424` → `#1E3A8A` (top-left → bottom-right) | Hero card, app icon, lock screen |

### Category and group colours

**Colour follows the group.** Each group has one hue; every category in it shows that hue (its icon badge, its bar). So "Travel" the group and "Travel" the category always match, and the app uses at most 8 hues.

| Slot | Hue | Starting group |
|---|---|---|
| 1 | `#7FE0B0` mint | Essentials |
| 2 | `#8FB0FF` blue | Leisure |
| 3 | `#6FD3E8` cyan | Health & fitness |
| 4 | `#FFC27A` amber | Food out |
| 5 | `#F5A3C7` pink | Shared & social |
| 6 | `#FF9E7A` coral | Travel |
| 7 | `#B9A6FF` lavender | Subscriptions |
| 8 | `#D4E87A` lime | (free) |

Categories without a group: income and paybacks use `positive`; savings/transfers and money held for others use `muted`; expenses without a group use `muted`. "Not sorted yet" is `#4A5573`.

Icon badges use the hue at 16% opacity as background and the full hue for the icon.

## Type

- **Schibsted Grotesk** for everything (Google Fonts), weights 400 / 500 / 600 / 700.
- Hero amount 52px / 700, letter-spacing −3%, cents at 45% size and 70% opacity: **€275**,85.
- Page title 20px / 600 · section title 16px / 600 · body 14–16px / 400–500 · small 12–13px / 500.
- **Tabular figures only where numbers line up in a column** (amounts in lists and tables). Big numbers, pills and labels use normal figures: tabular figures make the comma look detached.
- Amounts: `€1.234,56`, money out `−€25,20`, money in `+€300,00` (in `positive`).
- Sentence case everywhere. No ALL-CAPS.

## Shapes and layout

- Cards: radius 24px, padding 18px, `surface` gradient, 1px `line` border, soft shadow `0 10px 30px rgba(0,0,0,.35)`. 14px between cards.
- Icon badges: 36–40px, radius 12px. Inputs and chips: `raised`, radius 12–14px.
- **No built-in phone dropdowns** (they're grey and ignore the theme). Choosing a category opens an EdoBu sheet (`CategoryPicker`): search, grouped by type, icon badges, the current choice ticked.
- Bottom navigation: a floating pill (radius 24px, blurred `surface` at 78%), 14px from the screen edges; the **+** button is a raised gradient square (radius 17px) in the middle — still the most prominent control.
- Mobile-first, 18px side padding. Desktop: same screens, two columns, max ~1100px.

## Navigation

- **Bottom tabs** (daily use): Home · Activity · **+** · Plan · Insights. Heroicons, outline when inactive, solid when active.
- **Slide-in menu** (the EB button, top left of every screen): Money (Budgets and goal, Trends, Bank connection, To review, Import from N26) · Organise (Categories, Groups, Rules) · Account (Notifications, Fingerprint lock, Log out). Each item has a tinted icon badge.
- **Hide amounts** (eye button, top right of every screen): replaces every amount with `€••••` and every percentage with `••%` until tapped again; charts keep their shapes. Remembered per device.
- **Banners on Home**, only when there's something to act on: payments to review, N26 access ending, a subscription that changed price, last month's review (first week of a month).

## Charts

- **Where it went:** one row per category — icon badge, name, a thin rounded progress bar in the group's hue, amount and number of payments on the right. Largest first, top 7 + "Other".
- **By group:** one segmented bar (rounded, 3px gaps) plus a two-column legend with percentages.
- **Spending over the period:** cumulative "spent so far" line in `accent` with a soft gradient fill, and the previous period as a dashed `muted` line, so it's clear whether I'm ahead or behind. Tap/hover shows the value.
- **Forecast:** in the month I'm in, a dotted `accent` line continues the spending line from today to where the month is likely to end.
- **Calendar:** the month as a 7-column grid (Monday first); each day shaded in `accent` by how much I spent (darker = more). Future days have a dashed outline and dots: green for income expected, amber for a subscription due.
- **Cash flow:** money in on the left → a white middle bar → groups and what's left/saved on the right; band thickness = amount. Expected income is striped; "From savings" (when I overspent) is amber. Drawn as SVG, labels with a dark outline.
- **Trends:** stacked monthly bars (group hues; categories inside a group differ by strength), money in as a dotted `positive` line, the running month paler. Rows with a small sparkline and "last month ↑/↓ %".
- **Month in Review:** full-screen pages swiped like a story, progress bars at the top, one idea per page, the first page on the hero gradient.
- Every chart has "Show as table". Tapping a bar, row, day or month opens what's behind it.
- Labels and numbers use `fg` / `muted`, never the series colour. Light grid lines only.

## Motion

Motion makes it feel finished, but never slows me down. All of it is skipped when "reduce motion" is on.
- The hero amount counts up when the period changes.
- Bars grow from zero when a chart appears (300ms, ease-out).
- Sheets slide up with a slight spring (220ms).
- Buttons and rows shrink to 98% while pressed.
- A short vibration (10ms) confirms Save / Delete on phones that support it.

## Loading

No blank moments: while data loads, show **skeletons** — rounded `raised` shapes in the layout of what's coming, with a slow shimmer.

## Writing

- Plain, short, from my point of view: "Add expense", "Import from N26", "Left this month".
- Buttons say exactly what happens; the confirmation uses the same word ("Save" → "Saved").
- Empty states tell me what to do: "No transactions yet. Add one or import your N26 export."
- Errors say what went wrong and how to fix it, with no apologies.
- **Notifications:** one at a time, never a pile (a newer one replaces the older). The title says what happened ("3 new payments, 1 to review"), the text says what to do or adds the rest. Nothing new, nothing sent.
- **Security explanations:** say what can't happen ("can't move money") before what can.

## Quality floor

Responsive to small phones, visible keyboard focus (2px `accent` ring), AA contrast on `canvas` and `surface`, works with reduce-motion, no horizontal scrolling. Check every screen with a screenshot before calling it done.
