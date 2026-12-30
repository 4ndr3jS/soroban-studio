# Soroban Studio — Flash Anzan Simulator

A polished, local-first web app for learning, practising, and visualising **Flash Anzan** on a realistic, interactive 13-rod Japanese soroban.

The soroban is the centrepiece: every calculation is compiled into real bead moves — placing digits, friends of 5, friends of 10, carries, and borrows — and every bead slides along its rod while the displayed number stays tied to the settled bead state.

Built with **React 19**, **TypeScript**, **Vite**, hand-built **SVG**, and plain CSS. No external APIs, no backend, and no CDN or runtime font requests - the **Inter** variable font (the OpenCode UI typeface) is bundled locally (SIL OFL, license in `src/assets/fonts/OFL.txt`).

**Live demo:** https://4ndr3jS.github.io/soroban-studio/

---

## Quick start

```bash
npm install
npm run dev        # http://127.0.0.1:5173
```

```bash
npm test           # 105 unit tests (Vitest)
npm run typecheck  # strict TypeScript check
npm run build      # production bundle in dist/
npm run preview    # serve the production build at http://127.0.0.1:4173
```

The production build uses relative asset paths (`base: './'`), so `dist/` can be hosted from any subfolder or static file server.

---

## What is inside

### Guided calculation

- Enter any expression with `+` and `−` between whole numbers (up to 40 terms and 13 digits; Unicode minus and full-width plus are accepted). Invalid expressions get a specific inline explanation.
- **Play / Pause / Resume**, **Step forward**, **Step back**, **Restart**, playback speeds `0.5× · 1× · 1.5× · 2×`, and a **Slow-mo** toggle (`0.3×`) that makes each bead move easy to follow.
- **Timeline rail** of operations (`Set 27 → + 16 → + 38 → − 12 = 69`). Click any operation to jump to its first bead move.
- A live **Now happening** card names the rod, digit transition (`7 → 3`), tag (`Friend of 5`, `Friend of 10`, `Carry`, `Borrow`, …), and explains the arithmetic behind each movement.
- The current rod is highlighted on the board with a soft focus column and accent dot on the reckoning bar.
- **Free play** mode turns the same board into a hands-on soroban: click, drag, or use the keyboard (`Tab` to a rod, `↑ ↓ ← →`, `PageUp/PageDown`, `Home/End`, `Backspace` to clear). Clicks and keyboard moves glide beads to their new slots with a quick **150 ms** ease — the value updates immediately, so there is nothing to wait for. Active drags bypass the transition and follow the pointer 1:1. Use any number you build as a Guided calculation.

Try `27 + 16 + 38 - 12`, `100 - 1`, `43 - 16`, or `9999999999999 - 1`.

### Flash Anzan training

- **Configurable rounds:** 1–10 digits per number, 2–20 numbers per round, 200–2000 ms visible time, 50–1000 ms gap, addition-only or mixed `+ / −`, 1–20 rounds.
- **Difficulty presets:** Beginner (1 digit, additive), Intermediate (3 digits, mixed), Advanced (5 digits, mixed), Expert (7 digits, mixed). Adjusting any dial switches to **Custom**; 9–10 digit Master rounds are available through the sliders.
- **Challenge mode:** the soroban is hidden; signed numbers flash in the centre, then vanish. The answer is typed from memory. Subtraction terms use a clear minus sign and vermilion colour; running totals never drop below 1.
- **Demo mode:** the soroban is visible and solves each number in sync. Each term stays on screen until both its flash duration and its bead choreography finish, then the gap runs. The demo can be paused mid-move; the board freezes with it. The final board state is the total you answer from.
- Answer with the button or `Enter`; feedback shows correctness, expected answer, answer time, and the complete signed sequence. A session summary shows accuracy ring, correct count, average time, best run, and round-by-round details. **Train again** starts fresh numbers with the same settings.

### Learn the soroban

Nine progressive lessons, each with a watchable demo and a hands-on practice target:

1. **Meet the soroban** — frame, rods, upper/lower beads, reckoning bar, and on-board callouts.
2. **Zero to nine, one picture each** — the ten rod patterns.
3. **Reading multi-digit numbers** — place values and zero placeholders.
4. **Adding without carries** — left-to-right addition.
5. **Subtracting without borrowing** — direct bead removal.
6. **Friends of 5 and friends of 10** — complement pairs and how they drive the moves.
7. **When a rod crosses ten** — 10-complement subtraction followed by carry, including carry chains.
8. **When a rod needs more** — borrowing, including borrowing from a bare 5 and across zeros (`100 − 1`).
9. **From beads to mental image** — speed habits and the bridge into Flash Anzan.

Lesson 1 includes annotated callouts; lesson 6 includes the complete friend-of-5 and friend-of-10 pair tables. Practice completion is saved, and finishing a lesson marks it complete in the curriculum rail. The final lesson links directly to Flash Anzan.

### Progress dashboard

