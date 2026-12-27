// LINZ tide tables: offsets, coverage, and a two-year back-test against the raw CSVs.
const fs = require('fs');
const path = require('path');
const { test, expect } = require('@playwright/test');
const { weatherDaily, openPage, days } = require('./helpers');

function csvHighs(file) {
  const ev = [];
  for (const line of fs.readFileSync(file, 'utf8').replace(/^﻿/, '').split(/\r?\n/)) {
    const r = line.split(',').map((x) => x.trim());
    if (r.length < 6 || !/^\d+$/.test(r[0]) || !/^\d+$/.test(r[3])) continue;
    for (let i = 4; i + 1 < r.length; i += 2) if (r[i] && r[i + 1]) {
      const [h, m] = r[i].split(':').map(Number);
      ev.push([Date.UTC(+r[3], +r[2] - 1, +r[0], h, m) / 60000, +r[i + 1]]);
    }
  }
  ev.sort((a, b) => a[0] - b[0]);
  return ev.filter((e, i) => [ev[i - 1], ev[i + 1]].every((n) => !n || e[1] > n[1])).map((e) => e[0]);
}

test('coast beaches without LINZ offsets use the model; picker is grouped', async ({ page }) => {
  await openPage(page);
  await expect(page.locator('#loc optgroup')).toHaveCount(3);
  await expect(page.locator('#loc optgroup[label="Manukau Harbour"] option')).toHaveText(['Huia Domain', 'Kaitarakihi', 'Cornwallis']);
  await expect(page.locator('#loc optgroup[label="West Coast"] option')).toHaveText(['Whatipu', 'Karekare', 'Piha', 'Te Henga', 'Muriwai']);
  await expect(page.locator('#loc optgroup[label="East Coast"] option')).toHaveText(['Tāwharanui', 'Langs Beach', 'Matapōuri', 'Whale Bay', 'Woolleys Bay', 'Sandy Bay']);
  expect(await page.evaluate(() => state.tideSource)).toBe('model');
});

test('harbour beaches without LINZ offsets show weather only, tides marked not set up', async ({ page }) => {
  const { requests, errors } = await openPage(page, { weather: weatherDaily(16) });
  requests.length = 0;
  await page.selectOption('#loc', 'Kaitarakihi');
  await page.waitForFunction(() => state.key === 'Kaitarakihi');
  expect(requests.some((u) => u.includes('marine'))).toBe(false);          // no model tides or offshore swell
  expect(await page.evaluate(() => state.tideSource)).toBe('pending');
  const d = await days(page);
  expect(d.every((x) => !x.tide && !x.hasTide && x.wave == null)).toBe(true);
  expect(d.some((x) => x.sunny)).toBe(true);                               // weather still works
  await expect(page.locator('#heroNote')).toContainText("Tide times for Kaitarakihi aren't set up yet");
  await expect(page.locator('#tideSvg')).toContainText("aren't set up yet");
  expect(errors).toEqual([]);
});

test('LINZ offsets: times = Onehunga + offset, full coverage, harbour beach gets tides, no model call', async ({ page }) => {
  const { requests } = await openPage(page, { linz: { Piha: { hw: -100 }, 'Huia Domain': { hw: -40, lw: -45 } }, weather: weatherDaily(16) });
  const d = await days(page);
  expect(d[0].highs).toEqual([8 * 60 + 29, 20 * 60 + 46]);       // Onehunga 10:09 & 22:26 − 1h40m
  expect(d.every((x) => x.hasTide)).toBe(true);
  // Refetch Piha: with its LINZ offset set, the marine call asks only for swell.
  requests.length = 0;
  await page.click('#openSettings'); await page.click('#refresh');
  await expect.poll(() => requests.length).toBe(2);
  expect(requests.filter((u) => u.includes('sea_level_height_msl'))).toHaveLength(0);
  await expect(page.locator('#tideSrc')).toContainText('Official LINZ prediction (Onehunga −1h 40m)');
  await page.selectOption('#loc', 'Huia Domain');
  await page.waitForFunction(() => state.key === 'Huia Domain');
  expect((await days(page))[0].highs).toEqual([9 * 60 + 29, 21 * 60 + 46]);
});

