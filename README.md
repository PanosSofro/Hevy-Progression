# Hevy Progression

This Next.js App Router application connects to Hevy using OAuth and stores encrypted OAuth tokens and hashed sessions in SQLite.

## Configuration

Set these server-only values in `.env.local`:

```dotenv
HEVY_API_BASE_URL=https://api.hevyapp.com/v1
HEVY_OAUTH_AUTHORIZE_URL=https://hevy.com/oauth/authorize
HEVY_OAUTH_TOKEN_URL=https://hevy.com/api/token
HEVY_CLIENT_ID=
HEVY_CLIENT_SECRET=
HEVY_REDIRECT_URI=http://localhost:3000/auth/hevy/callback
APP_URL=http://localhost:3000
TOKEN_ENCRYPTION_KEY=
SESSION_SECRET=
```

Generate a 32-byte encryption key with:

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

`TOKEN_ENCRYPTION_KEY` must be exactly 64 hexadecimal characters. Use a separate, long random value for `SESSION_SECRET`. Neither secret should use a `NEXT_PUBLIC_` prefix.

The SQLite database defaults to `data/hevy.sqlite`. Set `HEVY_DATABASE_PATH` to an absolute path on a persistent writable volume when deploying; local ephemeral storage is not suitable for production sessions or credentials.

Configure the same redirect URI in the Hevy developer console. OAuth scopes are configured in the Hevy app settings and are not sent as a `scope` parameter.

## Progression analysis

After connecting, the dashboard lists your routines and analyzes the selected routine's exercises against workout history from the chosen 4-, 6-, or 8-week window. It estimates strength with the Epley formula from the best logged working set per workout (in kg), using exercise history across your workouts.

An exercise needs at least 3 logged exposures for a trend. A gain of at least 2% across the latest 3 exposures is treated as progress. A deload is suggested only after 2 consecutive exposures each fall at least 5%; otherwise, a flat trend is treated as a plateau rather than an automatic deload. These are conservative training heuristics, not medical advice.

For exercises with enough data, the dashboard can update the selected Hevy routine after confirmation: progression and plateau suggestions increase working-set loads by 2.5% while keeping rep targets unchanged, and a deload reduces working-set loads by 7.5% and removes about one-third of working sets. When a routine has no working loads set, the latest logged working-set loads are used to show and seed the suggested routine weights. After a weight change, that exercise needs to be logged at the new working weight in two separate workouts before another change is suggested. Warmups and other exercises are left unchanged. The selected routine's review button previews all eligible exercise changes and applies them to that routine only. Review changes in Hevy before using them.

Before the first app update to a routine after restore points are enabled, its current editable state is saved as a restore point. The selected routine can be restored to that state later; edits made after the restore point, including manual Hevy edits, are replaced. Changes already present when the restore point is saved are part of it.

## Development

```bash
npm install
npm run dev
```

Run checks with `npm run typecheck`, `npm test`, and `npm run build`.

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