- **Total problems**, **accuracy**, **average answer time**, **current streak** (consecutive correct answers, plus best run), and **highest difficulty reached** (highest digit band solved correctly).
- **Progress over time:** custom SVG chart with daily volume bars and a smooth accuracy curve over 7, 14, or 30 days. On narrow screens the chart pans horizontally and starts at the most recent days.
- **Performance by difficulty:** accuracy, attempts, and average time across Foundation (1–2 digits), Intermediate (3–4), Advanced (5–6), Expert (7–8), and Master (9–10).
- **Recent answers** table and a local-storage privacy note.

### Design & themes

- **Typography:** every heading, number, label, expression, and control uses one locally bundled, high-readability sans-serif family - **Inter** (variable weight 100-900, optical sizing, tabular numerals), matching the OpenCode desktop UI - with clean Japanese sans fallbacks for the seal/kanji accents. No serif display face and no runtime font fetch.
- **Tactile bead motion:** click/keyboard changes on an interactive board slide with a 150 ms cubic ease-out, while pointer drags remain transition-free for immediate feedback. Guided, Demo, and lesson playback use the timeline clock instead, so these CSS transitions never interfere with choreographed animation.
- **Flat instrument UI (v2):** matte charcoal “ink” theme (default) and warm “paper” light theme; squared 6–10 px corners, 1 px rules, a faint drafting-dot page texture, one vermilion accent, text-tab navigation with an underline, ruled ledger-style metrics and tables, and plain factual copy. No gradients, glows, glass blur, pill chrome, or decorative kanji watermarks. All v2 appearance overrides live in `src/styles/redesign.css`, loaded last.
- Dark theme by default, with a warm light “paper and black lacquer” theme. The theme is applied before first paint and persists.
- The soroban is pure SVG: walnut frame with grain, bevelled edges, mitred corners, bamboo rods, brass unit dots at units and every third rod, a wooden reckoning bar, lens-shaped beads with specular highlights and cast shadows, and engraved place labels.
- Active beads are those touching the reckoning bar. Bead stacks pack contiguously: active lower beads against the bar, inactive lower beads against the bottom of the cavity.
- Responsive layouts for desktop, tablet, and phone. On phones, navigation becomes a bottom dock, interactive boards scroll sideways (starting at the units side), and practice prompts move above the board.

---

## Controls reference

| Area | Input | Action |
| --- | --- | --- |
| Soroban (interactive) | Click / tap upper bead | Toggle its 5 |
| Soroban (interactive) | Click / tap lower bead | Raise beads up to it, or lower it and all beads beyond it |
| Soroban (interactive) | Drag bead vertically | Slide lower beads by pitch, or snap upper bead past its midpoint |
| Soroban (interactive) | Focus rod + `↑`/`↓`/`←`/`→` | Step the rod digit ±1 |
| Soroban (interactive) | `PageUp` / `PageDown`, `Home` / `End`, `Backspace` | ±5, 0 / 9, clear rod |
| Guided | Play / Pause button | Play, pause, resume, replay |
| Guided | Step back / forward | Animate one bead move backward/forward and pause |
| Guided | Operation chip | Glide to the start of that operation |
| Flash | `Enter` in answer field | Submit answer |
| Theme | Top-right switch | Toggle dark/light |

---

## Architecture

```
src/
  engine/                 pure, framework-free logic (unit tested)
    soroban.ts            13-rod bead state, digit ↔ bead conversion, bead moves
    geometry.ts           shared SVG coordinates and bead slot math
    timeline.ts           expression parser, validation, choreography compiler,
                          timeline sampling, easing, demo-safe interpolation
    flash.ts              Flash Anzan config/presets, sequence generation,
                          difficulty bands, synchronized demo schedule
    stats.ts              attempt aggregation, streaks, daily series, bands
    storage.ts            versioned localStorage helpers with validation/fallbacks
  hooks/
    useTimelinePlayer.ts  clock-based transport (play, pause, step, tween, speed)
  components/
    SorobanBoard.tsx      SVG renderer + pointer/keyboard bead interaction
    TransportControls.tsx shared transport UI
    OperationRail.tsx     clickable operation timeline
    LessonStage.tsx       lesson demo + hands-on practice
    Icon.tsx              inline SVG icon set
  pages/
    GuidedPage.tsx        Guided + Free play workspace
    FlashPage.tsx         setup, session state machine, demo stage, summary
    LearnPage.tsx         curriculum rail, lesson copy, progress
    ProgressPage.tsx      metrics, chart, difficulty breakdown, recent answers
  data/
    lessons.ts            nine lessons, blocks, demos, practice targets
  assets/fonts/
    inter-latin-var.woff2   bundled Inter variable font (OFL)
    OFL.txt                 font license
  styles/                 base tokens + per-area stylesheets + responsive rules
                          + redesign.css (v2 flat ink/paper overrides, loaded last)
```

### Engine principles

