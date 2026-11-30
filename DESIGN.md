# EdoBu — Design guide

*Draft v0.1. Proposal, to be confirmed with Edoardo.*

## Concept: the squared notebook

Before apps, Italians tracked money in a *quaderno a quadretti*: a squared school notebook, with figures in blue ballpoint and a red margin line. EdoBu borrows that feeling (calm, personal, handwritten-ledger clarity) and executes it in a precise, modern interface. It's not a skeuomorphic notebook: no paper textures, no handwriting fonts. The squared grid and the ink colours are the only references.

**Spend the boldness in one place:** the home screen's big monthly number (money left this month), set large in ink blue on a faint squared grid. Everything else stays quiet.

## Colour

| Name | Light | Dark | Use |
|---|---|---|---|
| Paper | `#FBFCFE` | `#12161F` | Background |
| Grid | `#E3E9F2` | `#222A38` | Squared grid on the hero and empty states only; table dividers |
| Ink | `#1E3A8A` | `#8FB0FF` | Primary actions, the main number, links |
| Graphite | `#22262E` | `#E6E9EF` | Body text |
| Pencil | `#6B7280` | `#9AA3B2` | Secondary text, labels |
| Margin red | `#C8102E` | `#FF6B7A` | ONLY for overspending / negative net. Always with an icon + words, never colour alone |

Income is shown with a "+" and graphite text, not green. Money in vs. money out is told by sign and position, not by colour.

## Charts (category colours)

Use this validated categorical palette, assigned in this fixed order (it was checked for colour-blind safety; don't invent new colours):

| Slot | Light | Dark |
|---|---|---|
| 1 | `#257de0` | `#338ced` |
| 2 | `#f47230` | `#e76624` |
| 3 | `#00b894` | `#00a888` |
| 4 | `#f2a600` | `#d28e05` |
| 5 | `#ee7fac` | `#e24d8b` |
| 6 | `#008a17` | `#0aac23` |
| 7 | `#6a4ce2` | `#9887ef` |
| 8 | `#ec4647` | `#eb6263` |

Rules:
- A category keeps its colour everywhere (colour follows the category, never its rank or position).
- Charts show the **top 7 categories + "Other"** (grey). Never more than 8 colours.
- Spending by category → **horizontal bar chart**, sorted largest first, with values labelled. No pie or donut charts.
- Spending over the month → a thin line (2px) or small daily bars; tap/hover shows the day's total.
- One y-axis per chart, never two. Light grid lines, no heavy borders.
- Labels and numbers use text colours (Graphite/Pencil), never the series colour.
- Every chart has a "Show as table" option.

## Type

- **One family: Schibsted Grotesk** (Google Fonts) for everything.
- All money amounts use **tabular figures** (`font-variant-numeric: tabular-nums`) so columns of numbers line up.
- Scale (mobile): hero number 56px / 600, page title 24px / 600, section 18px / 600, body 16px / 400, small 13px / 400.
- Sentence case everywhere. No ALL-CAPS labels.
- Amounts: Italian/European format, `€ 1.234,56`. Negative = `−€ 25,20`.

## Layout (mobile-first)

```
┌────────────────────────────┐
│ November ▾                 │
│ ┌ squared grid ──────────┐ │
│ │  € 212,40              │ │  ← hero: left this month (ink)
│ │  left this month       │ │
│ │  in € 600 · out € 388  │ │
│ └────────────────────────┘ │
│ Where it went              │
│ Food delivery  ███████ 120 │  ← horizontal bars
│ Groceries      █████    84 │
│ Gaming         ███      52 │
│ Other          ██       31 │
│ This month vs last  ↓ 12%  │
│ Recent                     │
│ Today                      │
│  Glovo · Food delivery −15 │
│  …                         │
├────────────────────────────┤
│ Home  Activity  [+]  Import  Settings │
└────────────────────────────┘
```

- Left-aligned content; numbers right-aligned in lists.
- Full-width sections separated by space and a single Grid-colour divider, not stacks of identical rounded cards with shadows.
- The **+** button is the most prominent control: adding a transaction must take under 10 seconds.
- Desktop: same screens, two columns (summary left, transactions right), max width ~1100px.

## Motion

- One moment only: the hero number counts up briefly when the month changes.
- Otherwise motion only responds to actions (sheet opens, item saved). Respect "reduce motion".

## Writing

- Plain, short, from my point of view: "Add expense", "Import from N26", "Left this month".
- Buttons say exactly what happens; the confirmation uses the same word ("Save" → "Saved").
- Empty states tell me what to do: "No transactions yet. Add one or import your N26 export."
- Errors say what went wrong and how to fix it, with no apologies.

## Quality floor

Responsive to small phones, visible keyboard focus, AA contrast, dark mode as its own tuned palette (above), works with reduce-motion. Check every screen with a screenshot before calling it done.
