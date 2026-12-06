# bodycorp

**Your body, as a living data corpus.** Tell bodycorp what you ate, took and did, in plain words (or a meal photo). The AI does the tracking: food and macros, supplements, walking, training, sleep, water, mood and weight. It turns every record into particles you can rearrange to see patterns.

## Two tracks, one app

The first launch runs a **body-link calibration**: about 10 questions (goal, biometrics, activity, training, aesthetic priorities, diet, sleep and stress, supplements, wearables). The live body scans behind the questions as you answer. Each person lands on one track:

- **PHYSIQUE** (Sculpt / Cut / Perform): for people who want to look good, get lean and build muscle. The protein target is higher, you get a training split by days per week, and your priority muscle groups are marked on your body with reticles.
- **DAILY** (Balance / Reset): for everyday people managing energy, sleep, weight and habits. It emphasizes steps, sleep and water, uses gentler calorie targets, and pairs strength work with walking.

From your answers it computes BMR/TDEE (Mifflin–St Jeor), calories, macros, steps, water, sleep, a weekly split, a supplement stack (evidence-backed suggestions are flagged) and a goal-weight projection.

- **Protocol (AI):** today's session, your week, and ranked directives (protein still to eat, walk minutes, water, supplements due, bedtime), each with one-tap logging. "Generate with AI" builds a full plan for the rest of the day with Claude.
- **Body link (beta):** a body score plus Recovery, Fuel, Output and Consistency, all estimated from your logs for now. It also shows sensor status and the roadmap from logging to wearable sync (V2), auto-read (V3) and a closed loop (V4).
- **Recalibrate** any time from More.

## What it does

- **AI logging, no forms.** Type something like *"2 eggs, toast with avocado, black coffee, took creatine, walked 30 min"*. It splits that into 6 records with calories, macros, steps and doses, and shows a live preview as you type.
- **Meal photos and voice.** Snap a plate or dictate a log. This needs Claude (see AI engines below).
- **Ask anything about your own data.** *"How's my protein this week?"*, *"What should I eat for dinner?"*, *"Does sleep affect my mood?"*. Answers use your numbers, trends and correlations.
- **bodysight.** Every record becomes a cloud of particles that you can morph between six forms:
  - **Body**: an anatomical figure. Fuel sits in the core, Move in the legs, Mind in the head, and Stack runs along the spine and nerves.
  - **Grid**: each habit is a band, one column per day.
  - **Wave**: a daily waveform for any lens (calories, protein, steps, sleep, water, mood and more).
  - **Wheel**: a radial calendar with one ring per system.
  - **Spheres**: each system sized by how much you've logged.
  - **Clock**: the time of day you actually eat, walk, train and sleep.
  - The **Anatomy ↔ bodysight** slider blends between the body and the chosen form. **Focus** isolates systems, and **Range** switches between 7, 30 and 90 days.
- **Drawers:** Today (rings, AI brief, supplement checklist, timeline), Fuel (macro stack, protein, top foods), Stack (adherence matrix, add or remove supplements), Move (steps with 7-day average, training), Mind & sleep (mood, sleep, what drives them), Journal (every record, with delete), and More (goals, data).
- **Keyboard:** `⌘K` / `/` opens the logger, `1`–`6` switch forms, `Esc` closes.

## AI engines

bodycorp picks the best engine it can reach:

1. **Claude in the artifact viewer.** When the app is opened as a claude.ai artifact, it uses Claude for parsing, meal photos and answers, and voice dictation works.
2. **Claude via your own server.** Run `server.js` with an `ANTHROPIC_API_KEY`.
3. **On-device.** A built-in parser knows about 90 foods, about 20 supplements, walks, runs, gym sessions, sleep, water, mood and weight. It works offline with no key.

## Run it

```bash
cd bodycorp
# static, on-device AI only:
npx serve .            # or just open index.html

# with Claude:
ANTHROPIC_API_KEY=sk-ant-... npm start   # → http://localhost:3000
# optional: ANTHROPIC_MODEL=claude-sonnet-5-5 (default) · PORT=3000
```

There are no dependencies and no build step. Data stays in your browser (localStorage). The first launch loads a 120-day demo corpus; use **Start fresh** to begin your own.

## Files

| File | What |
| --- | --- |
| `index.html`, `styles.css` | Shell and design system (black, hairlines, monochrome greens) |
| `js/plan.js` | Profile → targets, split, stack, body class; daily protocol; body scores |
| `js/onboard.js` | Sign-up questionnaire (body-link calibration) |
| `js/engine.js` | NL parser, food and supplement knowledge, demo data, stats, correlations, insight answers |
| `js/viz.js` | Particle renderer and the six form layouts |
| `js/app.js` | State, AI routing, command palette, drawers, constellation, HUD |
| `server.js` | Optional zero-dependency server with `/api/parse` (text and photo) and `/api/ask` |

*Not medical advice.*
