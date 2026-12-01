English | [Français](./README.fr.md)

# Cal.diy for geovanylaguerre.net

A self-hosted appointment booking calendar for [geovanylaguerre.net](https://geovanylaguerre.net), forked from [Cal.diy](https://github.com/calcom/cal.diy).

Public calendar URL: **TO COMPLETE: public URL**

## Status

> [!WARNING]
> Personal project. Use at your own risk. Cal.diy is the open source community edition of Cal.com, intended for people who self-host their own instance, and is recommended for personal, non-production use only. Self-hosting requires advanced knowledge of server administration, database management and securing sensitive data. No availability is guaranteed.

## Architecture

- Next.js web app (`apps/web`) hosted on Vercel.
- PostgreSQL database on Supabase (region `eu-west-1`), reached through the Supavisor pooler.
- The calendar is embedded in the Jekyll site with an embed that loads only after a click.

## Deployment

See the [deployment guide](./docs/self-hosting-supabase-vercel.md) (Vercel settings, environment variables, secrets, migrations). Two things to keep in mind:

- The Vercel Pro plan is needed: the upstream README requires it, and `apps/web/vercel.json` schedules crons more often than the Hobby plan allows.
- A free Supabase project is paused after a period of inactivity.

## Differences from upstream

Compared with [calcom/cal.diy](https://github.com/calcom/cal.diy) (`git diff upstream/main...main`):

- `docs/self-hosting-supabase-vercel.md`: Supabase and Vercel deployment guide.
- `.env.example`: comments explaining the two Supabase pooler URLs (values unchanged).
- `README.md` and `README.fr.md`: fork-specific READMEs. The upstream README is kept unchanged in [`docs/README.upstream.md`](./docs/README.upstream.md).

There are no changes to the application code or the Prisma schema.

## Syncing with upstream

```bash
git remote add upstream https://github.com/calcom/cal.diy.git   # once
git fetch upstream
git checkout -b chore/sync-upstream main
git merge upstream/main
```

Only `README.md` is expected to conflict, since upstream edits its own README. Keep this fork's version and refresh the upstream copy:

```bash
git checkout --ours README.md
{ printf '%s\n\n' '> Upstream README from [calcom/cal.diy](https://github.com/calcom/cal.diy), kept unchanged below (relative links may not resolve from `docs/`).'; git show upstream/main:README.md; } > docs/README.upstream.md
git add README.md docs/README.upstream.md
git commit
```

## License and credits

Released under the [MIT License](./LICENSE). Copyright (c) 2020-present Cal.com, Inc., kept as in the license file. Based on [calcom/cal.diy](https://github.com/calcom/cal.diy).

This project is not affiliated with Cal.com. Cal.com and related names and marks belong to their respective owners.

Maintained by [Geobatpo07](https://github.com/Geobatpo07) for [geovanylaguerre.net](https://geovanylaguerre.net).
