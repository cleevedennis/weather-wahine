# Tides

## Sources

| Source | Accuracy | Range | Used when |
|---|---|---|---|
| **LINZ** official predictions (standard port + secondary-port offset) | Official | Whole bundled period (currently 2026–2027) | The beach has `linz.hw` set |
| **Open-Meteo** tide model (`sea_level_height_msl`) | About **an hour early** on the West Coast; **wrong inside harbours** | ~9 days | No LINZ offset (fallback only; every beach has one now) |

## What we measured (23 Nov 2026)

Comparing the model against LINZ's official Onehunga table for 23–30 Nov 2026:

- The model gives **the same times for Huia as for Piha** (within 1–2 minutes) — it does not resolve the Manukau Harbour.
- Onehunga's official highs run a steady **1h31–1h49 later** than the model's coastal times. The steady offset suggests
  the model tracks the open-coast tide well, but this is not yet confirmed against LINZ's entrance figures.
- **Confirmed with the LINZ secondary-ports table:** Piha's official high water is only **45 min** before Onehunga, so
  the model's West Coast times were running **about an hour early**. All beaches now use LINZ offsets.

| Date | LINZ Onehunga HW | Model (Huia = Piha) |
|---|---|---|
| Mon 23 Nov | 10:09am, 10:26pm | 8:30am, 8:46pm |
| Tue 24 Nov | 11:00am, 11:18pm | 9:14am, 9:31pm |
| Wed 25 Nov | 11:49am | 10:00am, 10:20pm |

## Offsets in use

From the NZ Nautical Almanac secondary-ports table, 2026–27 (`data/NZNA_Secondary-ports-2026-27.csv`), relative to
**Onehunga** (LINZ port 6375) except the East Coast rows further down. LINZ marks the West Coast beach rows as *approximate*.

| Beach | LINZ row | HW | LW | Note |
|---|---|---|---|---|
| Huia Domain | 6374 Cornwallis | −13 | −17 | no own row; nearest port, real time may be a few minutes earlier |
| Kaitarakihi | 6374 Cornwallis | −13 | −17 | no own row; ~1.5 km away |
| Cornwallis | 6374 Cornwallis | −13 | −17 | |
| Whatipu | 6373 Paratutae Island | −33 | −28 | Paratutae is at Whatipu |
| Karekare | 6375b Piha Beach | −45 | −35 | no own row; nearest port |
| Piha | 6375b Piha Beach | −45 | −35 | approximate (LINZ) |
| Te Henga | 6375d Te Henga / Bethells Beach | −40 | −50 | approximate (LINZ) |
| Muriwai | 6375e Muriwai Beach | −40 | −30 | approximate (LINZ) |

East Coast beaches use a different standard port, named in `linz.port`. None has its own LINZ row, so each uses the
nearest listed open-coast port:

| Beach | Standard port | LINZ row | HW | LW |
|---|---|---|---|---|
| Tāwharanui | Auckland (6400) | 6396b Leigh | −12 | −1 |
| Langs Beach | Marsden Point (6394) | 6396a Mangawhai Heads | +4 | +2 |
| Matapōuri, Whale Bay, Woolleys Bay, Sandy Bay | Marsden Point (6394) | 6393 Tutukaka Harbour | −15 | −10 |

Checked against the Open-Meteo model for 9 days from 27 Dec 2026: Whale Bay and Tāwharanui agree within 10 minutes; at
Langs Beach the model runs 14–29 minutes earlier than these LINZ times.

These are **mean** differences. LINZ also gives a range (e.g. Cornwallis HW −42 to +31 min), so on a given day the
real time can differ by up to about half an hour, depending on springs and neaps. Still far closer than the model.

## Entering LINZ offsets

LINZ publishes **secondary ports** as time differences from a standard port. Find them at
linz.govt.nz → Tides and tidal streams → Tide predictions → **Secondary ports**.

1. Find the row (e.g. Huia, Manukau Harbour Entrance). Check its standard port: Onehunga, Auckland and Marsden Point are
   bundled. For Auckland or Marsden Point add `port: "Auckland"` (or `"Marsden Point"`) after `lw`; any other port's CSVs
   must be bundled first (below).
2. Convert the high-water (and low-water) time differences to minutes: `-1h 34m` → `-94`, `+0h 20m` → `20`.
3. Edit `ALL_LOCATIONS` in `index.html`:

   ```js
   { name: "Huia Domain", group: "Manukau Harbour", lat: -37.003, lon: 174.566, harbour: true, linz: { hw: -94, lw: -100 } },
   ```

   `lw` may stay `null` (then `hw` is used for low waters too; only the curve shape is affected).
4. Run `npm test`. Then open the page: the tide card should read *"Official LINZ prediction (Onehunga −1h 34m)"*
   and times should equal the Onehunga table plus the offset.

Kaitarakihi and Cornwallis may not have their own LINZ rows; use the nearest listed port (e.g. Huia) and say so in a
comment. Whatipu and Karekare sit near the harbour entrance; Piha, Te Henga and Muriwai are open coast — use the closest
published secondary port for each.

## Adding a beach

Add an entry to `ALL_LOCATIONS` with `name`, `group` (picker heading), `lat`, `lon` and `linz: { hw: null, lw: null }`.
Set `harbour: true` for anywhere inside a harbour: it then shows weather only (no model tides or offshore swell) until
it has a LINZ offset. Order the list as it should appear.
Update the expected beach list in `tests/linz.spec.js`.

## Refreshing the LINZ data (yearly)

The daily canary fails **90 days** before the bundled data ends. To add a year:

```bash
for p in "Onehunga" "Auckland" "Marsden Point"; do
  curl -o "data/${p/ /-}_2028.csv" "https://static.charts.linz.govt.nz/tide-tables/maj-ports/csv/${p/ /%20}%202028.csv"
done
python3 tools/linz_to_js.py data/*_20??.csv   # always pass every port together
python3 tools/check_tide_data.py
npm test
```

Older years can be removed from `data/` to keep `tides-data.js` small (~37 KB per port per year).

## `tides-data.js` format

```js
window.LINZ_TIDES = { "port": "Onehunga", "from": "2026-01-01", "to": "2027-12-31",
  "events": [["2026-01-01T03:00", 1.0, 0], ["2026-01-01T09:24", 3.8, 1], ...] };
window.LINZ_TIDES.others = { "Auckland": { ...same shape }, "Marsden Point": { ... } };
```

Each event is `[local time, height (m), 1 = high / 0 = low]`. LINZ CSV times are already local (NZST or NZDT).
`tools/check_tide_data.py` verifies order, strict high/low alternation, plausible heights and gaps, and remaining days.

## Licence

Tide predictions © Toitū Te Whenua Land Information New Zealand, CC BY 4.0 — attribution is shown in the page footer.
