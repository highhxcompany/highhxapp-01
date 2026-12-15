# Migration guide

Keep the original vault location or set `NOTES_DIR` to that same folder. Markdown filenames, trailing metadata, attachment references, history and trash formats remain in place. The upgrade adds one derived file, `.highhx-search-v1.sqlite3`, on first search. It is excluded from new backups. Closing the application and moving the derived file aside allows a subsequent search to rebuild it. Keep the vault and source checkpoints separate.

The original source SHA-256 is `69c9b2b56d1cc75aa2d3dd47ae5e486941986871e12f97ae732053d60239e908`. The persistent checkpoint is `.recovery/original-app.py.gz`. Decompress it to a separate location and verify the SHA-256 before running it. The original also has a temporary byte-for-byte copy at `/tmp/highhxapp-recovery-20261212/app.py`. This workspace had no Git metadata. This session used isolated fixture vaults. No existing user vault was migrated in place.

Install the whole source directory or package a native bundle. The root launcher now imports the adjacent `highhxapp/` package. Native bundle builds include that package alongside `server.py`.