test('configured offsets match the LINZ secondary-ports table (Onehunga + difference)', async ({ page }) => {
  await openPage(page, { linz: 'real', weather: weatherDaily(16) });
  // Onehunga 23 Nov 2026 high waters: 10:09 and 22:26 (data/Onehunga_2026.csv)
  const expected = { Piha: -45, Karekare: -45, Whatipu: -33, 'Te Henga': -40, Muriwai: -40,
    'Huia Domain': -13, Kaitarakihi: -13, Cornwallis: -13 };
  for (const [beach, hw] of Object.entries(expected)) {
    if ((await page.inputValue('#loc')) !== beach) {
      await page.selectOption('#loc', beach);
      await page.waitForFunction((b) => state.key === b, beach);
    }
    expect(await page.evaluate(() => state.tideSource), beach).toBe('LINZ');
    expect((await days(page))[0].highs, beach).toEqual([10 * 60 + 9 + hw, 22 * 60 + 26 + hw]);
  }
  await expect(page.locator('#tideSrc')).toContainText('Official LINZ prediction');
});

test('east coast beaches use their own standard port (LINZ table + difference)', async ({ page }) => {
  const { errors } = await openPage(page, { linz: 'real', weather: weatherDaily(16) });
  const day = Date.UTC(2026, 10, 23) / 60000;
  const highs = (port) => csvHighs(`data/${port}_2026.csv`).filter((m) => m >= day && m < day + 1440).map((m) => m - day);
  const tutukaka = ['Marsden-Point', -15, 'Marsden Point −0h 15m'];
  const expected = { 'Tāwharanui': ['Auckland', -12, 'Auckland −0h 12m'], 'Langs Beach': ['Marsden-Point', 4, 'Marsden Point +0h 04m'],
    'Matapōuri': tutukaka, 'Whale Bay': tutukaka, 'Woolleys Bay': tutukaka, 'Sandy Bay': tutukaka };
  for (const [beach, [port, hw, label]] of Object.entries(expected)) {
    await page.selectOption('#loc', beach);
    await page.waitForFunction((b) => state.key === b, beach);
    const d = await days(page);
    expect(highs(port).length).toBeGreaterThan(0);
    expect(d[0].highs, beach).toEqual(highs(port).map((m) => m + hw));
    expect(d.every((x) => x.hasTide), beach).toBe(true);
    await expect(page.locator('#tideSrc')).toHaveText(`Official LINZ prediction (${label})`);
  }
  expect(errors).toEqual([]);
});

test('an old saved tide file without the east coast ports falls back to the model', async ({ page }) => {
  await page.route('**/tides-data.js', async (r) => r.fulfill({ contentType: 'text/javascript',
    body: (await (await r.fetch()).text()).replace(/window\.LINZ_TIDES\.others = .*/, '') }));
  const { errors } = await openPage(page, { linz: 'real', beach: 'Whale Bay' });
  expect(await page.evaluate(() => state.tideSource)).toBe('model');
  expect(errors).toEqual([]);
});

test('LINZ beach still works when the swell feed is down', async ({ page }) => {
  await openPage(page, { linz: { Piha: { hw: -100 } }, marineStatus: 'abort' });
  await expect(page.locator('#status')).toContainText('Updated');
});

test('two-year back-test: every LINZ high tide reproduced to the minute, incl. DST days', async ({ page }) => {
  test.setTimeout(60_000);
  await openPage(page);
  for (const port of ['Onehunga', 'Marsden Point', 'Auckland']) await backTest(page, port);
});
async function backTest(page, port) {
  const files = fs.readdirSync('data').filter((f) => new RegExp(`^${port.replace(' ', '-')}_\\d{4}\\.csv$`).test(f)).map((f) => path.join('data', f));
  expect(files.length, port).toBeGreaterThan(0);
  const expected = files.flatMap(csvHighs);
  const first = new Date(expected[0] * 60000).toISOString().slice(0, 10);
  const last = new Date(expected.at(-1) * 60000).toISOString().slice(0, 10);
  for (const off of [-100, -40, 30]) {
    const got = await page.evaluate(([off, first, last, port]) => {
      const dates = []; for (let d = Date.parse(first + 'T00:00Z') + 864e5; d < Date.parse(last + 'T00:00Z'); d += 864e5) dates.push(new Date(d).toISOString().slice(0, 10));
      const t = linzTides({ linz: { hw: off, lw: off, port } }, dates);
      return { highs: t.highs.filter((h) => dates.includes(h.date)).map((h) => Date.parse(h.date + 'T00:00Z') / 60000 + h.mins), from: dates[0], to: dates.at(-1), nulls: t.level.filter((v) => v == null).length };
    }, [off, first, last, port]);
    const lo = Date.parse(got.from + 'T00:00Z') / 60000, hi = Date.parse(got.to + 'T23:59Z') / 60000;
    const exp = expected.map((m) => m + off).filter((m) => m >= lo && m <= hi);
    expect(got.highs).toEqual(exp);
    expect(got.nulls).toBe(0);
  }
}
