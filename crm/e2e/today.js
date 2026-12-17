// Browser test of step 5: the Today list.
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

  // Plan an overdue call and log a reply so the list has every kind.
  await p.click('nav a:has-text("Replies & tasks")');
  const form = p.locator('[data-testid=agenda-form]');
  const who = await form.locator('select[aria-label=Customer] option').nth(1).getAttribute('value');
  await form.locator('select[aria-label=Customer]').selectOption(who);
  await form.locator('input[aria-label=What]').fill('Überfälliger Rückruf');
  const y = new Date(Date.now() - 864e5); const iso = `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, '0')}-${String(y.getDate()).padStart(2, '0')}`;
  await form.locator('input[aria-label=Date]').fill(iso);
  await form.locator('button:has-text("Plan")').click(); await p.waitForTimeout(200);
  const rf = p.locator('form', { has: p.locator('button:has-text("Log reply")') });
  const other = await rf.locator('select[aria-label=Customer] option').nth(2).getAttribute('value');
  await rf.locator('select[aria-label=Customer]').selectOption(other);
  await p.fill('input[aria-label="Reply text"]', 'Bitte melden Sie sich');
  await p.click('button:has-text("Log reply")'); await p.waitForTimeout(200);

  await p.click('nav a:has-text("Dashboard")');
  log('dashboard button:', await p.locator('[data-testid=open-today]').innerText());
  await p.click('[data-testid=open-today]'); await p.waitForSelector('[data-testid=today-list]');
  const kinds = await p.locator('[data-testid=today-item]').evaluateAll((els) => els.map((e) => e.dataset.kind));
  log('today kinds:', kinds.join(', '), '| nav badge:', await p.locator('nav a:has-text("Today") span.rounded-full').innerText());
  if (kinds[0] !== 'reply' || kinds[1] !== 'task' || !kinds.slice(2).every((k) => k === 'offer')) log('FAILED wrong order');
  await p.screenshot({ path: shots + '/t_today.png', fullPage: true });

  // Work through it: reply → interested, call → reached, send one offer.
  const n0 = kinds.length;
  await p.locator('[data-testid=today-item][data-kind=reply] button.btn-primary').click(); await p.waitForTimeout(200);
  await p.locator('[data-testid=today-item][data-kind=task] [data-testid=call-outcome] button').first().click(); await p.waitForTimeout(200);
  const offer = p.locator('[data-testid=today-item][data-kind=offer]').first();
  await offer.locator('a:has-text("Send via")').evaluate(a => { a.addEventListener('click', e => e.preventDefault()); a.click(); });
  await offer.locator('button:has-text("Yes, sent")').click(); await p.waitForTimeout(300);
  const after = await p.locator('[data-testid=today-item]').evaluateAll((els) => els.map((e) => e.dataset.kind));
  const done = await p.locator('text=/\\d+ done today/').innerText();
  log('after working:', after.join(', ') || '(empty)', '|', done, '| was', n0);
  if (after.includes('reply') || after.includes('task')) log('FAILED handled items still listed');
  if (!/^[2-9] done today/.test(done)) log('FAILED done counter');

  // Ticking off a planned task counts as done today.
  await p.click('nav a:has-text("Replies & tasks")');
  await form.locator('select[aria-label=Customer]').selectOption(who);
  await form.locator('input[aria-label=What]').fill('Unterlagen vorbereiten');
  await form.locator('select[aria-label=Type]').selectOption('meeting');
  await form.locator('input[aria-label=Date]').fill(iso);
  await form.locator('button:has-text("Plan")').click(); await p.waitForTimeout(200);
  await p.click('nav a:has-text("Today")'); await p.waitForSelector('[data-testid=today-item][data-kind=task]');
  const before = await p.locator('text=/\\d+ done today/').innerText();
  await p.locator('[data-testid=today-item][data-kind=task] input[type=checkbox]').first().click(); await p.waitForTimeout(200);
  const ticked = await p.locator('text=/\\d+ done today/').innerText();
  log('tick meeting:', before, '->', ticked);
  if (parseInt(ticked) !== parseInt(before) + 1) log('FAILED ticked task not counted');
  // A small daily number keeps the day short.
  await p.click('nav a:has-text("Settings")');
  await p.fill('[data-testid=today-max]', '5'); await p.locator('[data-testid=today-max]').blur(); await p.waitForTimeout(200);
  await p.click('nav a:has-text("Today")'); await p.waitForTimeout(300);
  const left = await p.locator('[data-testid=today-item]').count();
  log('with 5 per day:', left, 'items', await p.locator('[data-testid=today-empty]').count() ? '(all done)' : '');
  if (left > 5) log('FAILED daily number not respected');
  await p.setViewportSize({ width: 390, height: 800 }); await p.waitForTimeout(300);
  if (await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth) > 0) log('OVERFLOW on phone width');
  await p.screenshot({ path: shots + '/t_today_phone.png', fullPage: true });
  await b.close(); log('done');
})().catch(e => { log('FAILED', e.message.slice(0, 500)); process.exit(1); });
