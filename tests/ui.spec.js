// Controls, resilience, layout, accessibility and calendar export.
const fs = require('fs');
const { test, expect, devices } = require('@playwright/test');
const { marineSine, weatherDaily, openPage } = require('./helpers');

test('opens on Piha, one beach per request; remembers the picked beach; no All beaches view', async ({ page }) => {
  const { requests, errors } = await openPage(page, { beach: null });
  await expect(page.locator('#loc')).toHaveValue('Piha');
  const names = await page.locator('#loc option').allTextContents();
  expect(names).not.toContain('All beaches');
  expect(names).toHaveLength(14);
  for (const id of ['#tourCard', '#medalCard', '#allIco', '#bestCard', '#listCard']) await expect(page.locator(id)).toHaveCount(0);
  await expect(page.locator('#locLabel')).toHaveText('Piha');
  for (const id of ['#dayPick', '#openTide', '#openSettings']) await expect(page.locator(id)).toBeVisible();
  const lats = requests.filter((u) => u.includes('/v1/forecast')).map((u) => new URL(u).searchParams.get('latitude').split(','));
  expect(lats).toEqual([[expect.any(String)]]);                    // just this beach
  await page.selectOption('#loc', 'Muriwai');
  await page.waitForFunction(() => state.key === 'Muriwai');
  await page.reload();
  await page.waitForFunction(() => state.key === 'Muriwai');
  await expect(page.locator('#loc')).toHaveValue('Muriwai');
  expect(errors).toEqual([]);
});

test('a saved "All beaches" choice from the old version falls back to Piha', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('ww-prefs', JSON.stringify({ loc: 'All beaches' })));
  await openPage(page, { beach: null });
  await expect(page.locator('#loc')).toHaveValue('Piha');
  await page.waitForFunction(() => state.key === 'Piha');
});

test('opens on the best day; today is one pick away', async ({ page }) => {
  await openPage(page, { weather: weatherDaily(16, (i) => (i === 4 ? { tmax: 27 } : { tmax: 19, code: 3 })) });
  await expect(page.locator('#heroKick')).toHaveText('Best day');
  await expect(page.locator('#dayLabel')).toHaveText(/^Fri,? 27 Nov$/);
  await expect(page.locator('#heroTemp')).toHaveText('27°');
  await page.selectOption('#dayPick', '0');
  await expect(page.locator('#dayLabel')).toHaveText('Today');
  await expect(page.locator('#heroKick')).toHaveText('');
  await page.selectOption('#dayPick', '4');
  await expect(page.locator('#heroKick')).toHaveText('Best day');
  await expect(page.locator('#heroTemp')).toHaveText('27°');
});

test('the heading is a short summary; routine updates are shown only in Settings', async ({ page }) => {
  await openPage(page);
  await expect(page.locator('#heroCond')).toHaveText(/^Sunny · ★ Platinum$/);
  await expect(page.locator('#heroTide')).toHaveText(/^High tide \d+:\d\dpm$/);
  await expect(page.locator('#heroFacts')).toHaveText('5% rain · Swell 1.1 m');
  await expect(page.locator('#status')).toHaveClass(/sr-only/);
  await page.click('#openSettings');
  await expect(page.locator('#updated')).toContainText('Updated');
});

test('with no medal days it opens on today and says so', async ({ page }) => {
  await openPage(page, { weather: weatherDaily(16, () => ({ rain: 90 })) });
  await expect(page.locator('#dayLabel')).toHaveText('Today');
  await expect(page.locator('#heroNote')).toHaveText('No medal days in the next 16 days');
});

test('the 16-day forecast is a dropdown; picking a day shows it everywhere', async ({ page }) => {
  await openPage(page, { weather: weatherDaily(16, (i) => (i === 4 ? { tmax: 27 } : { tmax: 19, code: 3 })) });
  const pick = page.locator('#dayPick');
  await expect(pick.locator('option')).toHaveCount(16);
  await expect(pick).toHaveValue('4');                                 // starts on the best day
  await expect(pick.locator('option[value="0"]')).toHaveText(/^Today: 19° /);
  await expect(pick.locator('option').nth(0)).toHaveText(/^Fri,? 27 Nov: 27° Sunny · Platinum$/);
  await pick.selectOption('15');
  await expect(page.locator('#dayLabel')).toHaveText(/^Tue,? 8 Dec$/);
  await expect(page.locator('#tideDay')).toHaveText(/Tue,? 8 Dec/);
});

