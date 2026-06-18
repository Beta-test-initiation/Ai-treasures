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

## What you can do

- **Add / edit / delete** treasures through the UI (the `＋ New treasure` button).
- **Filter** by type in the left rail, or click any **tag** to filter.
- **Search** across title, description, body, tags, and projects.
- **Copy** a treasure's body (a prompt, an install command, notes) with one click.
- **Favorite** the ones you reach for most — they sort to the top.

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
data.json        # your treasures (the database)
public/
  index.html     # markup
  styles.css     # the ethereal theme
  app.js         # all UI logic (vanilla JS, no build step)
```

## Extending later

A few natural next steps when you outgrow this:

- Add a new type: extend `ALLOWED_TYPES` in `server.js` and `TYPES` / `TYPE_ORDER` in `public/app.js`.
- Export/import, full-text ranking, or markdown rendering in the body.
- Filter by project (the data already supports it).
