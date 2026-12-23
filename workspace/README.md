# Velita Workspace

The sign-in screen and workspace use /workspace/ on the Velita site. Firebase Authentication handles the existing email and password accounts and password resets. The page loads the dashboard after the user signs in. The dashboard bookmark at /workspace/dashboard/ preserves supported page hashes and returns to /workspace/. Old /staff/ bookmarks redirect to the corresponding workspace pages.

The workspace entry point is assets/access.mjs. The UI is in assets/studio.mjs and storage is in assets/studio-store.mjs. This is a static deployment. Public files must never contain a user's checklist, invoices, notes, or login credentials. The Firebase web config is the existing public client configuration.

Records use a separate namespace for each signed-in UID. The storage badge indicates whether this browser is saving locally or syncing to the account. Local IndexedDB storage requires the same browser profile and origin, and clearing site data can remove it. Only enable cloud writes after confirming the deployed Firestore rules restrict the workspace document and its file chunks to the intended staff UID. When first connecting, local records are copied only into an empty remote workspace.

Import checklist reads task records from a private JSON file, skips duplicate titles and keeps existing notes and expenses. A records download contains metadata only. Download original files from their expense entries.

Restore from download (assets/studio-restore.mjs) reads that file and adds its tasks, notes and expenses to the open workspace. The whole file is rejected if any record is invalid. Records already in the workspace are never changed or removed: exact copies are skipped, a task with the same title or an expense with the same number and description keeps its current version, and the dialog names those before anything is saved. Attached files, activity and preferences are not restored; the dialog lists the files to attach again.

Old browser records remain at /workspace/archive/ under the original per-user storage key. They are separate from the current workspace.