test('share sends the day and a link that opens on that beach and day', async ({ page }) => {
  await page.addInitScript(() => { navigator.share = async (d) => { window.shared = d; }; });
  await openPage(page);
  await page.selectOption('#dayPick', '2');
  await page.click('#share');
  const shared = await page.evaluate(() => window.shared);
  expect(shared.text).toMatch(/^Piha, Wednesday,? 25 Nov: 22°, sunny, high tide \d+:\d\dpm$/);
  await page.goto(shared.url.replace('Piha', 'Muriwai').replace('/?', '/index.html?'));
  await page.waitForFunction(() => state.key === 'Muriwai');
  await expect(page.locator('#dayLabel')).toHaveText(/^Wed,? 25 Nov$/);
  expect(page.url()).not.toContain('beach=');
});

test('tide chart and settings open as panels; the button, Esc and a tap outside close them', async ({ page }) => {
  await openPage(page);
  const tide = page.locator('#tideSheet'), settings = page.locator('#settings');
  await expect(tide).toBeHidden(); await expect(settings).toBeHidden();
  await page.click('#openTide');
  await expect(page.locator('#tideSvg')).toBeVisible();
  await page.click('#tideSheet .notice');                       // a tap inside keeps it open
  await expect(tide).toBeVisible();
  await page.click('#tideSheet [data-close]');
  await expect(tide).toBeHidden();
  await page.click('#openSettings');
  await page.keyboard.press('Escape');
  await expect(settings).toBeHidden();
  await page.click('#openSettings');
  await page.mouse.click(180, 20);
  await expect(settings).toBeHidden();
});

test('beach and day labels are never cut off', async ({ page }) => {
  await openPage(page);
  for (const width of [320, 360, 375, 393]) {
    await page.setViewportSize({ width, height: 700 });
    for (const beach of ['Huia Domain', 'Kaitarakihi']) {
      await page.selectOption('#loc', beach); await page.waitForFunction((b) => state.key === b, beach);
      const cut = await page.evaluate(() => [...document.querySelectorAll('.pick .txt')].filter((e) => e.scrollWidth > e.clientWidth).map((e) => e.textContent));
      expect(cut, `${beach} at ${width}px`).toEqual([]);
    }
  }
});

for (const [name, size] of [['iPhone', { width: 393, height: 659 }], ['iPhone SE', { width: 375, height: 553 }]]) {
  test(`the day and both buttons fit on one screen (${name})`, async ({ page }) => {
    await page.setViewportSize(size);
    await openPage(page);
    expect(await page.evaluate(() => document.getElementById('openSettings').getBoundingClientRect().bottom)).toBeLessThanOrEqual(size.height);
  });
}

test('resumed page refetches when data is over an hour old', async ({ page }) => {
  const { requests } = await openPage(page);
  requests.length = 0;
  await page.evaluate(() => { state.fetchedAt = Date.now() - 2 * 3600e3; document.dispatchEvent(new Event('visibilitychange')); });
  await expect.poll(() => requests.length).toBe(2);
});

for (const [name, status] of [['tide', 'marine'], ['weather', 'weather']]) {
  test(`${name} service down shows a friendly error`, async ({ page }) => {
    const opts = status === 'marine' ? { marineStatus: 500 } : { weatherStatus: 502 };
    await openPage(page, opts);
    await expect(page.locator('#status')).toContainText("Couldn't load the forecast");
    await expect(page.locator('#status')).not.toHaveClass(/sr-only/);
  });
}

