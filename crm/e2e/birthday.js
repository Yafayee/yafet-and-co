// Browser test of birthday greetings: the gift version for customers who agreed to offers,
// the plain greeting for the others, and the birthday calendar file.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const [,, base, data, shots] = process.argv;
const log = (...a) => console.log(...a);
(async () => {
  const now = new Date(), dd = String(now.getDate()).padStart(2, '0'), mm = String(now.getMonth() + 1).padStart(2, '0');
  const file = path.join(data, 'geburtstag.csv');
  fs.writeFileSync(file, `Vorname;Nachname;E-Mail;Geburtsdatum;E-Mail Einwilligung;Werbung Einwilligung\nGina;Geschenk;gina@example.com;${dd}.${mm}.1988;ja;ja\nOtto;Ohnewerbung;otto@example.com;${dd}.${mm}.1975;ja;nein\nLena;Later;lena@example.com;01.01.1990;ja;ja\n`);
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, acceptDownloads: true });
  const p = await ctx.newPage();
  p.on('pageerror', e => log('PAGEERROR', e.message.slice(0, 300)));
  await p.goto(base + '/', { waitUntil: 'networkidle' });
  const pw = p.locator('input[autocomplete=new-password]'); await pw.nth(0).fill('blauer Tisch Wolke 47 Fenster'); await pw.nth(1).fill('blauer Tisch Wolke 47 Fenster'); await p.click('button:has-text("Create workspace")');
  await p.waitForSelector('text=Your workspace is ready');
  await p.click('nav a:has-text("Import")'); await p.setInputFiles('input[type=file]', file); await p.click('button:has-text("Create 3")'); await p.waitForSelector('text=Import finished');
  await p.click('nav a:has-text("Dashboard")'); await p.waitForSelector('[data-testid=birthday-calendar]');
  log('calendar button:', await p.locator('[data-testid=birthday-calendar]').innerText());
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('[data-testid=birthday-calendar]')]);
  const ics = fs.readFileSync(await dl.path(), 'utf8');
  log('calendar file:', dl.suggestedFilename(), '| events:', (ics.match(/BEGIN:VEVENT/g) || []).length, '| has link:', ics.includes('/queue/?c=birthday'));
  if ((ics.match(/BEGIN:VEVENT/g) || []).length !== 3) log('FAILED calendar should have 3 birthdays');
  await p.click('a:has-text("birthday greeting")');
  await p.waitForSelector('article');
  const cards = p.locator('article');
  log('due today:', await cards.count());
  if (await cards.count() !== 2) log('FAILED two birthdays are due');
  const textOf = async (name) => { const card = cards.filter({ hasText: name }); const btn = card.locator('button:has-text("Edit"), button:has-text("Show")'); if (await btn.count()) await btn.first().click(); return (await card.innerText()) + ' ' + (await card.locator('textarea').evaluateAll((els) => els.map((x) => x.value))).join(' '); };
  const gina = await textOf('Gina'), otto = await textOf('Otto');
  log('Gina gets the gift:', gina.includes('Geburtstagsgeschenk'), '| Otto plain greeting:', !otto.includes('Geburtstagsgeschenk'));
  if (!gina.includes('Geburtstagsgeschenk') || otto.includes('Geburtstagsgeschenk')) log('FAILED gift only for customers who agreed to offers');
  await p.screenshot({ path: shots + '/n_birthday.png', fullPage: true });
  await b.close(); log('done');
})().catch(e => { log('FAILED', e.message.slice(0, 500)); process.exit(1); });
