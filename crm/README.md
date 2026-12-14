# CP Consulting CRM

Customer relationship and communication platform for an insurance and
financial adviser. It runs entirely in the browser: there is no server and no
running cost.

## How data is kept

- Customer data is stored only in the browser of the device you use
  (IndexedDB), encrypted with AES-256-GCM. The key comes from your passphrase
  (PBKDF2, 600,000 rounds) and is held in memory only while unlocked.
- Nothing is uploaded. Imported files are read on the device.
- There is no passphrase reset. Download an encrypted backup regularly
  (Settings) and restore it on another device to move.
- The demo uses invented customers and saves nothing.

## What it does

| Screen | Purpose |
|---|---|
| Dashboard | Key figures, birthdays (with a yearly birthday calendar file for Outlook, Google or the company calendar), strongest opportunities, replies, channel performance |
| Customers | Search, filters (product held or missing, consent, life stage, no contact), add by hand |
| Customer profile | Details, consent per channel, policies, recommendations, history, tasks, data export and deletion |
| Opportunities | Every rule-found opportunity (insurance products and services: free consultation, insurance cost check, energy comparison, investment advice) with status: open, contacted, won, dismissed |
| Pilot | A small group of customers (start with 5) followed step by step: selected, contacted, replied, appointment, offer, won or not interested; counts per group, then the next group |
| Approvals | Suggested product messages, only for customers who agreed to offers and outside the frequency limit |
| Replies & tasks | Logged customer replies and follow-up tasks |
| Campaigns | Greeting and product campaigns with a per-recipient send list and a mail-merge export |
| Product guide | What the system knows about each product and the rules for talking about it, and where it is taught more: by hand, from outcomes, or by reading a document with AI |
| Import | Excel (.xlsx) or CSV import with column matching, validation, merging of duplicate rows |
| Settings | Signature, frequency limit, message texts, backup, passphrase, activity record |

Sending works without a server: each Send button opens your own email,
WhatsApp or SMS app with the message filled in and records it in the
customer's history. For many emails at once, export the list for a mail merge.

## Languages

The interface is available in German and English, switched with the DE/EN control. English text in the code is the key; German lives in `src/lib/de.ts`, including patterns for texts that contain numbers or names. Anything missing there stays English. Not translated: the built-in product guide content, the activity record, and anything the user typed.

## Security measures in the app

- **Encryption with key locks.** The data is encrypted with AES-256-GCM under a random data key. That key is stored only in locked form: locked by the passphrase (PBKDF2-SHA256, 1,000,000 rounds, then HKDF), and optionally by a recovery code. Any change to the stored data is detected. Workspaces and backups in the older format still open and are upgraded on the next save.
- **Passkey as a second factor (optional).** A passkey (fingerprint, face, device PIN or hardware security key) contributes a secret through the WebAuthn PRF extension, and that secret is mixed into the key. A copied database or backup file then cannot be opened with the passphrase alone. Nothing is sent to a server.
- **Quick unlock (optional).** The data key is also locked by a passkey alone (fingerprint, face or the device PIN via WebAuthn PRF), so the workspace opens without typing the passphrase. The passphrase and recovery code keep working. Not available while the passkey is required as a second factor; switching it off renews the data key.
- **Recovery code (optional, required for the passkey).** 150 random bits, shown once, stored nowhere. It opens the workspace or a backup file when the passphrase is forgotten or the passkey is lost; it works once and then a new passphrase is set.
- **Fresh key on every credential change.** Changing the passphrase, replacing or removing the recovery code, switching on a passkey, or using the recovery code moves the data to a new data key. A lock copied from an older backup then does not fit data saved afterwards. These changes ask for the current passphrase and are only reported as done once they are stored.
- **Guess throttling.** After four wrong attempts each further try has to wait, from 30 seconds up to 15 minutes, also across page reloads.
- **Strict content security policy.** Code loads only from the site; data can go only to the site and, for the optional document reader, to the Anthropic API. After the build, `scripts/harden.mjs` pins each page's inline scripts by SHA-256 fingerprint, so an injected script does not run; `eval` is not allowed.
- **No framing.** The app refuses to run inside another website's frame (protection against click tricks on hosts that cannot send headers).
- **Privacy screen (optional).** Covers the data while the window is not the active one.
- Passphrase strength check (12 characters minimum, common words and simple patterns refused), with a warning when an existing passphrase is weak.
- Automatic lock measured by the clock, so it also applies after the computer wakes from sleep.
- The browser is asked to keep the stored data permanently; a reminder appears when no encrypted backup was downloaded in the last seven days.
- A warning and confirmation before any unencrypted export of all customers.
- The app's version is shown in Settings, and a notice appears when it changes.
- A security checklist in Settings combines what the app can verify with what only the user can.
- The site is published with plain git commands; no third-party GitHub Action handles its files.

