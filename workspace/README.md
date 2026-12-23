# Velita Workspace

The sign-in screen and workspace use /workspace/ on the Velita site. Firebase Authentication handles the existing email and password accounts and password resets. The page loads the dashboard after the user signs in. The dashboard bookmark at /workspace/dashboard/ preserves supported page hashes and returns to /workspace/. Old /staff/ bookmarks redirect to the corresponding workspace pages.

The workspace entry point is assets/access.mjs. The UI is in assets/studio.mjs and storage is in assets/studio-store.mjs. This is a static deployment. Public files must never contain a user's checklist, invoices, notes, or login credentials. The Firebase web config is the existing public client configuration.

Records use a separate namespace for each signed-in UID. The storage badge indicates whether this browser is saving locally or syncing to the account. Local IndexedDB storage requires the same browser profile and origin, and clearing site data can remove it. Only enable cloud writes after confirming the deployed Firestore rules restrict the workspace document and its file chunks to the intended staff UID. When first connecting, local records are copied only into an empty remote workspace. If the account already has synced records, the workspace shows a notice with any records saved only in that browser. They can be downloaded with their files or added next to the synced records, which are never changed (assets/older-records.mjs). A synced record with the same task title, or the same expense description, date and amount, counts as already copied.

Import checklist reads task records from a private JSON file, skips duplicate titles and keeps existing notes and expenses. A records download contains metadata only. Download original files from their expense entries.

Old browser records remain at /workspace/archive/ under the original per-user storage key. They are separate from the current workspace.
