// Browser test of the email test in Settings: the test link is built the same way as customer emails
// for each sending method, "Did it arrive?" is remembered, and the hint next to Send goes away.
const { chromium } = require('playwright');
const [,, base, data, shots] = process.argv;
const log = (...a) => console.log(...a);
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1366, height: 900 } });
  await ctx.route(/^https:\/\/(mail\.google\.com|webmail\.ovb\.at)\//, (r) => r.fulfill({ status: 200, contentType: 'text/html', body: 'ok' }));
  const p = await ctx.newPage();
  p.on('pageerror', e => log('PAGEERROR', e.message.slice(0, 300)));
  await p.goto(base + '/', { waitUntil: 'networkidle' });
  const pw = p.locator('input[autocomplete=new-password]'); await pw.nth(0).fill('blauer Tisch Wolke 47 Fenster'); await pw.nth(1).fill('blauer Tisch Wolke 47 Fenster'); await p.click('button:has-text("Create workspace")');
  await p.waitForSelector('text=Your workspace is ready');
  await p.click('nav a:has-text("Import")'); await p.setInputFiles('input[type=file]', data + '/wohn.csv'); await p.click('button:has-text("Create 3")'); await p.waitForSelector('text=Import finished');
  // Hint next to Send while untested
  await p.click('nav a:has-text("Customers")'); await p.click('text=Rosa Mieterin'); await p.waitForSelector('text=Cover check');
  await p.locator('button:has-text("Write message")').first().click(); await p.waitForTimeout(200);
  const before = await p.locator('text=Email sending is not tested yet.').count() > 0;
  log('hint before test:', before);
  if (!before) log('FAILED hint missing before the test');
  await p.click('nav a:has-text("Settings")'); await p.waitForSelector('[data-testid=email-test]');
  const box = p.locator('[data-testid=email-test]');
  log('status:', await box.locator('.chip, [class*=rounded-full]').first().innerText());
  await box.locator('input[type=email]').fill('ich@example.com');
  for (const via of ['default', 'gmail', 'webmail']) {
    await p.click(`[data-testid=email-via-${via}]`); await p.waitForTimeout(150);
    if (via === 'gmail') { await p.fill('label:has-text("Your Gmail address") input', 'ich@gmail.com'); await p.locator('label:has-text("Your Gmail address") input').blur(); }
    await box.locator('input[type=email]').fill('ich@example.com');
    const href = await p.locator('[data-testid=email-test-send]').getAttribute('href');
    const text = decodeURIComponent(decodeURIComponent(href));
    const ok = via === 'default' ? href.startsWith('mailto:ich%40example.com?subject=') : via === 'gmail' ? href.startsWith('https://mail.google.com/mail/?authuser=ich%40gmail.com&') && href.includes('to=ich%40example.com') : href.startsWith('https://webmail.ovb.at/webmail/?mailto=mailto');
    log(via, 'link ok:', ok, '| umlauts:', text.includes('Ä Ö Ü ß €'));
    if (!ok || !text.includes('Ä Ö Ü ß €')) log('FAILED test link for ' + via);
  }
  // Webmail: the three copy buttons are there
  await box.locator('input[type=email]').fill('ich@example.com');
  { const [w] = await Promise.all([ctx.waitForEvent('page'), p.click('[data-testid=email-test-send]')]); await w.close(); }
  const copies = await p.locator('[data-testid=email-test-copy] button').count();
  log('webmail copy buttons:', copies);
  if (copies !== 3) log('FAILED webmail test needs address, subject and text copy buttons');
  // Go back to Gmail, send, answer No, then Yes
  await p.click('[data-testid=email-via-gmail]'); await p.waitForTimeout(150);
  await box.locator('input[type=email]').fill('ich@example.com');
  const [tab] = await Promise.all([ctx.waitForEvent('page'), p.click('[data-testid=email-test-send]')]); await tab.close();
  await p.click('button:has-text("No")');
  log('help shown:', await p.locator('text=What to check:').count() > 0, '| status:', await box.innerText().then((x) => /Did not arrive/.test(x)));
  const [tab2] = await Promise.all([ctx.waitForEvent('page'), p.click('[data-testid=email-test-send]')]); await tab2.close();
  await p.click('button:has-text("Yes, it arrived")');
  const st = await box.innerText();
  log('after yes:', /Works, tested/.test(st));
  if (!/Works, tested/.test(st)) log('FAILED test result not remembered');
  await p.screenshot({ path: shots + '/o_email_test.png' });
  await p.click('nav a:has-text("Customers")'); await p.click('text=Rosa Mieterin'); await p.waitForSelector('text=Cover check');
  await p.locator('button:has-text("Write message")').first().click(); await p.waitForTimeout(200);
  const hint = await p.locator('text=Email sending is not tested yet.').count();
  log('composer open:', await p.locator('a:has-text("Send via")').count() > 0);
  log('hint after test:', hint > 0);
  if (hint) log('FAILED hint still shown after a successful test');
  await b.close(); log('done');
})().catch(e => { log('FAILED', e.message.slice(0, 500)); process.exit(1); });
