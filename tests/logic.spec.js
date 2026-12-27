// Tide maths and the sunny / tide / swell rules.
const { test, expect } = require('@playwright/test');
const { marineSine, marinePeaks, weatherDaily, weatherHourly, openPage, days } = require('./helpers');

test('high-tide times are accurate on a known curve, including near midnight', async ({ page }) => {
  await openPage(page);
  const r = await page.evaluate(() => {
    const t = [], l = [];
    for (let h = 0; h < 72; h++) { t.push(`2026-11-${23 + Math.floor(h / 24)}T${String(h % 24).padStart(2, '0')}:00`); l.push(Math.cos(2 * Math.PI * (h - 23.83) / 12.42)); }
    return findHighTides(t, l);
  });
  const expected = [-1, 0, 1, 2, 3].map((k) => 23.83 + k * 12.42).filter((h) => h > 1 && h < 71);
  expect(r).toHaveLength(expected.length);
  r.forEach((got, i) => {
    const gotH = (Date.parse(got.date + 'T00:00Z') - Date.parse('2026-11-23T00:00Z')) / 3600e3 + got.mins / 60;
    expect(Math.abs(gotH - expected[i]) * 60).toBeLessThan(3);
  });
  expect(r[1]).toMatchObject({ date: '2026-11-23' });
  expect(r[1].mins).toBeGreaterThan(1420);
});

test('tide window edges: 11:00 and 4:00pm count, 4:06pm and 10:54am do not', async ({ page }) => {
  await openPage(page, { marine: marinePeaks(4, [11, 24 + 16, 48 + 16.1, 72 + 10.9]), weather: weatherDaily(4) });
  expect((await days(page)).map((d) => d.tide)).toEqual([true, true, false, false]);
});

test('daily fallback rules: 22° and 39% rain count, 21.9° / overcast / 40% rain do not', async ({ page }) => {
  const w = weatherDaily(5, (i) => [{ tmax: 22, rain: 39 }, { tmax: 21.9 }, { code: 3 }, { code: 2, rain: 40 }, { code: 1, rain: null }][i]);
  await openPage(page, { weather: w, marine: marineSine(5) });
  expect((await days(page)).map((d) => d.sunny)).toEqual([true, false, false, false, true]);
});

test('sunny is judged on the tide window hours, not the whole day', async ({ page }) => {
  const w = weatherHourly(3, (i) => ({ code: 53, rain: 40 }), (d, h) => {
    if (d === 0 && h >= 6 && h <= 8) return { code: 53, rain: 60 };   // early drizzle only
    if (d === 1 && h === 13) return { code: 53, rain: 60 };            // drizzle at 1pm
    if (d === 2) return { temp: h === 17 ? 23 : 19 };                  // warm only at 5pm
    return {};
  });
  await openPage(page, { weather: w, marine: marineSine(3) });
  const d = await days(page);
  expect(d.map((x) => x.hourly)).toEqual([true, true, true]);
  expect(d.map((x) => x.sunny)).toEqual([true, false, false]);
});

test('settings re-filter days; reversed or empty settings are handled', async ({ page }) => {
  await openPage(page, { marine: marinePeaks(3, [13, 24 + 13, 48 + 16]), weather: weatherDaily(3) });
  await page.click('#settings summary');
  await page.fill('#minTemp', '26'); await page.dispatchEvent('#minTemp', 'change');
  expect((await days(page)).every((d) => !d.sunny)).toBe(true);
  await page.fill('#from', '17:00'); await page.fill('#to', '11:00'); await page.dispatchEvent('#to', 'change');
  expect((await days(page)).map((d) => d.tide)).toEqual([true, true, true]);  // swapped to 11:00–17:00
  await page.fill('#minTemp', ''); await page.dispatchEvent('#minTemp', 'change');
  expect((await days(page)).every((d) => d.sunny)).toBe(true);                 // falls back to 22°
  await expect(page.locator('#best')).not.toContainText('NaN');
});

test('best days lists the top 4 by score, best first, each tagged with its score band', async ({ page }) => {
  // Day 1 is rainy (out); days 3 and 6 are cloudy and cool, so they score lower than the rest.
  await openPage(page, { marine: marineSine(16), weather: weatherDaily(16, (i) => (i === 1 ? { rain: 70 } : i === 3 || i === 6 ? { code: 3, tmax: 18 } : {})) });
  const ranked = await page.evaluate(() => state.days.map((d, i) => ({ i, s: d.score })).filter((x) => x.s != null && x.s >= MIN_SCORE)
    .sort((a, b) => b.s - a.s || a.i - b.i).map((x) => x.i));
  expect(ranked.length).toBeGreaterThan(4);
  const shown = await page.locator('#best .day-row').evaluateAll((els) => els.map((e) => +e.dataset.i));
  expect(shown).toEqual(ranked.slice(0, 4));
  expect(shown).not.toContain(1);
  const bands = await page.evaluate((ix) => ix.map((i) => medalFor(state.days[i].score)), ranked.slice(0, 4));
  await expect(page.locator('#best .medal')).toHaveText(bands.map((m) => m[0].toUpperCase() + m.slice(1)));
  await expect(page.locator('#bestCount')).toHaveText(`Top 4 of ${ranked.length}`);
  await expect(page.locator('#dayPick option', { hasText: /Platinum|Gold|Silver|Bronze/ })).toHaveCount(ranked.length);   // every ranked day carries its medal
});

