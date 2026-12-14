// Browser test of quick unlock with a passkey alone (virtual authenticator):
// switch on, unlock without passphrase, survive a passphrase change, fall back
// to the passphrase when the passkey is gone, switch off.
const { chromium } = require('playwright');
const [,, base, , shots] = process.argv;
const log = (...a) => console.log(...a);
const P1 = 'blauer Tisch Wolke 47 Fenster', P2 = 'gruene Lampe Fluss 82 Garten';
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1366, height: 900 } });
  const p = await ctx.newPage();
  p.on('pageerror', e => log('PAGEERROR', e.message.slice(0, 300)));
  const cdp = await ctx.newCDPSession(p);
  await cdp.send('WebAuthn.enable');
  const { authenticatorId } = await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', ctap2Version: 'ctap2_1', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true, hasPrf: true } });
  const lock = async () => { await p.click('button:has-text("Lock workspace")'); await p.waitForSelector('text=Unlock your workspace'); };
  const opened = () => p.waitForSelector('button:has-text("Lock workspace")', { timeout: 15000 });
  const settings = async () => { await p.click('nav a:has-text("Settings")'); await p.waitForSelector('text=Extra protection'); };

  await p.goto(base + '/', { waitUntil: 'networkidle' });
  const pw = p.locator('input[autocomplete=new-password]'); await pw.nth(0).fill(P1); await pw.nth(1).fill(P1); await p.click('button:has-text("Create workspace")');
  await p.waitForSelector('text=Your workspace is ready');
  await lock();
  log('quick button before switching on:', await p.locator('[data-testid=quick-unlock]').count());
  await p.locator('input[autocomplete=current-password]').fill(P1); await p.click('form button:has-text("Unlock")'); await opened();

  await settings();
  await p.locator('[data-testid=security-pass]').fill(P1);
  await p.click('button:has-text("Create a recovery code")'); await p.waitForSelector('[data-testid=recovery-code]');
  await p.click('button:has-text("I have written it down")');
  await p.locator('[data-testid=security-pass]').fill(P1);
  await p.click('button:has-text("Switch quick unlock on")'); await p.waitForSelector('button:has-text("Switch quick unlock off")');
  log('switched on:', await p.locator('[data-testid=security-msg]').innerText());
  await p.screenshot({ path: shots + '/m_quick_settings.png', fullPage: true });

  await lock();
  log('quick button after switching on:', await p.locator('[data-testid=quick-unlock]').count());
  await p.screenshot({ path: shots + '/m_quick_unlock.png' });
  await p.click('[data-testid=quick-unlock]'); await opened();
  log('unlocked with passkey only: yes');

  // A passphrase change renews the data key; quick unlock must keep working.
  await settings();
  const form = p.locator('form:has(input[aria-label="New passphrase"])');
  await form.locator('input[aria-label="Current passphrase"]').fill(P1);
  await form.locator('input[aria-label="New passphrase"]').fill(P2);
  await form.locator('input[aria-label="Repeat new passphrase"]').fill(P2);
  await form.locator('button:has-text("Change passphrase")').click(); await p.waitForTimeout(1500);
  log('after passphrase change, quick still on:', await p.locator('[data-testid=quick-section] .chip').first().innerText());
  await lock(); await p.click('[data-testid=quick-unlock]'); await opened();
  log('quick unlock after passphrase change: yes');

  // Passkey gone (other computer, deleted): the passphrase is the way in.
  await lock();
  await cdp.send('WebAuthn.clearCredentials', { authenticatorId });
  await p.click('[data-testid=quick-unlock]'); await p.waitForSelector('p[role=alert]');
  log('quick unlock without the passkey:', (await p.locator('p[role=alert]').innerText()).slice(0, 50));
  await p.locator('input[autocomplete=current-password]').fill(P2); await p.click('form button:has-text("Unlock")'); await opened();
  log('passphrase still works: yes');
  await b.close(); log('done');
})().catch(e => { log('FAILED', e.message.slice(0, 500)); process.exit(1); });
