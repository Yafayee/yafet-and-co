// Browser test of steps 1-3: opt-out line, "Did you send it?", automatic follow-ups and unsubscribe.
const { chromium } = require('playwright');
const [,, base, data, shots] = process.argv;
const log = (...a) => console.log(...a);
(async () => {
  const b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 1366, height: 900 } })).newPage();
  p.on('pageerror', e => log('PAGEERROR', e.message.slice(0, 300)));
  p.on('dialog', d => d.accept());
  await p.goto(base + '/', { waitUntil: 'networkidle' });
  const pw = p.locator('input[autocomplete=new-password]'); await pw.nth(0).fill('blauer Tisch Wolke 47 Fenster'); await pw.nth(1).fill('blauer Tisch Wolke 47 Fenster'); await p.click('button:has-text("Create workspace")');
  await p.waitForSelector('text=Your workspace is ready');
  await p.click('nav a:has-text("Import")'); await p.setInputFiles('input[type=file]', data + '/wohn.csv'); await p.click('button:has-text("Create 3")'); await p.waitForSelector('text=Import finished');

  // 1. Sender details go under every offer, with the opt-out line.
  await p.click('nav a:has-text("Settings")');
  await p.fill('[data-testid=sender-details]', 'Max Muster · Beispiel GmbH · Tel. 01 234');
  await p.locator('[data-testid=sender-details]').blur(); await p.waitForTimeout(200);
  await p.click('nav a:has-text("Approvals")'); await p.waitForSelector('article');
  const first = p.locator('article').first();
  const name = (await first.locator('a').first().innerText()).trim();
  const body = await first.locator('textarea').first().inputValue().catch(() => first.innerText());
  log('approval for:', name, '| footer:', JSON.stringify(body.slice(body.lastIndexOf('--'))));
  if (!body.includes('Max Muster · Beispiel GmbH') || !body.includes('Abmelden')) log('FAILED sender details or opt-out line missing');

  // 2. Clicking Send asks "Did you send it?"; "No" records nothing.
  const count = () => p.locator('article').count();
  const n0 = await count();
  const send = async () => { await p.locator('article a:has-text("Send via")').first().evaluate(a => { a.addEventListener('click', e => e.preventDefault()); a.click(); }); await p.waitForSelector('[data-testid=sent-confirm]'); };
  await send();
  await p.screenshot({ path: shots + '/n_sent_confirm.png' });
  await p.click('button:has-text("No, not sent")'); await p.waitForTimeout(200);
  log('after No:', await count(), 'of', n0);
  if (await count() !== n0) log('FAILED "No, not sent" still recorded the message');
  await send();
  // Editing the draft after it was opened must not change what is recorded.
  await first.locator('textarea').first().fill('ZZ-EDITED-AFTER-SEND');
  await p.click('button:has-text("Yes, sent")'); await p.waitForTimeout(300);
  log('after Yes:', await count(), 'of', n0);
  if (await count() >= n0) log('FAILED "Yes, sent" did not record the message');

  // 3. Two follow-ups are planned for that customer.
  await p.click('nav a:has-text("Replies & tasks")'); await p.waitForTimeout(300);
  const page = await p.locator('main').innerText();
  const remind = page.includes('No reply yet:'), call = page.includes('Still no reply: call about');
  log('follow-ups: reminder', remind, '| call', call);
  if (!remind || !call) log('FAILED follow-up tasks missing');
  await p.screenshot({ path: shots + '/n_followups.png', fullPage: true });

  await p.click('nav a:has-text("Customers")');
  await p.click(`a:has-text("${name}")`);
  await p.waitForSelector('[data-testid=unsubscribe]');
  const hist = await p.evaluate(() => document.body.textContent);
  log('history keeps the opened text:', hist.includes('Haftpflicht'), '| edited text recorded:', hist.includes('ZZ-EDITED'));
  if (hist.includes('ZZ-EDITED')) log('FAILED edited text was recorded instead of the sent one');
  // 4. Unsubscribe stops offers for this customer.
  await p.click('[data-testid=unsubscribe]');
  await p.waitForSelector('[data-testid=opted-out]');
  log('profile:', (await p.locator('[data-testid=opted-out]').innerText()).replace(/\n/g, ' | '));
  await p.click('nav a:has-text("Replies & tasks")'); await p.waitForTimeout(300);
  const openTitle = (await p.locator('main').innerText()).match(/Appointments and tasks \((\d+) open\)/);
  log('open tasks after unsubscribe:', openTitle && openTitle[1]);
  if (!openTitle || openTitle[1] !== '0') log('FAILED follow-ups still open after unsubscribe');
  await p.click('nav a:has-text("Approvals")'); await p.waitForTimeout(300);
  const left = await p.locator('main').innerText();
  log('approvals still list', name, ':', left.includes(name));
  if (left.includes(name)) log('FAILED unsubscribed customer still in approvals');
  await p.click('nav a:has-text("Customers")'); await p.waitForTimeout(200);
  log('list label:', await p.locator('tr', { hasText: name }).first().innerText().then((x) => x.includes('Unsubscribed')));
  if (!(await p.locator('tr', { hasText: name }).first().innerText()).includes('Unsubscribed')) log('FAILED list does not show Unsubscribed');
  await p.click(`a:has-text("${name}")`);
  await p.click('button:has-text("Customer agreed to offers again")');
  await p.waitForSelector('[data-testid=unsubscribe]');
  log('agreed again: ok');
  await p.setViewportSize({ width: 390, height: 800 }); await p.waitForTimeout(300);
  if (await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth) > 0) log('OVERFLOW on phone width');
  await b.close(); log('done');
})().catch(e => { log('FAILED', e.message.slice(0, 500)); process.exit(1); });