- **One source of truth per rod.** A rod is `{ upper: boolean, lower: 0..4 }`; its digit is `(upper ? 5 : 0) + lower`. Internal rod order is least-significant first (`rods[0]` = units, 13 rods).
- **Atomic choreography.** A calculation becomes a list of steps. Each step edits exactly one rod, stores before/after bead moves, and has a title and explanation. `values[i]` and `states[i]` record the settled state after the first `i` steps.
- **Authentic algorithms.**
  - Adding 1–4: raise lower beads when they fit; otherwise use the friend of 5 (add 5, remove `5 − amount`).
  - Adding 5–9: add the upper 5, then the lower remainder, unless the sum crosses ten.
  - Crossing ten: subtract the addend's friend of 10 (which itself may use the friend of 5), then carry 1 to the next rod. Carry into 4 uses `+5 −4`; carry through 9 clears it and recurses.
  - Subtracting: remove lower beads / upper 5 when available; otherwise use the friend of 5. If the digit is too small, borrow from the next rod (zeros borrow from further left and become 9 as the ten passes through), then add back the friend of 10.
  - Multi-digit operands are processed most-significant digit first, as on a real soroban.
- **Time-based playback.** Playback is a clock over the compiled timeline. Bead positions are a pure function of the clock: completed steps use the settled state, the active step interpolates its moving beads with cubic ease-in/out and a small per-bead stagger. The numeric readout is the value of the last *settled* state, so it updates exactly when beads land on the bar — during a carry, the board shows valid intermediate states (e.g. `37 → 33 → 43` for `27 + 16`) rather than jumping to the final digit.
- **Pause/step/scrub safety.** Because rendering is sampled from the clock, pause freezes beads mid-move, stepping backward rewinds the actual step, slow-motion simply lowers the clock rate, and no transport action can desynchronise the value from the beads.
- **Flash generation invariants.** Every operand has exactly `digits` digits; mixed sequences keep the running total ≥ 1 at every term and force a subtraction when mathematically possible. 13 rods hold up to `9,999,999,999,999`; even 20 ten-digit operands fit.
- **Demo synchronization.** `buildDemoSchedule` maps each non-zero term to its operation window. `showSpan = max(visibleMs, animationDuration)`, followed by the configured gap. `sampleDemoSchedule` returns both the real-time term state and the timeline clock, so number visibility and bead movement are driven by one schedule.

### Persistence

All data is stored in `localStorage` under versioned keys; corrupted or out-of-range records are filtered or clamped on load.

| Key | Contents |
| --- | --- |
| `soroban.theme.v1` | `dark` or `light` |
| `soroban.guided.v1` | last loaded expression, playback speed, slow-motion flag |
| `soroban.flash.config.v1` | digits, count, visible/gap times, operations, rounds, mode, matched preset |
| `soroban.stats.attempts.v1` | answered rounds (last 5,000): timestamp, config, mode, correctness, answer, expected, response time |
| `soroban.lessons.v1` | completed lesson ids and last selected lesson |

---

## Testing

`npm test` runs 105 Vitest unit tests:

- `soroban.test.ts` — digit/bead mapping, round-trips up to the 13-rod maximum, click/toggle semantics, bead move derivation, board geometry (touching the bar, no overlaps, all states inside the cavity).
- `timeline.test.ts` — parser validation and errors, invariants for every step/operation, explicit 5-complement, 10-complement, carry-chain, borrow-across-zero and 13-digit cases, timeline sampling boundaries, easing/stagger, and a 250-calculation seeded fuzz pass checking every step.
- `flash.test.ts` — presets/clamping, digit ranges 1–10, non-negative mixed sequences, forced subtractions, extreme 10-digit sequences, deterministic seeds, demo schedule visibility/gap/clock alignment.
- `stats.test.ts` — totals, accuracy, average time, current/best streak, sorting, highest band, daily series and month boundaries.
- `storage.test.ts` — defaults, corrupted JSON, quota errors, normalization, clamping, attempt filtering/capping, lesson id validation.
- `lessons.test.ts` — nine unique lessons, required topic coverage, demo validity, practice-target arithmetic, navigation.

The app was also exercised end-to-end in headless Chromium at desktop (1440×1000, 1366×768), tablet (768×1024) and phone (390×844) sizes, including real pointer clicks and drags on beads, keyboard rod input, the 150 ms click glide versus transition-free dragging, guided stepping, all Flash modes (challenge, demo, mixed, 10-digit), lesson completion and reload persistence, progress charts and theme switching.

Interactive clicks and keyboard steps update the numeric value immediately while the bead glides over 150 ms. During a drag the board switches to `is-dragging`, which disables the transition so beads track the pointer without lag; the transition returns when the drag ends. Reduced-motion preferences collapse the glide to effectively instant.

---

## Notes

- A soroban cannot represent negative numbers. Expressions that would drop below zero at any point are rejected with a clear message, as are values above 13 digits.
- Flash attempts from both Challenge and Demo modes count toward progress; the recent-answers table and session summary label Demo sessions so you can tell them apart.
- Everything runs client-side. Clearing site data resets settings, lesson progress, and statistics.