## How the system learns

- **By hand:** on the Product guide page, add product knowledge, new products, rules for when to recommend a product, conduct rules and words to avoid. They apply at once and are stored in the encrypted workspace.
- **From outcomes:** each opportunity marked won or dismissed feeds the ranking. After five decisions for a product, a high share of wins ranks it higher and a low share ranks it lower.
- **From documents, optional:** with the user's own Anthropic API key, a PDF or text file is sent to Claude and comes back as a proposal (products, guide entries, rules, phrases to avoid, recommendation rules) that the user reviews before adding. Only the document and the product names are sent, never customer data. This is the only part of the app that costs money or contacts a third party. The code is in `src/lib/ai.ts`.

## Run it on your own computer

You need Node.js 20 or newer installed.

```bash
npm install
npm run dev
```

Then open http://localhost:3000. The address only works on the computer where
these commands are running.

## Tests

```bash
npm run lint        # code style and React rules
npm run typecheck   # TypeScript
npm test            # unit tests for the offer rules, the importer, the consent checks and the encryption
bash e2e/run.sh     # browser tests against a fresh build (needs Playwright and Python 3),
                    # including e2e/hardening.js: passkey, recovery code, throttling, script policy
```

The first three and the build run automatically on every pull request
(`.github/workflows/crm-tests.yml`), together with a scan for known vulnerable
packages and a guard against committed data files. GitHub code scanning
(`.github/workflows/codeql.yml`) and weekly dependency updates
(`.github/dependabot.yml`) run alongside. All test data is invented.

Safeguards worth knowing about:

- The workspace opens in one browser tab at a time, so two tabs cannot overwrite each other.
- An import can be undone for seven days. Undoing never switches a consent back on.
- People are matched by name together with email or date of birth, so family members who share an email address stay separate.
- Campaigns and the profile respect the frequency limit; customers inside it are shown as held back.

## Put it on a web domain

```bash
npm run build
```

This writes plain static files to the `out/` folder. Upload the contents of
`out/` to the root folder of a domain or subdomain on any web hosting. The site
must be served over HTTPS, which the encryption needs.

If the files must live in a subfolder such as `example.com/crm`, build with
`BASE_PATH=/crm npm run build` instead.

Data is tied to the address the app is opened from. Moving the app to another
address means restoring a backup there.

## Where things live

- `src/lib/rules.ts`: recommendation rules, audiences, message suggestions.
- `src/lib/importer.ts`: spreadsheet parsing, validation and merging.
- `src/lib/crypto.ts`, `src/lib/store.tsx`: encryption and storage.
- `src/lib/knowledge.ts`: product guide and conduct rules, each with its source. Add an entry when new material is provided; do not copy the provider's wording or example figures.
- `src/lib/compliance.ts`: warnings for figures and promises in a drafted message.
- `src/lib/templates.ts`: default message texts in German and English.
- `src/lib/demo.ts`: generator for the invented demo customers.
- `src/app/globals.css`: colours and fonts, taken from cpconsulting.at.

## Rule for this repository

Never commit real customer data. The repository holds code only.
