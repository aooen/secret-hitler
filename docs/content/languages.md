---
title: Add a language
sidebar_position: 5
---

## Translate the game

Copy `shared/locales/en.json` to a file named for the new language, such as `shared/locales/fr.json`. For a regional variant use a hyphen, as in `fr-CA.json`. The build discovers these files automatically.

Translate values only. Set `language` to the name speakers use for the language, keep keys and placeholders intact, and save as UTF-8. For example, these are three entries from a French translation. Keep the rest of the file too.

```json
{
  "language": "Français",
  "entry.enter": "Entrer dans le salon",
  "playerName.self": "{name} (vous)"
}
```

## Try the translation

1. Rebuild with `bun run build` and restart the server with `bun start`. With Compose, use `docker compose up -d --build --wait`.
2. Select the language on the name screen. Check the lobby, player names, policy prompts and validation messages on a small screen.
3. Reload to verify the saved choice. Use a fresh browser profile to test automatic selection.

The app checks the saved choice for this deployment path first, then supported languages in `Accept-Language`. If neither matches, it uses the build-time `PUBLIC_DEFAULT_LOCALE` setting, then English. Set `PUBLIC_DEFAULT_LOCALE=fr` before building to try French as the fallback. Missing messages fall back to English. Korean uses the Korean logo and cards. Other languages use the English artwork.

## Translate the documentation

The Docusaurus language menu is separate from the game. Add the locale to `i18n.locales` in `docs/docusaurus.config.js` and set its label in `localeConfigs`. Copy the five Markdown files from `docs/content/` into `docs/i18n/fr/docusaurus-plugin-content-docs/current/`. Translate titles and text while preserving filenames, slugs and sidebar positions. Run `bun run build:docs` and check `/docs/fr/` under the configured base path.
