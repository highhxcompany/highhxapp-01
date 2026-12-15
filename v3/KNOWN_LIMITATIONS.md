# Known limitations

- Search refreshes changed Markdown on demand and checks filesystem metadata on every query. Attachment indexing, watchers, date filters and a consistency-check command remain pending.
- The graph uses the existing note tree, matches wikilinks, and pages through filtered matches in batches of 80. Nested folders outside the legacy tree, full Obsidian resolution, arbitrary Markdown link edges and graph edges between pages remain incomplete.
- The runtime retains broad legacy handlers and integration state. The frontend retains classic-script bindings across extracted feature files.
- Live loopback requests and GUI app installation could not be exercised under the current process permissions. Browser routing tests delegate to real handlers using in-memory HTTP.
- Ruff, mypy and pytest are configured. Their installation was unavailable in this run because they were absent locally and package index DNS was blocked.
- Platform verification is limited to local macOS package assembly and the separately documented browser and handler tests. Signed releases, notarization, Windows, Linux, mobile and external network integrations remain unverified.
