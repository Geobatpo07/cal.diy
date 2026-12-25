# Deploying Cal.diy on Vercel with Supabase

This guide covers a deployment with a Supabase PostgreSQL database (free plan) and the web app on Vercel. No code change is needed: everything is configured through environment variables and Vercel project settings.

> **Vercel plan**: the repository README states that the Pro plan is required (the free plan limits the number of serverless functions). The Hobby plan also limits crons to once per day: see [Scheduled tasks on Vercel Hobby](#scheduled-tasks-on-vercel-hobby).

## 1. Create the Supabase project

1. Create a project in the Supabase dashboard (for example `cal-diy`, region `eu-west-1`).
2. Note the database password. If it contains special characters (`@`, `:`, `/`, `?`, `#`), percent-encode them in the URLs (`@` becomes `%40`).
3. Note the project reference (`<project-ref>`, visible in the dashboard URL).

## 2. Choose the connection strings

On the free plan, the direct connection (`db.<ref>.supabase.co`) is IPv6 only. Vercel (build and functions) needs IPv4, so use the Supavisor pooler (the **Connect** button in the dashboard, *Connection string* tab).

| Variable | Pooler mode | Port | Used for |
| --- | --- | --- | --- |
| `DATABASE_URL` | Transaction | 6543 | App queries, serverless functions |
| `DATABASE_DIRECT_URL` | Session | 5432 | `prisma migrate deploy` (advisory locks, DDL) |

Formats (replace the values in angle brackets):

```text
DATABASE_URL="postgresql://postgres.<project-ref>:<password>@aws-0-eu-west-1.pooler.supabase.com:6543/postgres?pgbouncer=true&connection_limit=1"
DATABASE_DIRECT_URL="postgresql://postgres.<project-ref>:<password>@aws-0-eu-west-1.pooler.supabase.com:5432/postgres"
```

The exact host name (`aws-0-…` or `aws-1-…`) is the one Supabase shows: copy it from the dashboard. With the pooler, the user is always `postgres.<project-ref>`.

Why two URLs: `packages/prisma/schema.prisma` reads `DATABASE_URL` (runtime) and `DATABASE_DIRECT_URL` (`directUrl`, used by Prisma Migrate). Transaction mode is not suitable for migrations, hence Session mode for the second one.

## 3. Vercel project settings

Set these in the Vercel UI. No root `vercel.json` is added: with *Root Directory* set to `apps/web`, Vercel reads `apps/web/vercel.json`, which holds the daily crons.

| Setting | Value |
| --- | --- |
| Framework Preset | Next.js |
| Root Directory | `apps/web` |
| Include source files outside of the Root Directory | Enabled (monorepo) |
| Install Command | Default (Yarn 4.12 is detected through `packageManager` and Corepack) |
| Build Command | `cd ../.. && yarn build` |
| Output Directory | Default (`.next`) |
| Node.js Version | 22.x (the version used by the `Dockerfile`) |
| Function Region | Dublin, `dub1` (Settings → Functions) |

`yarn build` at the repository root runs `turbo run build --filter=@calcom/web...`. The `...` includes the dependencies of `@calcom/web`, among them `@calcom/prisma`, whose `build` script (`auto-migrations.ts`) therefore runs **before** `next build`.

## 4. Vercel environment variables

Environments: Production (and Preview if you want preview deployments; note that they would use the same database).

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | Transaction pooler, see section 2 |
| `DATABASE_DIRECT_URL` | Session pooler, see section 2 |
| `NEXTAUTH_SECRET` | Random secret (section 5) |
| `CALENDSO_ENCRYPTION_KEY` | 32-character key (section 5) |
| `NEXT_PUBLIC_WEBAPP_URL` | Public URL, for example `https://cal.example.com` (no trailing `/`) |
| `NEXTAUTH_URL` | Same value as `NEXT_PUBLIC_WEBAPP_URL` |
| `CALCOM_TELEMETRY_DISABLED` | `1` |
| `MAX_OLD_SPACE_SIZE` | `4096` |
| `NODE_OPTIONS` | `--max-old-space-size=4096` |
| `CRON_API_KEY` | Long random string, for the `/api/cron/*` routes (see [Scheduled tasks](#scheduled-tasks-on-vercel-hobby)) |
| `CRON_SECRET` | Long random secret (section 5), for `/api/tasks/*`, some `/api/cron/*` routes and Vercel Cron |

Notes:

- Never leave `CRON_SECRET` unset or empty. The routes compare the header with `Bearer ${CRON_SECRET}`: if the variable is unset, anyone sending `Authorization: Bearer undefined` is accepted. Set `CRON_API_KEY` too: an empty value can be matched by an empty `?apiKey=`.
- `NEXTAUTH_SECRET`, `CALENDSO_ENCRYPTION_KEY` and `NEXTAUTH_URL` are checked at build time by `apps/web/next.config.ts`: if one is missing, the build fails.
- `MAX_OLD_SPACE_SIZE` is only read by the `Dockerfile` (build argument). On Vercel it has no effect on its own: `NODE_OPTIONS` is what sets Node's memory limit during the build.
- Never change `CALENDSO_ENCRYPTION_KEY` afterwards: calendar credentials that are already encrypted would become unreadable.
- `NEXT_PUBLIC_WEBAPP_URL` is baked into the build: changing it requires a new deployment.

## 5. Generate the secrets

**PowerShell**:

```powershell
# NEXTAUTH_SECRET (32 bytes, base64)
$b = New-Object byte[] 32; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); [Convert]::ToBase64String($b)

# CALENDSO_ENCRYPTION_KEY (24 bytes, base64: 32 characters)
$b = New-Object byte[] 24; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); [Convert]::ToBase64String($b)

# CRON_SECRET (32 bytes, base64)
$b = New-Object byte[] 32; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); [Convert]::ToBase64String($b)
```

**openssl**:

```bash
openssl rand -base64 32   # NEXTAUTH_SECRET
openssl rand -base64 24   # CALENDSO_ENCRYPTION_KEY
openssl rand -base64 32   # CRON_SECRET
```

Keep these values in a password manager, never in the repository.

## 6. Check that the migrations were applied

In the deployment logs (Vercel → Deployments → the deployment → *Build Logs*), look for the `@calcom/prisma:build` lines. After the `prisma migrate deploy` output you should see:

- first deployment: `N migrations found in prisma/migrations`, then `All migrations have been successfully applied.`
- later deployments: `No pending migrations to apply.`

Messages showing that migrations were **skipped** (the build can still succeed, leaving an empty database):

- `SKIP_DB_MIGRATIONS set, skipping migrations`
- `No DATABASE_URL found, skipping migrations`
- `No DATABASE_DIRECT_URL found, skipping migrations`
- `Prisma can't be initialized, skipping migrations`

Extra check: in Supabase, the *Table Editor* should list the tables (`User`, `Booking`, `EventType`, …) and the `_prisma_migrations` table.

## 7. If the migrations fail

1. In Vercel, add `SKIP_DB_MIGRATIONS=1` and redeploy: the build passes without touching the database.
2. Apply the migrations manually from your machine, using the Session pooler (port 5432):

   ```bash
   export DATABASE_URL="<Session pooler URL>"
   export DATABASE_DIRECT_URL="<Session pooler URL>"
   yarn workspace @calcom/prisma db-deploy
   ```

   PowerShell:

   ```powershell
   $env:DATABASE_URL = "<Session pooler URL>"
   $env:DATABASE_DIRECT_URL = "<Session pooler URL>"
   yarn workspace @calcom/prisma db-deploy
   ```

3. Once the database is up to date, remove `SKIP_DB_MIGRATIONS` (or leave it at `1` and migrate manually on each update).

Common causes: a badly encoded password, a user without the `.<project-ref>` suffix, port 6543 used for `DATABASE_DIRECT_URL`, or a Supabase project paused after a week of inactivity (free plan).

## Scheduled tasks on Vercel Hobby

The Hobby plan only accepts cron jobs that run at most once per day: a more frequent expression makes the deployment fail. Hobby is also restricted to **non-commercial use**.

`apps/web/vercel.json` therefore keeps only the two daily jobs, `/api/tasks/cleanup` and `/api/cron/calendar-subscriptions-cleanup`. Vercel calls them with `Authorization: Bearer <CRON_SECRET>`.

| Removed from `vercel.json` | What triggers it now |
| --- | --- |
| `/api/tasks/cron` | Supabase `pg_cron` (below) |
| `/api/cron/calendar-subscriptions` | Nothing, unless you add a job |
| `/api/cron/selected-calendars` | Nothing, unless you add a job |
| `/api/cron/credentials` | Nothing: there is no such route in the code |
| `/api/cron/queuedFormResponseCleanup` | Nothing: there is no such route in the code |

### Route authentication

| Route | Method | Accepted credentials |
| --- | --- | --- |
| `/api/tasks/cron` | GET, POST | `Authorization: Bearer <CRON_SECRET>` |
| `/api/tasks/cleanup` | GET | `Authorization: Bearer <CRON_SECRET>` |
| `/api/cron/calendar-subscriptions` | GET | `CRON_API_KEY` or `Bearer <CRON_SECRET>` (*) |
| `/api/cron/calendar-subscriptions-cleanup` | GET | `CRON_API_KEY` or `Bearer <CRON_SECRET>` (*) |
| `/api/cron/selected-calendars` | GET | `CRON_API_KEY` or `Bearer <CRON_SECRET>` (*) |
| `/api/cron/bookingReminder` | POST | `CRON_API_KEY` (*) |
| `/api/cron/changeTimeZone` | POST | `CRON_API_KEY` (*) |
| `/api/cron/syncAppMeta` | POST | `CRON_API_KEY` (*) |
| `/api/cron/webhookTriggers` | POST | `CRON_API_KEY` (*) |

(*) Sent as the whole `Authorization` header or as the `?apiKey=` query parameter. `CRON_API_KEY` is compared as is, **without** a `Bearer ` prefix. Prefer the header: query strings end up in logs.

### Trigger `/api/tasks/cron` from Supabase

Run this in the Supabase SQL editor, after replacing `<CRON_SECRET>` with the value set in Vercel (never commit the real value) and the host with your own domain:

```sql
create extension if not exists pg_cron;
create extension if not exists pg_net;
select vault.create_secret('<CRON_SECRET>', 'cal_cron_secret');
select cron.schedule('cal-tasks-cron', '*/5 * * * *', $$
  select net.http_get(
    url := 'https://cal.geovanylaguerre.net/api/tasks/cron',
    headers := jsonb_build_object('Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'cal_cron_secret')),
    timeout_milliseconds := 30000
  );
$$);
```

Check that the job runs and what the app answered:

```sql
select status, return_message, start_time from cron.job_run_details order by start_time desc limit 10;
select status_code, error_msg, content, created from net._http_response order by created desc limit 10;
```

`cron.job_run_details` only tells you that the request was queued; the HTTP result is in `net._http_response`. A `401` means the secret does not match `CRON_SECRET` in Vercel. Responses are kept for 6 hours by default.

You can switch the schedule to `* * * * *` if needed. Other routes can be added the same way once you have checked their authentication in the table above (POST routes need `net.http_post`).

A free Supabase project is paused after about a week of inactivity, which also stops these triggers.
