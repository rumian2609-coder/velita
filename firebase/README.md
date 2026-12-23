# Firestore access rules

`firestore.rules` is a proposed set of access rules for the workspace's synced records. It has not been compared with the rules that are live in the Firebase console, and nothing in this folder deploys it.

Do not paste it over the live rules as it stands. It covers only the synced workspace records, so replacing the live rules with it would remove any others, such as the customer demo rules that the Customers page needs.

The workspace stores everything in Firestore, under two paths:

- `velitaStaff/{uid}` holds tasks, notes, expenses and history.
- `velitaStaff/{uid}/attachments/{part}` holds uploaded files, split into pieces. Firebase Storage is not used.

The rules let an account reach only the paths that carry its own UID. Any other account has the same access to its own separate space, but none to yours.

## Run the test

You need Node and Java 21 or later.

```
cd firebase
npm ci
npm test
```

The test runs the workspace's own storage code against a local Firestore emulator under a demo project name. It never contacts the live database.
