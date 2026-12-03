# Recipes

המתכונים של זיו — a mobile-first, installable (PWA) recipe app. Recipes are
`.docx` files stored in Google Drive; the app reads them after Google sign-in,
parses them in the browser and shows them as an ingredients list plus
step-by-step directions with timers and serving scaling.

Live: https://zivgura.github.io/recipes/

## Stack

React 18, Vite 6, zod (recipe validation), mammoth (`.docx` parsing),
`vite-plugin-pwa`.

## Setup

```bash
npm ci
cp .env.example .env.local   # then fill in the values below
npm run dev
```

### Environment variables

| Variable                 | Purpose                                                  |
| ------------------------ | -------------------------------------------------------- |
| `VITE_GOOGLE_CLIENT_ID`  | OAuth client ID (Google sign-in; recommended mode)       |
| `VITE_RECIPES_FOLDER_ID` | Drive folder containing recipe `.docx` files             |
| `VITE_RECIPES_FILE_ID`   | A single recipe `.docx` (alternative to folder)          |
| `VITE_GOOGLE_API_KEY`    | Optional: public "anyone with the link" file, no sign-in |
| `VITE_BASE_PATH`         | Deploy sub-path, e.g. `/recipes/` (defaults to `/`)      |

With a client ID plus a file or folder ID the app uses OAuth: only people the
files are shared with in Drive can read recipes. Share the file/folder with
each person's Google account as Viewer.

## Scripts

- `npm run dev` / `build` / `preview`
- `npm test` / `npm run test:watch` (Vitest)
- `npm run lint` / `lint:fix`
- `npm run format` / `format:check`

## Recipe format

See `src/data/recipeTemplate.txt` and `public/recipes.example.json`.

### Controlling the amounts shown in steps

In the Steps tab, an ingredient's amount is shown after its name. It is matched
automatically; when it guesses wrong, say so inside the recipe document itself:

| Where      | Write                        | Effect                                                                                                                   |
| ---------- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| A step     | `{המים}`                     | The word is shown as usual but never gets an amount.                                                                     |
| Ingredient | `1 כפית אגוז מוסקט (=מוסקט)` | Steps may also call it "מוסקט" (separate several with `,`).                                                              |
| Ingredient | `קורט מלח (=-)`              | This ingredient never gets an amount in steps.                                                                           |
| Step       | `החמאה@מלית`                 | Same ingredient in two groups: use the amount of the group whose title contains the word after `@` (the `@…` is hidden). |

The braces and the `(=…)` part are not shown in the app. The words "תבלינים" and
"תבלין" never get an amount (they stand for "all the spices").

## Deployment

Pushes to `main` deploy to GitHub Pages (`.github/workflows/deploy-pages.yml`).
Build-time variables come from repository secrets/variables. Pull requests run
lint, format check, tests, a production-dependency audit and a build (`ci.yml`).
