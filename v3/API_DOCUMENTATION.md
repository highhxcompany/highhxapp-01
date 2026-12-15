# Local API

The desktop and browser launchers initialize the owner cookie. For manual startup with `python3 app.py --serve --port 8765`, visit the authentication URL printed to the terminal. Automation can set `JOT_TOKEN` and provide the same token in the `jot` cookie. Keep token-bearing URLs private. `GET /api/ping` provides the public loopback readiness response.

`GET /api/search?q=<query>&folder=<optional relative folder>` returns `{"items":[...]}`. Each item includes `path`, `title`, `mtime`, `folder` and `snippet`. Simple terms match token prefixes. Quoted phrases, uppercase FTS5 Boolean operators, and column qualifiers such as `headings:milestone` are supported. Results are capped at 30. Notes over 8 MiB, hidden paths and symlinks are excluded. This endpoint is owner-only.

`POST /api/search_rebuild` rebuilds the derived index transactionally. Send the owner cookie, `X-Notes: 1` and `Content-Type: application/json` with `{}`. The index may also be rebuilt after closing the app by moving its SQLite file aside.

Existing routes remain in the runtime handlers. `/api/tree`, `/api/note`, `/api/save`, `/api/history`, `/api/upload`, `/api/sheet` and `/asset/` retain their existing note and attachment roles. Full contract coverage for existing integration routes remains pending.

## Additional workspaces

Owner-only POST endpoints include `/api/workspace_records` for typed records, history and JSON interchange, `/api/project_launchpad` for project processes and deployment tools, `/api/project_changes` for local context and recoverable changes, `/api/professional_workspace` for reports, quotations, billing and publishing, and `/api/mock_workspace` for authenticated loopback mock services.
