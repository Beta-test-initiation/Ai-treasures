# AI Treasures

A quiet, local catalog for the things you gather while building — **Claude skills, websites, design styles, prompts**, and anything else worth keeping. Zero dependencies, one command to run, data stored in a plain JSON file you can also edit by hand.

Built in an *ethereal* visual style: pale pastels, drifting mist, frosted-glass cards, soft serif type.

## Run it

```bash
npm start
# or: node server.js
```

Then open <http://localhost:4321>. Change the port with `PORT=5000 npm start`.

No `npm install` needed — it uses only Node's built-in modules (Node ≥ 14.17).

## Or use it on GitHub Pages

The site also runs fully static at
**<https://beta-test-initiation.github.io/Ai-treasures/>** — no server needed.
Every push to `main` redeploys it via the workflow in
[`.github/workflows/deploy-pages.yml`](.github/workflows/deploy-pages.yml).

On Pages there is no API, so the app switches modes automatically:

- It **seeds from the `data.json` committed to the repo**.
- Adds, edits, deletes and favorites are saved to that **browser's localStorage**
  (a note in the left rail reminds you).
- Use **export json** to download your current catalog, and **import json** to
  load one — that's how you move data between browsers, or back into the repo:
  export, replace `data.json` with the file, commit.

Note: the repo is public, so the Pages site (and `data.json`) is public too.

## What you can do

- **Add / edit / delete** treasures through the UI (the `＋ New treasure` button).
- **Filter** by type in the left rail, or click any **tag** to filter.
- **Search** across title, description, body, tags, and projects — press `/` to
  jump to the search box, `Esc` to clear it.
- **Copy** a treasure's body (a prompt, an install command, notes) with one click.
- **Favorite** the ones you reach for most — they sort to the top.
- **Export / import** the whole catalog as JSON from the left rail.

## Each treasure has

| Field | Meaning |
|-------|---------|
| `type` | `skill`, `website`, `design`, `prompt`, or `other` |
| `title` | name (required) |
| `url` | optional link |
| `description` | one-line summary |
| `body` | the full text — prompt, install steps, longer notes (has a copy button) |
| `tags` | freeform labels for filtering |
| `projects` | which projects this is relevant to |
| `favorite` | pin to the top |

## Data & backups

Everything lives in [`data.json`](data.json) as a JSON array — readable, diff-able, and safe to edit directly (the server writes atomically so it won't corrupt). Because it's just a file, committing it to git gives you full history and backups for free.

## Files

```
server.js        # tiny zero-dependency HTTP server + JSON API
data.json        # your treasures (the database, and the seed for GitHub Pages)
public/
  index.html     # markup
  styles.css     # the ethereal theme
  app.js         # all UI logic (vanilla JS, no build step) — API or localStorage
.github/
  workflows/
    deploy-pages.yml  # publishes public/ + data.json to GitHub Pages
```

## Extending later

A few natural next steps when you outgrow this:

- Add a new type: extend `ALLOWED_TYPES` in `server.js` and `TYPES` / `TYPE_ORDER` in `public/app.js`.
- Full-text ranking, or markdown rendering in the body.
- Filter by project (the data already supports it).
