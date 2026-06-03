# Sanity Content — Figma plugin

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)
![Figma plugin](https://img.shields.io/badge/Figma-plugin-F24E1E?logo=figma&logoColor=white)
![Built with create-figma-plugin](https://img.shields.io/badge/built%20with-create--figma--plugin-0FA958)
[![Support me on Ko-fi](https://img.shields.io/badge/Ko--fi-Support-FF5E5B?logo=ko-fi&logoColor=white)](https://ko-fi.com/joaodotwork)

Run a GROQ query against any [Sanity](https://www.sanity.io) dataset and click
string values to push them into selected text layers. Pull real CMS copy into
your mockups instead of placeholder text.

Localized fields (`localeString` / `localeText`) come back as `{ no, en }`
objects — you click the locale leaf you want, so there's no special locale UI.

Built with [create-figma-plugin](https://yuanqing.github.io/create-figma-plugin/).

## Build

```bash
npm install
npm run build      # generates build/ + manifest.json
```

Use `npm run watch` while iterating. The build output (`build/`, `manifest.json`)
is generated from the `figma-plugin` field in `package.json` and is gitignored.

## Install in Figma

1. Build first (above) so `manifest.json` and `build/` exist.
2. Figma desktop → **Plugins → Development → Import plugin from manifest…**
3. Select this project's `manifest.json`.
4. Run it from **Plugins → Development → Sanity Content**.

## One-time per Sanity project: CORS

The plugin UI runs in a sandboxed iframe (origin `null`) and calls the Sanity
API directly with a read token in the `Authorization` header. The token is a
header credential, not a cookie, so the project needs an **all-origins CORS
entry with credentials disabled** — once per project:

```bash
npx sanity cors add '*' --no-credentials
```

`--no-credentials` matters: a credentialed `*` is rejected by browsers, and the
plugin doesn't need cookies. If you skip this, queries fail with a network error
and the plugin points you back here.

> The token, not the origin, remains your access boundary — `*` CORS grants no
> token-free access. Use a **read-only** token, and prefer a content-only
> dataset if yours also holds private/PII documents (the GROQ runner can read
> anything the token can).

## Use

1. **Settings** tab → enter **Project ID**, **Dataset**, a **read token**, and
   (optionally) adjust **API version** / **Use CDN**. Settings persist in Figma
   `clientStorage`, local to your machine. Hit **Test connection**.
2. **Query** tab → write GROQ, **Run query**.
3. Select one or more **text layers** on the canvas.
4. In the result tree, **click any string value** → it's written into the
   selected layer(s). Fonts are loaded first; mixed-font layers collapse to the
   first range's font.

The result view supports a substring **filter**, a **Hide system fields**
toggle (`_type`, `_rev`, …), per-string **Copy**, and renders array results as
titled per-document cards.

## Architecture

Three parts, per the Figma plugin model:

| File            | Context | Has                          | Owns                                           |
| --------------- | ------- | ---------------------------- | ---------------------------------------------- |
| `src/main.ts`   | sandbox | `figma` API, `clientStorage` | selection, settings persistence, applying text |
| `src/ui.tsx`    | iframe  | `fetch`, DOM (Preact)        | Settings + Query UI, GROQ fetch, the JSON tree |
| `src/sanity.ts` | iframe  | —                            | GROQ-over-HTTP (dependency-free, POST + Bearer)|
| `src/types.ts`  | both    | —                            | the typed `emit`/`on` message contract         |

Only the iframe can `fetch`; only the sandbox can touch `clientStorage`. Settings
load via a `UI_READY` → `SET_SETTINGS` handshake and save via `SAVE_SETTINGS`;
applying text is an `APPLY_TEXT` message.

## Scope

Text only. Image fills, asset pull, and bulk layer-name sync are not implemented
yet — contributions welcome.

## Support

If this saves you time, you can [buy me a coffee on Ko-fi](https://ko-fi.com/joaodotwork) ☕

[![ko-fi](https://ko-fi.com/img/githubbutton_sm.svg)](https://ko-fi.com/joaodotwork)

## License

[MIT](./LICENSE)
