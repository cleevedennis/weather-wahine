# Testing

## Suites

| Suite | Command | Network | Runs in CI | Blocks merges |
|---|---|---|---|---|
| **Gate** (`tests/*.spec.js` except live) | `npm test` | Fully mocked — any non-local request is aborted | Every push / PR | Yes |
| **Live canary** (`tests/live.spec.js`) | `npm run test:live` | Real Open-Meteo APIs | Daily schedule | No |
| Tide data health | `python3 tools/check_tide_data.py [--warn-days N] [--today YYYY-MM-DD]` | None | Gate (`--warn-days 0`) + canary (`90`) | Gate only if malformed/expired |
| Calendar validation | `python3 tools/validate_ics.py test-results/exports` | None | Gate, after the tests | Yes |

Setup: `npm ci && npx playwright install chromium`; for the calendar validator `pip install -r requirements-dev.txt`.

Tests run in Chromium with an iPhone 15 Pro profile and are served over HTTP by `python3 -m http.server`
(the same way GitHub Pages serves the site) — see `playwright.config.js`.

Two things keep the gate deterministic:

- **Pinned clock:** `openPage()` fixes the browser's time to 9am NZDT on 23 Nov 2026 (the first mock day), so results
  don't change with the real date.
- **Service workers blocked** by default, so mocked network calls can't be bypassed. `tests/pwa.spec.js` enables them
  and mocks at the browser-context level instead, which also catches the worker's own requests.

## What the gate covers (45 tests)

**Logic** (`tests/logic.spec.js`)
- High-tide times within 3 minutes on a known curve, including a tide just before midnight
- Window edges: 11:00 and 4:00pm count; 4:06pm and 10:54am don't
- Daily fallback: exactly 22° and 39% rain count; 21.9°, overcast and 40% rain don't
- Best days: top 4 by score, best first, each with its score band, leading the day dropdown (rainy day out); every ranked
  day shows its medal there; fewer than 4 shows just those
- Medal bands: platinum 9–10, gold 7–8, silver 5–6, bronze 3–4, under 3 none
- Medal scoring: known inputs give the expected points; rain or too-cold days are out; cloudy days never beat silver
- Tides within 90 minutes of the window rank for a point less; further out don't
- Weather around the tide: one drizzly hour is fine, lasting drizzle scores like cloud, rain or a storm is out
- Today leaves the ranking an hour after its high tide
- Hourly window: early drizzle with a clear window → sunny; drizzle at 1pm → not; warm only at 5pm → not
- Settings: re-filtering, reversed window swapped, empty values fall back, no "NaN"
- Swell ≥ 2.5 m flagged in the hero; 1.1 m not
- Wording: no "Beach day"; no swim-safety notice; no calendar card

**LINZ** (`tests/linz.spec.js`)
- Without offsets: coast beaches use the model; picker grouped Manukau Harbour / West Coast / East Coast
- Configured offsets for every beach = its standard port + its LINZ difference (`linz: 'real'`); a tide file without the
  east coast ports falls back to the model
- Harbour beaches without offsets: no marine request, tides "not set up yet", weather and sunny days still work
- With injected offsets: times = Onehunga + offset, full 16-day coverage, Huia appears, no model tide request
- LINZ beach still works when the swell feed is down
- **Two-year back-test:** every LINZ high tide for each port in `data/` reproduced to the minute at offsets −100, −40 and +30,
  including daylight-saving changeover days

**Home Screen app** (`tests/pwa.spec.js`)
- Manifest linked and valid (name, standalone, start URL, scope); every icon's PNG matches its declared size;
  maskable icon present; 180px Apple touch icon; iOS meta tags present
- Offline: after one online load, an offline reload shows the saved forecast with the *Offline — showing the
  forecast saved* label; back online it refreshes
- An offline copy three days old drops the past days and starts at the real today

**UI** (`tests/ui.spec.js`)
- Opens on Piha with one request for that beach; no All beaches option, Tournament or Medal days card; the picked
  beach is remembered across a reload; an old saved "All beaches" choice falls back to Piha
- Opens on the best day, with today one pick away; opens on today when no day has a medal
- Heading shows sky and medal, high tide, then rain and swell; "Updated" shows only in Settings, errors stay visible
- 16-day forecast dropdown has every day, starts on the best day, and picking one updates the whole page
- Share sends the day's text and a link that opens on that beach and day
- Tide chart and Settings panels open, and close with the button, Esc or a tap above
- Beach and day labels never cut off from 320px; the day and both buttons fit on one screen
- Resumed page re-fetches when data is over an hour old
- Tide / weather service down → friendly error
- Missing forecast days and tide gaps render without errors
- No sideways scroll or clipped content on iPhone SE, Pixel 7, 320px and desktop (a coast beach and a harbour beach)
- No axe-core accessibility violations, panels included
- Calendar export: valid wrapper, `VTIMEZONE`, lines ≤ 75 bytes, unique UIDs, one event per Best day — saved for the external validator

## Mock helpers (`tests/helpers.js`)

- `marineSine(days, phase, wave)` — semi-diurnal tide with optional per-day wave height
- `marinePeaks(days, hours)` — tide peaks at exact hours, for window-edge tests
- `weatherDaily(days, f)` / `weatherHourly(days, daily, hour)` — daily-only or daily + hourly weather
- `openPage(page, { marine, weather, marineStatus, weatherStatus, linz })` — mocks the APIs and blocks all other
  external requests. By default it blanks every beach's LINZ offset so tides come from the mocked model data; pass
  `linz: { Beach: { hw, lw } }` to set some, or `linz: 'real'` to use the offsets configured in `index.html`
- `days(page)` — a compact view of `state.days` for assertions
- `MOCK_NOW` — the pinned clock time

Mock dates start 23 Nov 2026; LINZ tests rely on that date being inside the bundled data. When the bundled LINZ data
no longer covers it, move `START`/`MOCK_NOW` in `tests/helpers.js` and the expected Onehunga times in `tests/linz.spec.js`.

## Proving the tests bite (mutation check)

On 23 Nov 2026 four deliberate breaks were applied to `index.html` one at a time; each turned the gate red:

| Break | Tests failed |
|---|---|
| Window end made exclusive (`<= to` → `< to`) | 1 |
| Swell threshold raised to 3.5 m | 1 |
| LINZ offset sign flipped | 2 |
| Hourly window ignored | 1 |

Repeat this after major changes to the logic.

## Adding a test

Put offline tests in `tests/*.spec.js` and always go through `openPage()` so the network stays mocked. Anything that
must hit real services belongs in `tests/live.spec.js`, which never gates merges.
