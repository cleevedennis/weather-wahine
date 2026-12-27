# User guide

## Choosing a beach

Tap the beach name at the top to switch. Beaches are grouped **Manukau Harbour** and **West Coast**:

| Beach | Tide source today |
|---|---|
| **West Coast:** Whatipu, Karekare, Piha, Te Henga, Muriwai | Official LINZ (Karekare uses Piha's offset) |
| **Manukau Harbour:** Huia Domain, Kaitarakihi, Cornwallis | Official LINZ (Cornwallis offset; Huia and Kaitarakihi have no LINZ row of their own). No swell shown inside the harbour |

The tide card says which source is in use, e.g. *"Official LINZ prediction (Onehunga −1h 40m)"* or
*"Open-Meteo tide model (estimate; can be about an hour out)"* (only for a beach without a LINZ offset). The app opens on the last beach you picked.

## Settings (⚙︎ Tautuhinga)

| Setting | Default | Meaning |
|---|---|---|
| High tide from / until | 11:00 – 16:00 | Your ideal high-tide window. Both ends count. A high tide up to 90 minutes outside it still ranks, for one point less. If "from" is later than "until" they're swapped. |
| Minimum temp (°C) | 22 | Your target. Each degree below it costs a point; more than 5° below can't rank. |

Empty or invalid entries fall back to the defaults. Settings are remembered on that device.

## Reading the screen

- **Top section** — opens on the **best day coming up** (today if no day has a medal). It shows the temperature and
  weather **around high tide**, the day's high/low, and badges for its medal, high-tide time, rain chance, swell and
  UV. A red **Big swell** badge appears at 2.5 m+. A link underneath compares today; tap any day to switch to it.
- **Share this day** — sends the beach, day, temperature and high tide by text or chat, with a link that opens the app
  on that beach and day. Where sharing isn't supported it copies the text instead.
- **Ngā rā pai · Best days** — the 4 best days in the forecast, best first (ties go to the earlier date). Today drops
  out an hour after its high tide. If the tide source doesn't cover all 16 days, a note says when tide data ends.
  Each day scores up to 10 points, **mostly on temperature**:

  | | Points |
  |---|---|
  | Temperature | 5 at or above your minimum, 1 less per degree below; more than 5° below is out |
  | Sky | Sunny 2, partly cloudy 1, cloudy, fog or drizzle −2 (so silver at best) |
  | High tide | 2 in your window, 1 within 90 minutes of it; otherwise the day can't rank |
  | Rain chance | Under 20% 1; 60% or more, real rain or a storm is out |
  | Swell | 2.5 m+ −1 |

  **Platinum** 9–10, **Gold** 7–8, **Silver** 5–6, **Bronze** 3–4. Two days can share a medal.
- **🌊 Te tai · Tide** — the day's tide curve with your window shaded, high-tide times, whether one falls in the window,
  and the tide source. On "Today" a dotted line marks the current time.
- **Matapae huarere · 16-day forecast** — a dropdown of all 16 days, each with its temperature, sky and medal. Pick one and the
  whole page shows that day. Its row sits underneath, in the same layout as Best days: temperature (coloured by warmth),
  medal, then the weather, high tide, rain chance, and swell at 2.5 m+.

### Which hours the weather comes from

The 2 hours either side of the day's high tide (or your window, if no high tide is in reach): the warmest hour, the
highest rain chance and the average cloud. One drizzly hour doesn't spoil a day: drizzle counts when it lasts most of
those hours, rain when it lasts two, and a storm always.

### Forecast range

- Weather: 16 days (reliability drops after about 7).
- Swell: about 10 days.
- Tides: about 9 days from the model; the whole year from LINZ tables.

## Calendar export

Settings → **⤓ Add to calendar** downloads an `.ics` file with one event for each day in Best days: a 2-hour
event centred on the high tide, e.g. *"★ Platinum · High tide 1:12pm · 22°C · 5% rain · 1.1 m swell (Piha)"*.

Re-importing updates days that still have a medal, but days that lose theirs stay in your calendar — delete old ones.

## Install on your iPhone

1. Open the page's link in **Safari** (other browsers can't install it on iPhone).
2. Tap **Share** → **Add to Home Screen** → **Add**.

It appears as **Weather Wahine** with a sun icon and opens full screen like an app. On some iPhones the label is
shortened (e.g. "Weather Wa…") because Home Screen names have limited room.

- **Updates:** reopening it after an hour, or on a new day, refreshes the forecast automatically.
- **Offline:** after it has loaded once with signal, it still opens without signal. It shows the last forecast it
  saved for that beach, with a yellow note: *"Offline — showing the forecast saved Mon 23 Nov, 6:10 am"*. Days that
  have already passed are dropped. LINZ tide times are built in, so they stay exact offline; model tides and weather
  are as of the saved time.
- **New versions** of the page arrive automatically the next time it opens with signal.
- **Removing it:** press and hold the icon → Remove App.

Offline mode needs the page to be served from a web address (e.g. GitHub Pages). Opening `index.html` straight from
a file works, but without offline support.

On Android, Chrome offers **Install app** from its menu.

## Safety

The page is a planning aid, not a safety forecast. Always check official tide tables before relying on tide times
for access around rocks (e.g. Whatipu, Karekare), swim between the flags, and check
[Safeswim](https://safeswim.org.nz/) and surf conditions on the day.
