# CLAUDE.md

## Project Overview

Public Turkish website showing GitHub Trending repos with AI-powered summaries. Reads data from a shared D1 database populated by github-trending-mailer Worker (repo softween-trending-mailer). Live at https://trends.softween.com.

## Commands

npm install          # Install dependencies
npm run dev          # Local dev server
npm run build        # Build for production
npm test             # Limits of the subscribe route
npm run deploy       # Build + deploy to Cloudflare Pages

## Tech Stack

- Framework: Astro 5 SSR
- Adapter: @astrojs/cloudflare
- Styling: Tailwind CSS v4
- Database: Cloudflare D1 `github-trending-db` (shared with github-trending-mailer; the migrations live in that repo)
- Deploy: Cloudflare Pages project `github-trending-web`; a push to `main` builds and deploys (`.github/workflows/deploy.yml`)

## Conventions

- Pages hold their copy inline, in Turkish; `src/pages/en/index.astro` is the only English page. What both languages share (layout, header, tabs, repo cards, newsletter form, footer) takes its labels from `src/lib/i18n.ts` by the page's path, so a new label there needs `tr` and `en`.
- `src/pages/api/subscribe.ts` stores the subscriber in D1 and has the mailer send the opt-in mail (`MAILER_CONFIRM_URL`, `CONFIRM_SECRET`; names in `.dev.vars.example`).
