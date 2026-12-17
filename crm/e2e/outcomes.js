// Browser test of step 4: one-click call outcomes and reply outcomes.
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

  // Send Rosa an offer: two follow-ups appear.
  await p.click('nav a:has-text("Approvals")'); await p.waitForSelector('article');
  const name = (await p.locator('article').first().locator('a').first().innerText()).trim();
  await p.locator('article a:has-text("Send via")').first().evaluate(a => { a.addEventListener('click', e => e.preventDefault()); a.click(); });
  await p.click('button:has-text("Yes, sent")'); await p.waitForTimeout(200);
  await p.click('nav a:has-text("Replies & tasks")'); await p.waitForSelector('[data-testid=call-outcome]');
  const openCount = async () => Number(((await p.locator('main').innerText()).match(/Appointments and tasks \((\d+) open\)/) || [])[1]);
  log('open tasks after offer:', await openCount());

  // Not reached: the call moves to another day, the reminder stays.
  await p.locator('[data-testid=call-outcome] button:has-text("Not reached")').first().click(); await p.waitForTimeout(200);
  const tried = await p.locator('[data-testid=call-outcome]').first().innerText();
  log('after not reached:', await openCount(), 'open |', tried.replace(/\n/g, ' '));
  if (!tried.includes('Not reached 1 of 3 times') || await openCount() !== 2) log('FAILED not reached should plan a new try and keep the reminder');

  // Log the customer's reply: follow-ups close; then "Appointment agreed".
  await p.selectOption('form select[aria-label=Customer] >> nth=0', { label: `${name}` }).catch(async () => {
    const opt = await p.locator('form select[aria-label=Customer] >> nth=0').locator('option', { hasText: name }).first().getAttribute('value');
    await p.selectOption('form select[aria-label=Customer] >> nth=0', opt);
  });
  await p.fill('input[aria-label="Reply text"]', 'Ja, gerne einen Termin');
  await p.click('button:has-text("Log reply")'); await p.waitForSelector('[data-testid=reply-outcome]');
  log('open tasks after reply:', await openCount());
  if (await openCount() !== 0) log('FAILED reply should close the follow-ups');
  await p.click('[data-testid=reply-outcome] button:has-text("Appointment agreed")');
  await p.fill('input[aria-label="Appointment date"]', '2026-12-30'); await p.fill('input[aria-label="Time"] >> nth=0', '14:00').catch(() => {});
  await p.screenshot({ path: shots + '/o_reply_outcome.png' });
  await p.click('button:has-text("Save appointment")'); await p.waitForTimeout(200);
  const tasks = await p.locator('[data-testid=agenda-item]').allInnerTexts();
  log('tasks:', tasks.map((x) => x.split('\n')[0]).join(' / '));
  if (!tasks.some((x) => x.startsWith('Appointment:'))) log('FAILED appointment not planned');
  if (await p.locator('[data-testid=reply-outcome]').count()) log('FAILED reply still open after outcome');

  // Plan a call for another customer and use "Call back".
  const form = p.locator('[data-testid=agenda-form]');
  const other = await form.locator('select[aria-label=Customer] option').nth(1).getAttribute('value');
  await form.locator('select[aria-label=Customer]').selectOption(other);
  await form.locator('input[aria-label=What]').fill('Haushalt besprechen');
  await form.locator('button:has-text("Plan")').click(); await p.waitForTimeout(200);
  const row = p.locator('[data-testid=agenda-item]', { hasText: 'Haushalt besprechen' }).first();
  await row.locator('button:has-text("Call back")').click();
  await row.locator('input[aria-label="Call back on"]').fill('2027-01-05');
  await p.screenshot({ path: shots + '/o_call_back.png' });
  await row.locator('button:has-text("Save")').click(); await p.waitForTimeout(200);
  const again = await p.locator('[data-testid=agenda-item]', { hasText: 'Haushalt besprechen' }).allInnerTexts();
  log('call back rows:', again.map((x) => x.replace(/\n/g, ' ')).join(' / '));
  if (!again.some((x) => x.includes('5 Jan') && x.includes('Reached'))) log('FAILED call back not planned on the chosen day');

  // The history shows the outcomes.
  await p.click(`a:has-text("${name}")`); await p.waitForSelector('text=Communication history');
  const hist = await p.locator('main').innerText();
  log('history shows outcomes:', hist.includes('Not reached'), hist.includes('Appointment agreed'));
  if (!hist.includes('Not reached') || !hist.includes('Appointment agreed')) log('FAILED outcomes missing in history');
  await p.setViewportSize({ width: 390, height: 800 }); await p.click('nav a:has-text("Replies & tasks")').catch(() => {}); await p.waitForTimeout(300);
  if (await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth) > 0) log('OVERFLOW on phone width');
  await p.screenshot({ path: shots + '/o_phone.png', fullPage: true });
  await b.close(); log('done');
})().catch(e => { log('FAILED', e.message.slice(0, 500)); process.exit(1); });
