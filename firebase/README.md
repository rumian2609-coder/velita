# Firestore access rules

`firestore.rules` is a copy of the rules that were live in the Firebase console on 23 December 2026, after the customer demo rules were added. The one difference is that the studio account's ID is replaced with `STUDIO_ACCOUNT_ID`, because this repository is public.

Nothing in this folder deploys the rules, and the file does not update itself. After changing the rules in the console, copy them here and run the test. To go the other way, put the real account ID back in both places first, or the workspace will refuse its owner.

The workspace's synced records are stored in Firestore, under two paths that only the studio account can use:

- `velitaStaff/{uid}` holds tasks, notes, expenses and history.
- `velitaStaff/{uid}/attachments/{part}` holds uploaded files, split into pieces. Firebase Storage is not used. The part named `planner-0` is the record of the planner at `/planner/`.

The customer demo rules in the same file are described in `workspace/README.md` and tested in `workspace/tests/customers`.

## Run the test

You need Node and Java 21 or later.

```
cd firebase
npm ci
npm test
```

The test runs the workspace's own storage code against a local Firestore emulator under a demo project name. It never contacts the live database.
