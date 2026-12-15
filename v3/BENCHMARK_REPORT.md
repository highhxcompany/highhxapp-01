# Benchmark report

Measured on Darwin arm64, Python 3.14.7 and SQLite 3.50.4. Each result is the median of 11 runs on 500 synthetic Markdown files. Process time includes interpreter startup, application import and completion of the fixture checks.

| Operation | Original (ms) | Updated (ms) |
| --- | ---: | ---: |
| Fresh process, import and fixture checks | 143.339 | 107.155 |
| Application import | 82.549 | 38.248 |
| Read one Markdown note | 0.086 | 0.088 |
| Build the legacy tree in a fresh process | 33.482 | 38.191 |
| FTS5 rebuild and phrase query | — | 34.679 |
| FTS5 warm phrase query with file checks | — | 11.005 |

The legacy tree listing became slower in this run after file-type and symlink checks were added. The original used client-side tree filtering and had no FTS5 baseline.

Reproduce with `python3 benchmarks/note_storage.py app.py`, or point that script at the decompressed original checkpoint. Run `python3 benchmarks/fts_search.py` for FTS5. The separate live HTTP harness could not bind a loopback socket.


## Extended workspace checkpoint

Darwin arm64 with Python 3.14.7. The baseline refresh used 11 samples per operation. The extended workloads used three samples and ran against disposable data.

| Baseline operation | Original median ms | Current median ms |
| --- | ---: | ---: |
| Process and fixture checks | 148.525 | 145.333 |
| Application import | 88.453 | 71.978 |
| Read one Markdown note | 0.093 | 0.075 |
| Build note tree | 34.978 | 43.939 |

| Extended workload | Wall time ms | CPU time ms |
| --- | ---: | ---: |
| Read a 2.2 MB Markdown fixture | 0.500 | 0.500 |
| Recalculate 3,000 formulas | 101.438 | 101.339 |
| Copy 351 notes to a filesystem peer | 497.897 | 486.335 |
| Write and search 16 notes with four workers | 317.652 | 322.974 |
| Render 2,500 cards in Chromium Canvas2D, per frame | 1.733 | — |

The large Markdown read peaked at 4.513 MiB of traced Python allocations. This measures Python allocations, while process RSS is unmeasured. The original checkpoint lacks equivalent implementations for the extended formula, canvas, sync and concurrency workloads. Reproduce with `python3 benchmarks/workspace_scale.py --repeat 3 --canvas`.
