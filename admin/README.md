# DayIntent admin dashboard

A local-only dashboard for seeing users, storage and activity, and for deleting a user's data or account.

It is **not part of the deployed app**. It runs on your computer, on `127.0.0.1` only, and needs a Firebase
service-account key that you keep out of git.

## Try it with fake data

```
npm run admin:demo
```

Open the link it prints. Nothing real is read or changed.

## Use it on the real project

1. Firebase console → Project settings → Service accounts → **Generate new private key**.
2. Save the file as `admin/serviceAccount.json` (git-ignored). Or set `GOOGLE_APPLICATION_CREDENTIALS` to its path.
   This key has full control of your Firebase project: never commit, email or share it.
3. `npm run admin`, then open the link printed in the terminal (it contains a one-time token).

## What it shows

Users (email, verified, created, last sign-in), how many records and how many bytes each user has stored,
the last time each user synced, totals and activity counts, and any cloud data left with no matching account.
User content is end-to-end encrypted, so it never shows titles, notes or journal text, only counts and sizes.

Reading every user's data counts toward your database download quota, so use Refresh sparingly once there are many users.

## What it can do

- **Disable / Enable** a user's sign-in.
- **Delete data**: removes everything stored in the cloud for that user (their sign-in stays).
- **Delete account**: removes the data and the sign-in. You must type the user's email to confirm.

Deletes cannot be undone. Every delete, disable and enable is appended to `admin/audit.log` (git-ignored).
The dashboard does not touch users' local data on their own devices.

## Safety

- Listens on `127.0.0.1` only. Every request needs the random token and a matching Host/Origin, so other
  web pages can't drive it.
- The deployed site contains none of this. Firebase security rules are unchanged.
