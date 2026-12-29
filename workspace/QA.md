# Workspace verification

Last updated 29 December 2026. This covers the current workspace at `/workspace/` and the older dashboard kept at `/workspace/archive/`.

## How data is stored

- The current workspace syncs tasks, notes, expenses, attachments and activity to the signed-in account through Firestore. Each account has its own record at `velitaStaff/{uid}`, and files are stored in 384 KB parts beneath it.
- Other devices pick up a change when their tab regains focus, or within 30 seconds. A refresh waits while a dialog is open or a change is unsaved.
- Every save checks the revision it started from. If another device saved first, the save is refused and the edits stay in the tab, where they can be downloaded.
- Records saved in a browser before syncing was switched on are copied only when the account is still empty. If the account already has records, a notice offers to download the browser's records or add them beside the synced ones.
- A downloaded backup holds the records and attached files, and customers if that page is switched on. Restoring one only adds records and never changes existing ones.
- Customers, their logins, demo sites and notes are saved apart from the workspace record. README.md describes them.
- The archived dashboard still keeps its records only in the browser. They are not synced.

## Automated tests

GitHub Actions runs the browser and Node tests below on every push (`.github/workflows/workspace-tests.yml`). To run them locally with Node 22:

```sh
cd workspace/tests
npm ci
npx playwright install chromium
npm test
```

**Browser tests (44), `tests/browser/`.** These open the real sign-in page and workspace in Chromium. Firebase is replaced by an in-memory fake, and any request to another host is blocked and fails the test, so live data is never touched.

| File | Covers |
| --- | --- |
| `access.spec.mjs` | Sign-in and its errors, password reset, sign-out, failed opening, switching accounts in one tab, across tabs and while the workspace is opening |
| `sync.spec.mjs` | Saving tasks and notes, failed saves and retries, lost replies, updates from another device, edit conflicts, the size limit, checklist import |
| `expenses.spec.mjs` | Amounts, VAT, totals, foreign currency, renewals and price changes, attachment upload, preview, download, relabelling and deletion |
| `local-copy.spec.mjs` | Copying earlier browser records and files into an empty account, and adding them beside synced records |
| `backup.spec.mjs` | Downloading a backup and restoring its records and files into an empty workspace |

**Node tests (48), `tests/*.test.mjs`.** 28 cover backups, restoring and older browser records. The rest mostly cover the archived dashboard: its data rules, storage, backups and account changes. They also check redirects and that the workspace's files exist.

**Customer tests, `tests/customers/`.** These cover the Customers page and customer logins against a local Firestore emulator. They need Java and are run by hand, not on every push. README.md has the steps.

## Known bugs

Each has a test marked `test.fail`, which describes the correct behaviour. When the bug is fixed, that test reports an unexpected pass, and the `test.fail` line should be removed.

1. **An edit after a lost reply looks like a conflict.** If a save reaches the server but its reply is lost, and another edit is made before retrying, the workspace reports "Newer records exist" about its own save. The later edit can then only be downloaded, not saved.
2. **Try again does nothing after the workspace fails to open.** The password field has been cleared but is still required, so the browser blocks the button until a password is typed. Reloading the page works.
3. **Typing `1.234,50` as an amount is refused.** The first dot becomes a comma while typing. Pasting the same amount works, as does typing `1234,50`.
4. **Files from a refused save are left behind.** Attachments are uploaded before the conflict check, so a conflict leaves unused file parts in the account's storage.

## Not covered

- The tests that run on every push do not check the deployed Firestore security rules. `firebase/` holds a copy of those rules with its own test, which needs Java and is run by hand. The fake used here refuses all customer data, so the Customers page only shows its setup step in these tests.
- The fake follows Firestore's documented transactions and size limits but is not Firestore itself. Real sign-in, reset emails and network behaviour are not exercised.
- PDF and image previews, Safari, Firefox, physical phones and accessibility conformance are not tested.
- The layout checks from October 2026 (320 to 1440 px) were made on the earlier dashboard and have not been repeated for the current workspace.
