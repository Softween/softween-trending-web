# CLAUDE.md

## Project Overview

Public Turkish website showing GitHub Trending repos with AI-powered summaries. Reads data from a shared D1 database populated by github-trending-mailer Worker (repo softween-trending-mailer). Live at https://trends.softween.com.

## Commands

npm install          # Install dependencies
npm run dev          # Local dev server
npm run build        # Build for production
npm run deploy       # Build + deploy to Cloudflare Pages

## Tech Stack

- Framework: Astro 5 SSR
- Adapter: @astrojs/cloudflare
- Styling: Tailwind CSS v4
- Database: Cloudflare D1 `github-trending-db` (shared with github-trending-mailer; the migrations live in that repo)
- Deploy: Cloudflare Pages project `github-trending-web`; a push to `main` builds and deploys (`.github/workflows/deploy.yml`)

## Conventions

- Copy is written inline in the pages and components, in Turkish; `src/pages/en/index.astro` is the only English page. Nothing imports `src/lib/i18n.ts`.
- `src/pages/api/subscribe.ts` stores the subscriber in D1 and has the mailer send the opt-in mail (`MAILER_CONFIRM_URL`, `CONFIRM_SECRET`; names in `.dev.vars.example`).
