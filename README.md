# SUBTERRA v2.2 — Evidence integrity development baseline

SUBTERRA is a browser-local, deterministic survey workspace for provisional gravity sewer sectors. Start with Total Station XYZ for visible covers, then record typed evidence, manual detail XYZ and attributable review records. The technical director has withheld operational baseline approval. See the [pinned TASK 00 audit](docs/TASK_00_BASELINE_AUDIT.md) and [development status](docs/DEVELOPMENT_STATUS.md).

## Running locally

Serve the repository root with a static HTTP server, for example `python3 -m http.server 8000 --bind 127.0.0.1`. Open `http://127.0.0.1:8000/` for the ordinary workflow or add `?demo=ncsf` to open a fresh NCSF demo. Project data stays in browser storage. Save an export before importing another project or switching the active project.

1. Declare the projected metric coordinate system and vertical datum or benchmark.
2. Record each visible cover XYZ or import `id,x,y,z,sigmaXY,sigmaZ`. Optional CSV columns are `sourceClass,evidenceRef`. Unclassified records are `UNKNOWN_SOURCE`. The shipped synthetic sample is recognized as `SIMULATED`.
3. Confirm inventory and select a sector. The initial connector uses available covers, preserves unknown buried Z, and is provisional.
4. Register openings and field XYZ, choosing an evidence source class for each observation. The 430-field catalog is a provisional reference. Its original CSV is unavailable and its general scope and type rules remain to be implemented.
5. For trace, register a source with a reference, originator, acquisition type, and documented corridor half-width. Attach XYZ observations to that source with the matching method, frame and acquisition sequence or chainage. Document review after collecting the points. A technical review uses a reviewer ID distinct from the originator and a supporting reference. The application records these declarations without authenticating the reviewer. A revocation removes the source's effective credit. Local reviewable points remain separate from the provisional connector.
6. Recalculate and save a versioned round, or record your reason for accepting the current assessment. Acceptance retains the warning and conflict lists and the exact assessment identity. It does not certify the survey.

Observation source classes are `FIELD_OBSERVED`, `HISTORICAL_RECORD`, `SIMULATED`, and `UNKNOWN_SOURCE`. Acquisition method, calculation status and verification status are separate. A project containing simulated inputs is visibly identified through assessment and export, and cannot earn field review credit. Coverage points describe the rubric. They do not quantify accuracy or probability.

## NCSF retrospective demo

The pinned fixtures contain 87 synthetic cover records derived from historical GIS manholes. There are 38 historical cover elevations and 49 simulated fills. Original vertical datum and fixture-generation implementation are unavailable. Pen, CCTV, sonde, and QA observations in the fixture are fictional.

| Stage | Original saved result | Live v2.2 coverage |
|---|---:|---:|
| 00 | 14 | 14 |
| 01 | 49 | 49 |
| 02 | 70 | 66 |
| 03 | 100 | 66 |

The original results stay in the export alongside a legacy status index. `LEGACY_NON_REPRODUCIBLE` means the legacy record cannot be verified as an exact replay under the current version. New snapshots bind full canonical inputs and results under separate SHA-256 digests.

Historical Pipe 56 comparison is available for the original unedited final sector. It reads the pinned holdout only on request, verifies dataset identity, and compares the frozen opening-face length with historical centerline length. This is retrospective reference context.

## Checks

```bash
node --check v2-integrity.js
node --check v2-engine.js
node --check v2-app.js
node tests/test-v2.js
node tests/test-ncsf-ui.js
node tests/test-task-00a.js
```

CI uses Node.js 22. See the [master execution plan](docs/MASTER_EXECUTION_PLAN.md), [engineering decisions](docs/ENGINEERING_DECISIONS.md), and [defect register](docs/DEFECT_REGISTER.md).
