// Browser test of the pilot board: choose customers, follow their steps, start a second group.
const { chromium } = require('playwright');
const [,, base, data, shots] = process.argv;
const log = (...a) => console.log(...a);
(async () => {
  const b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 1366, height: 900 } })).newPage();
  p.on('pageerror', e => log('PAGEERROR', e.message.slice(0, 300)));
  await p.goto(base + '/', { waitUntil: 'networkidle' });
  const pw = p.locator('input[autocomplete=new-password]'); await pw.nth(0).fill('blauer Tisch Wolke 47 Fenster'); await pw.nth(1).fill('blauer Tisch Wolke 47 Fenster'); await p.click('button:has-text("Create workspace")');
  await p.waitForSelector('text=Your workspace is ready');
  await p.click('nav a:has-text("Import")'); await p.setInputFiles('input[type=file]', data + '/wohn.csv'); await p.click('button:has-text("Create 3")'); await p.waitForSelector('text=Import finished');
  await p.click('nav a:has-text("Pilot")'); await p.waitForSelector('text=Choose the first customers');
  log('suggested:', (await p.locator('[data-testid=pilot-candidates] li').allInnerTexts()).map((x) => x.split('\n')[0]).join(' / '));
  await p.fill('input[aria-label="Search customers"]', 'Rosa');
  await p.check('[data-testid=pilot-candidates] input[aria-label="Rosa Mieterin"]');
  await p.fill('input[aria-label="Search customers"]', 'Karl');
  await p.check('[data-testid=pilot-candidates] input[aria-label="Karl Kreditnehmer"]');
  log('button:', await p.locator('[data-testid=pilot-add]').innerText());
  await p.click('[data-testid=pilot-add]');
  await p.waitForSelector('[data-testid=pilot-row]');
  const stat = async (s) => p.locator(`[data-testid=stat-${s}]`).innerText();
  log('rows:', await p.locator('[data-testid=pilot-row]').count(), '| selected:', await stat('selected'));
  if (await p.locator('[data-testid=pilot-row]').count() !== 2) log('FAILED two customers should be in the pilot');
  await p.selectOption('select[aria-label="Step for Rosa Mieterin"]', 'appointment'); await p.waitForTimeout(200);
  log('after step: contacted', await stat('contacted'), 'replied', await stat('replied'), 'appointment', await stat('appointment'));
  if (await stat('appointment') !== '1' || await stat('contacted') !== '1') log('FAILED steps are not counted');
  log('next step for Rosa:', await p.locator('[data-testid=pilot-row]', { hasText: 'Rosa' }).innerText().then((x) => x.replace(/\s*\n\s*/g, ' | ')));
  await p.check('input[type=radio] >> nth=1'); // start group 2
  await p.fill('input[aria-label="Search customers"]', '');
  const rest = p.locator('[data-testid=pilot-candidates] input[type=checkbox]');
  if (await rest.count()) { await rest.first().check(); log('button:', await p.locator('[data-testid=pilot-add]').innerText()); await p.click('[data-testid=pilot-add]'); await p.waitForTimeout(200); }
  else { await p.fill('input[aria-label="Search customers"]', 'a'); await p.locator('[data-testid=pilot-candidates] input[type=checkbox]').first().check(); await p.click('[data-testid=pilot-add]'); await p.waitForTimeout(200); }
  const tabs = await p.locator('[role=tablist] button').allInnerTexts();
  log('group tabs:', tabs.join(' / '));
  if (!tabs.includes('Group 2')) log('FAILED second group missing');
  await p.click('[role=tablist] button:has-text("Group 1")'); log('group 1 rows:', await p.locator('[data-testid=pilot-row]').count());
  await p.click('[role=tablist] button:has-text("All groups")');
  await p.screenshot({ path: shots + '/m_pilot.png', fullPage: true });
  // The step stays after locking and unlocking.
  await p.reload({ waitUntil: 'networkidle' });
  await p.fill('input[type=password]', 'blauer Tisch Wolke 47 Fenster'); await p.click('form button:has-text("Unlock")');
  await p.click('nav a:has-text("Pilot")'); await p.waitForSelector('[data-testid=pilot-row]');
  log('after reload: rows', await p.locator('[data-testid=pilot-row]').count(), 'appointment', await stat('appointment'));
  if (await stat('appointment') !== '1') log('FAILED pilot step not saved');
  await p.setViewportSize({ width: 390, height: 800 }); await p.waitForTimeout(300);
  log('mobile overflow:', await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth));
  if (await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth) > 0) log('OVERFLOW on phone width');
  await p.screenshot({ path: shots + '/m_pilot_phone.png', fullPage: true });
  await b.close(); log('done');
})().catch(e => { log('FAILED', e.message.slice(0, 500)); process.exit(1); });
