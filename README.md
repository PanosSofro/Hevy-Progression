# Hevy Progression

[Live app](https://hevy-progression.vercel.app/)

A full-stack training analysis app that connects to Hevy, identifies strength trends, and helps lifters make informed routine changes.

## Features

- Reviews logged working sets, ignores warm-ups, and estimates strength with the Epley one-rep-max formula.
- Suggests progression, plateau, or deload actions. Trends require at least three workouts; deloads require two consecutive declines of at least 5%.
- Lets users preview and confirm individual or bulk routine updates, then restore a saved routine baseline.
- Waits for two separate workouts at a changed weight before making another recommendation for that exercise.

## Engineering

- **Integration:** Hevy OAuth 2.0, state validation, server-side API calls, and automatic token refresh.
- **Security:** AES-256-GCM encrypted tokens, HMAC-signed `HttpOnly` session cookies, and hashed session tokens.
- **Data:** Neon Postgres stores profiles, sessions, tokens, restore points, and recommendation gates.
- **Architecture:** progression logic and routine transformations are separated from Next.js route handlers and UI.

## Stack and deployment

Next.js App Router, React, TypeScript, Radix Themes, Tailwind CSS, Neon Postgres, and the Hevy API. The frontend and route handlers are deployed on Vercel from GitHub with HTTPS; Neon provides persistent serverless database access. Secrets are configured in Vercel environment variables, not committed to the repository.

## Checks

`npm run typecheck` | `npm test` | `npm run build`