test('missing forecast days and tide gaps render without errors', async ({ page }) => {
  const m = marineSine(); for (let h = 30; h < 60; h++) m.hourly.sea_level_height_msl[h] = null;
  const { errors } = await openPage(page, { marine: m, weather: weatherDaily(16, (i) => (i > 9 ? { code: null, tmax: null, tmin: null, rain: null } : {})) });
  await expect(page.locator('#dayPick option', { hasText: 'no forecast yet' })).toHaveCount(6);
  await page.selectOption('#dayPick', '1');
  await page.selectOption('#dayPick', '12');
  await expect(page.locator('#heroCond')).toHaveText('No forecast yet');
  expect(errors).toEqual([]);
});

for (const [name, use] of [['iPhone SE', devices['iPhone SE']], ['Pixel 7', devices['Pixel 7']], ['320px', { viewport: { width: 320, height: 640 } }], ['desktop', { viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false }]]) {
  test.describe(name, () => {
    const { defaultBrowserType, ...rest } = use;  // browser type is fixed in the config
    test.use(rest);
    test(`no sideways scroll or clipped content (${name})`, async ({ page }) => {
      await openPage(page);
      for (const beach of ['Piha', 'Huia Domain']) {
        await page.selectOption('#loc', beach); await page.waitForFunction((b) => state.key === b, beach);
        const [sw, iw, clipped] = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth,
          [...document.querySelectorAll('.pick, .btn, .hero, .sheet')].filter((e) => e.offsetParent && e.scrollWidth > e.clientWidth + 1).length]);
        expect(sw, beach).toBeLessThanOrEqual(iw);
        expect(clipped, beach).toBe(0);
      }
    });
  });
}

test('accessibility: no axe violations, sheets included', async ({ page }) => {
  await openPage(page);
  await page.addScriptTag({ path: require.resolve('axe-core/axe.min.js') });
  for (const beach of ['Piha', 'Huia Domain']) {
    await page.selectOption('#loc', beach); await page.waitForFunction((b) => state.key === b, beach);
    const violations = await page.evaluate(async () => (await axe.run(document)).violations.map((v) => `${v.id}: ${v.nodes.length}`));
    expect(violations, beach).toEqual([]);
    for (const [open, sheet] of [['#openTide', '#tideSheet'], ['#openSettings', '#settings']]) {
      await page.click(open);
      const inSheet = await page.evaluate(async (s) => (await axe.run(s)).violations.map((v) => `${v.id}: ${v.nodes.length}`), sheet);
      expect(inSheet, `${beach} ${sheet}`).toEqual([]);
      await page.click(`${sheet} [data-close]`);
    }
  }
});

test('calendar export: valid structure, folded lines; saved for the external validator', async ({ page }, info) => {
  await openPage(page, { marine: marineSine(16, 13.2, (d) => (d === 3 ? 3.4 : 1)), weather: weatherDaily(16, (i) => ({ code: i % 3 ? 0 : 3 })) });
  await page.click('#openSettings');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#ics')]);
  const ics = fs.readFileSync(await dl.path(), 'utf8');
  const lines = ics.split('\r\n');
  expect(lines[0]).toBe('BEGIN:VCALENDAR');
  expect(lines.at(-1)).toBe('END:VCALENDAR');
  expect(ics).toContain('BEGIN:VTIMEZONE');
  expect(lines.filter((l) => Buffer.byteLength(l) > 75)).toEqual([]);
  const uids = lines.filter((l) => l.startsWith('UID:'));
  expect(new Set(uids).size).toBe(uids.length);
  // One event per Best day, each with its medal
  expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(4);
  const summaries = ics.replace(/\r\n /g, '').split('\r\n').filter((l) => l.startsWith('SUMMARY:'));
  const want = await page.evaluate(() => state.ranked.slice(0, 4).map(({ d }) => d.medal[0].toUpperCase() + d.medal.slice(1)));
  expect(summaries.map((l) => l.match(/★ (\w+)/)[1])).toEqual(want);
  expect(summaries.every((l) => /High tide \d/.test(l) && l.endsWith('(Piha)'))).toBe(true);
  fs.mkdirSync('test-results/exports', { recursive: true });
  fs.writeFileSync(`test-results/exports/${info.project.name}-export.ics`, ics);
});
