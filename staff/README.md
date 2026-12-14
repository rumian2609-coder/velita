# Velita staff access

The main entrance at `/staff/` opens the private Velita Workspace. The hosted workspace handles ChatGPT sign-in, authorization and storage. Keep credentials, business data, uploads and user-specific content off the public site.

Old `/staff/dashboard/` bookmarks open the synced workspace. A short list of recognized page names supports direct links. Other URLs and query strings are never forwarded.

## Previous records

The previous Firebase login is available at `/staff/archive/sign-in.html`. The archive at `/staff/archive/` is the earlier dashboard, still using its original per-account browser storage and backup features. Use the same browser profile and website origin to recover earlier data. Signing in to the new workspace does not migrate browser data or change the Firebase session. The notes below describe this legacy dashboard.

- Account-gated overview using a real Firebase-provided UID; production starts empty.
- Projects: create/edit, stages, search/filter, archive/restore and permanent delete. Deleting a project retains its tasks/notes and removes their project link.
- Tasks: create/edit/delete, optional project/date, status and completion, search/filter and overdue dates.
- Notes: create/edit/delete, plain text, optional project, full-text search and filtering.
- Counts and project completion derived from saved records.
- Versioned JSON backups: export; fully validated import with explicit replacement confirmation. Imports never change the signed-in account.
- Invalid stored data is not overwritten automatically; recovery download and explicit reset are available.
- Other tabs refresh when saved data changes. Editors detect stale drafts; supported browsers serialize saves with a per-account Web Lock. On older browsers without Web Locks, keep only one workspace tab open while editing.
- Responsive layouts, native keyboard-accessible dialogs, form labels, focus states and reduced motion.

## Storage and privacy boundary

This version saves **only in the current browser**, under `velita:staff:workspace:v1:<Firebase UID>`. It is not multi-user collaboration or cloud sync. Data does not automatically follow the account to another browser/device, and browser-data clearing can remove it. Export backups regularly.

The UID namespace separates accounts in normal application use. It is **not encryption or a server-side security boundary**: someone with access to browser developer tools, the same device profile, or scripts running on this origin could read local storage. Do not store credentials, API keys or highly sensitive material here. Sign-out clears the rendered UI but deliberately retains local records for the next sign-in.

No database rules, IAM, Firebase settings or permissions were deployed. Cross-device sync and shared staff roles require a separately reviewed backend and access model. The existing authentication accepts the same accounts as before; this build does not create accounts, expand access or add sign-up.

Backups contain projects/tasks/notes and timestamps, not Firebase credentials/configuration/session tokens. Treat them as private files.

## Archive files

- `archive/sign-in.html` + `assets/login.css`: staff sign-in appearance; existing auth script unchanged.
- `archive/index.html`: accessible static shell; the Firebase guard now opens the archive login.
- `assets/workspace-boot.mjs`: initializes UI only after Firebase provides a real user UID. No demo/fallback identity.
- `assets/workspace.mjs`: reusable UI, CRUD/forms/search/backup controls.
- `assets/workspace-core.mjs`: strict schema, immutable record operations and import/export.
- `assets/workspace-store.mjs`: browser-local account-scoped persistence. Storage errors propagate.
- `assets/workspace.css`: staff-only design; reuses local public fonts and copies of approved ribbon artwork.
