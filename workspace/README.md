# Velita Workspace

The sign-in screen and workspace use /workspace/ on the Velita site. Firebase Authentication handles the existing email and password accounts and password resets. The page loads the dashboard after the user signs in. The dashboard bookmark at /workspace/dashboard/ preserves supported page hashes and returns to /workspace/. Old /staff/ bookmarks redirect to the corresponding workspace pages.

The workspace entry point is assets/access.mjs. The UI is in assets/studio.mjs and storage is in assets/studio-store.mjs. This is a static deployment. Public files must never contain a user's checklist, invoices, notes, or login credentials. The Firebase web config is the existing public client configuration.

Records use a separate namespace for each signed-in UID. The storage badge indicates whether this browser is saving locally or syncing to the account. Local IndexedDB storage requires the same browser profile and origin, and clearing site data can remove it. Only enable cloud writes after confirming the deployed Firestore rules restrict the workspace document and its file chunks to the intended staff UID. When first connecting, local records are copied only into an empty remote workspace. If the account already has synced records, the workspace shows a notice with any records saved only in that browser. They can be downloaded with their files or added next to the synced records, which are never changed (assets/older-records.mjs). A synced record with the same task title, or the same expense description, date and amount, counts as already copied.

Import checklist reads task records from a private JSON file, skips duplicate titles and keeps existing notes and expenses. Download backup makes one ZIP (assets/studio-archive.mjs) with Velita-workspace.json and every attached file under files/. A file that cannot be read is named in the dialog and left out. Download records only gives the JSON by itself, without the files.

Restore (assets/studio-restore.mjs) reads either file and adds its tasks, notes and expenses to the open workspace, with the attached files a ZIP holds. The whole backup is rejected if a record is invalid or a file is damaged. Records already in the workspace are never changed or removed: exact copies are skipped, a task with the same title or an expense with the same number and description keeps its current version, and the dialog names those before anything is saved. Files are only added with the expenses being restored. Activity and preferences are not restored; files missing from the backup are listed to attach again.

Tests and known bugs are described in QA.md.

Old browser records remain at /workspace/archive/ under the original per-user storage key. They are separate from the current workspace.

## Planner

The personal planner at /planner/ is its own small website, opened from the sidebar and the Links page in a new tab. It shares nothing with the workspace's look or code. It is plain files with no build step: core.js holds the plans and their rules, planet.js draws the planet, ui.js the small drawings, app.js the pages, sync.js the sharing between devices and sw.js the offline copy.

Plans are saved in the browser first, so it works without an account or a connection. When someone signs in with a workspace account, sync.js also keeps one record at velitaStaff/{uid}/attachments/planner-0 and joins changes from each device. The existing Firestore rules already limit it to the studio account. A workspace backup does not include it; the planner has its own Save a copy.

After changing a planner file, run `npm run test:node` in workspace/tests. It says which mark planner/index.html needs so that browsers fetch the new files.

## Customers

The Customers page (assets/customers.mjs, storage in assets/customers-store.mjs) holds the logins, demo websites and notes behind "Your demo" on velita.co. It saves each change straight to Firestore, apart from the workspace record. Download backup adds them to the ZIP as Velita-customers.json, with uploaded pages under sites/, including usernames and PINs, so keep that file private. Download records only leaves them out. Restoring (assets/customer-backup.mjs) adds only customers whose username and ID are not in use, with the same login, access setting, website and notes.

- velitaCustomers/{id} holds a customer's name, username and PIN. Only the studio account can read it.
- velitaLogins/{hash} points a hashed username and PIN at a demo.
- velitaDemos/{id} holds what the customer opens, with an uploaded page in site/page and their notes in notes.

The rules are in assets/customer-rules.mjs. The page shows them with the signed-in account's own ID until the live rules allow customer logins. A 4-digit PIN can be guessed by someone who tries long enough, so keep private details out of demo sites.

Uploaded pages are single HTML files under 900 KB. They run in a sandbox without access to velita.co, so they cannot use browser storage. A web address works only if that website allows being shown inside another page.

Test the rules and the whole flow against a local Firestore emulator with Java 21 or later. Nothing reaches the live database:

```
cd workspace/tests/customers
npm ci
npx playwright install chromium
npm test
```