test('medal scoring: temperature counts most, cloud loses points, rain or cold days are out', async ({ page }) => {
  const cases = [{}, { code: 2 }, { code: 3 }, { tmax: 19 }, { rain: 30 }, { code: 61 }, { tmax: 17 }, { tmax: 16 }, { code: 53 }, { rain: 60 }];
  await openPage(page, { weather: weatherDaily(10, (i) => cases[i]), marine: marinePeaks(10, cases.map((_, d) => d * 24 + 13.5)) });
  expect(await page.evaluate(() => state.days.map((d) => d.score))).toEqual([10, 9, 6, 7, 9, null, 5, null, 6, null]);
});

test('a cloudy day never beats silver, however warm', async ({ page }) => {
  await openPage(page, { weather: weatherDaily(3, () => ({ code: 3, tmax: 30, rain: 0 })), marine: marinePeaks(3, [13.5, 37.5, 61.5]) });
  expect(await page.evaluate(() => state.days.map((d) => d.medal))).toEqual(['silver', 'silver', 'silver']);
});

test('a high tide within 90 minutes of the window ranks, for one point less', async ({ page }) => {
  await openPage(page, { weather: weatherDaily(5), marine: marinePeaks(5, [13, 24 + 10, 48 + 17, 72 + 9, 96 + 18]) });
  expect(await page.evaluate(() => state.days.map((d) => d.score))).toEqual([10, 9, 9, null, null]);
  await page.selectOption('#dayPick', '1');
  await expect(page.locator('#tideWin')).toHaveText('✓ Just outside your window');
  await page.selectOption('#dayPick', '3');
  await expect(page.locator('#list .day-row')).toContainText('no high tide in reach');
});

test('weather is judged around the high tide; one drizzly hour does not rule a day out', async ({ page }) => {
  const w = weatherHourly(5, () => ({}), (d, h) => {
    if (d === 0 && h === 13) return { code: 53, rain: 30 };              // one drizzly hour
    if (d === 1 && h >= 12 && h <= 15) return { code: 53, rain: 30 };    // drizzle throughout: scores like cloud
    if (d === 2 && (h === 13 || h === 14)) return { code: 61, rain: 50 };  // two hours of rain: out
    if (d === 3 && h === 13) return { code: 95, rain: 30 };              // any storm: out
    if (d === 4 && h === 9) return { code: 63, rain: 90, temp: 30 };     // hours away from the tide are ignored
    return {};
  });
  await openPage(page, { weather: w, marine: marinePeaks(5, [0, 1, 2, 3, 4].map((d) => d * 24 + 13.5)) });
  expect(await page.evaluate(() => state.days.map((d) => d.score))).toEqual([9, 5, null, null, 10]);
});

test('today leaves the ranking an hour after its high tide but keeps its medal', async ({ page }) => {
  await openPage(page, { weather: weatherDaily(3), marine: marinePeaks(3, [13, 37, 61]) });
  expect(await page.evaluate(() => state.ranked.map((r) => r.i))).toEqual([0, 1, 2]);
  await page.clock.setFixedTime(new Date('2026-11-23T14:30:00+13:00'));
  await page.evaluate(() => update(false));
  expect(await page.evaluate(() => [state.ranked.map((r) => r.i), state.sel, state.days[0].medal])).toEqual([[1, 2], 1, 'platinum']);
});

test('medal bands: platinum 9–10, gold 7–8, silver 5–6, bronze 3–4, under 3 none', async ({ page }) => {
  await openPage(page);
  expect(await page.evaluate(() => [null, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(medalFor)))
    .toEqual([null, null, null, null, 'bronze', 'bronze', 'silver', 'silver', 'gold', 'gold', 'platinum', 'platinum']);
});

test('best days with fewer than 4 ranked days shows just those', async ({ page }) => {
  await openPage(page, { marine: marineSine(3), weather: weatherDaily(3, (i) => (i === 2 ? { rain: 70 } : {})) });
  await expect(page.locator('#best .day-row')).toHaveCount(2);
  await expect(page.locator('#bestCount')).toHaveText('2 days');
  await expect(page.locator('#best')).not.toContainText('line up');
});

test('big swell (≥ 2.5 m) is flagged everywhere; small swell is not', async ({ page }) => {
  await openPage(page, { marine: marineSine(3, 13.2, (d) => (d === 2 ? 3.2 : 1.1)), weather: weatherDaily(3) });
  const d = await days(page);
  expect(d.map((x) => x.bigSwell)).toEqual([false, false, true]);
  await expect(page.locator('#heroBadges')).toContainText('Swell 1.1 m');
  await expect(page.locator('#list .warn-text')).toHaveCount(0);
  await page.selectOption('#dayPick', '2');
  await expect(page.locator('#list .warn-text')).toHaveText(['3.2m swell']);
  await expect(page.locator('#heroBadges')).toContainText('Big swell 3.2 m');
  await expect(page.locator('#heroBadges .badge.warn svg.i')).toHaveCount(1);   // line warning icon, not emoji
});

test('wording: no "Beach day", no swim-safety notice, no calendar card', async ({ page }) => {
  await openPage(page);
  expect(await page.content()).not.toContain('Beach day');
  await expect(page.locator('a[href*="safeswim.org.nz"]')).toHaveCount(0);
  await expect(page.locator('#cal')).toHaveCount(0);
});
