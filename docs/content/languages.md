---
title: Add a language
sidebar_position: 5
---

## Translate the game

This version has a Korean interface. To prepare a translated build, start with labels in `client/labels.ts` and text in `client/*.svelte`. Translate the visible strings and accessibility labels together. Keep API keys, action names and player IDs unchanged. Run `bun run build` and `bun start` to test the result on a phone.

## Translate the documentation

The Docusaurus language menu is separate from the game. Add the locale to `i18n.locales` in `docs/docusaurus.config.js` and set its label in `localeConfigs`. Copy the five Markdown files from `docs/content/` into `docs/i18n/fr/docusaurus-plugin-content-docs/current/`. Translate titles and text while preserving filenames, slugs and sidebar positions. Run `bun run build:docs` and check `/docs/fr/` under the configured base path.
