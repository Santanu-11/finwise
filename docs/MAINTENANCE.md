# Maintenance

## Releasing

1. Open a pull request. GitHub runs all tests (`.github/workflows/tests.yml`).
2. Merge it. Vercel runs `vercel-build`, which updates the tables first and then builds the app. Previews never touch the tables.
3. Open `/api/health`. It has to say `"ok": true` and show the new version.

Vercel doesn't wait for the tests by itself. In GitHub, protect `main` and require the check called **tests**.

**Going back:** in Vercel, promote the previous deployment. This only works while the old code still understands the tables, so:

- Adding a table or a column with a default is safe in one release.
- To remove or rename a column, first release code that doesn't use it, and remove it in a later release.

## Every week

- `/admin`: read the feedback, and look at new errors.
- `/ai`: check failures, time and cost.
- Merge the update from Dependabot if its tests pass.

## When something breaks

| What you see | Where to look |
|---|---|
| Nothing loads | `/api/health`. If it answers 503, the database can't be reached or a migration is missing. |
| “Something went wrong” | `/admin`, then the logs in Vercel for that route |
| AI answers fail | `/ai` shows the status from Google: 503 is overloaded, 429 is the quota |
| No emails | The log says why. Gmail needs an app password. |

Set up a free uptime monitor for `/api/health`, so you hear about it before your users do.

## Data

- **Backup:** Neon can restore the database to an earlier moment. How far back depends on the plan, so check it, and try it once on a branch before you need it.
- **What is removed by itself:** AI activity and errors after 90 days. This happens in the weekly digest job, so it needs `CRON_SECRET`.
- **When a user leaves:** deleting an account removes everything at once. Backups keep it until they expire.
