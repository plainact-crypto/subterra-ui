# SUBTERRA — deterministic gravity sewer survey workspace

SUBTERRA is a browser-local, deterministic survey workspace for provisional gravity sewer sectors. Start with Total Station XYZ for visible covers, then record typed evidence, manual detail XYZ and attributable review records. The technical director has withheld operational baseline approval. See the [pinned TASK 00 audit](docs/TASK_00_BASELINE_AUDIT.md) and [development status](docs/DEVELOPMENT_STATUS.md).

## TASK 11 release candidate

Use the operator guide to initialize Chromium, run the synthetic demonstration, and export or restore a backup. The technical annex maps the official competition requirements to verified evidence or open gaps. [Operator guide](docs/TASK_11_DEMONSTRATION.md) · [Release verification](docs/TASK_11_RELEASE_VERIFICATION.md) · [Technical annex](docs/TASK_11_TECHNICAL_ANNEX.md)

## Competition engineering demo

A fresh browser opens Ridgeway, a completed synthetic survey with 15 manholes, conditional matches and an unresolved outlet. Replay the four survey rounds, inspect candidates, or open the 3D profile and deliverables. The preview leaves any saved project intact. [Judge walkthrough](docs/COMPETITION_ENGINEERING_DEMO.md) · [Desktop screenshot](docs/images/competition-demo-desktop.png) · [Mobile screenshot](docs/images/competition-demo-mobile.png)

## Running locally

Serve the repository root with a static HTTP server, for example `python3 -m http.server 8000 --bind 127.0.0.1`. Open `http://127.0.0.1:8000/` for the saved workspace or the default competition demo. Choose **Start Real Project** for a new field survey, or add `?demo=ncsf` to open the pinned NCSF demo. Project data stays in browser storage. Native export retains the project and its assessment history.

1. Declare the primary survey frame with horizontal CRS and datum, vertical datum or benchmark, north reference, frame revision, and survey control ID. Use metres with Easting, Northing and upward elevation. The supported inputs are explicit local coordinates and WGS 84 UTM. Obtain projected inputs before importing geographic data.
2. Record each visible cover XYZ or import `id,x,y,z,sigmaXY,sigmaZ`. CSV carries source-frame revision, units, observation definition, provenance, uncertainty and evidence references. Explicitly declare frame and units for unlabelled rows. Unclassified records use `UNKNOWN_SOURCE`. The shipped synthetic sample carries `SIMULATED`. Incompatible observations remain available in coordinate quarantine.
3. Confirm inventory and select a sector. The initial connector uses available covers, preserves unknown buried Z, and is provisional.
4. Register openings and field XYZ, choosing an evidence source class for each observation. The 430-field catalog is a provisional reference. Its original CSV is unavailable and its general scope and type rules remain to be implemented.
5. For trace, register a source with a reference, originator, and acquisition type. An optional predicted chord half-width is a comparison tolerance. A source-linked observation outside it remains in the project for reconciliation. Project, sector, source and reference-frame linkage establish scope. Attach XYZ observations to that source with the matching method, frame and acquisition sequence or chainage. Document review after collecting the points. A technical review uses a reviewer ID distinct from the originator and a supporting reference. The application records these declarations without authenticating the reviewer. A revocation removes the source's effective credit. Local observations remain separate from the provisional connector. Unreconciled field trace disagreements suspend trace coverage credit.
6. Recalculate and save a versioned round, or record your reason for accepting the current assessment. Acceptance retains the warning and conflict lists and the exact assessment identity. It does not certify the survey.

Observation source classes are `FIELD_OBSERVED`, `HISTORICAL_RECORD`, `SIMULATED`, and `UNKNOWN_SOURCE`. Acquisition method, calculation status and verification status are separate. A project containing simulated inputs is visibly identified through assessment and export, and cannot earn field review credit. Coverage points describe the rubric. They do not quantify accuracy or probability.

## Network candidates

After signing off the compatible visible cover inventory, open **Assess Network Candidates**. The engine lists nominal directed alternatives regardless of the active inspection sector. Register visible openings to add physical-port alternatives. Use **Reassess and Save Network** to freeze the assessment and its change record. Select one candidate to inspect its dashed connector and evidence, or open its sector to add observations. Incomplete candidate or hypothesis searches report the limits that were reached.

Use **Scan All Cover Pairs** to visit every compatible cover pair when the pair and candidate counts fit within the existing limits. This produces two cover-level hypotheses per pair and omits physical-port matching. The view reports visited, total and unassessed pairs. **Return to Port Candidate Scan** restores the normal network search.

The direct gravity-span solver permits unmatched ports and disconnected hypotheses. It reports local eligibility separately from participation in completed exact matches. Reviewed endpoint connectivity is shared by both directed views with the original inspection order preserved. Hydraulic direction remains unresolved until separately documented by a dated flow observation. [TASK 01 mathematical report](docs/TASK_01_MATHEMATICAL_RECONSTRUCTION.md)

## Geometry and depth

Open **Geometry & Depth** and select an enumerated candidate. Record internal invert, internal or external crown, centreline and ground as distinct XYZ references. Ground comes from co-located observations, an explicitly documented local cover tie, or a selected linear profile or terrain model. To inspect a straight, constant-gradient hypothesis, select it explicitly. The workspace shows plan, longitudinal section, and a rotatable 3D view with discrete observation markers and dashed conditional geometry. Use **Freeze Geometry Assessment** before project export to preserve the versioned result and its evidence. [TASK 02 specification and verification](docs/TASK_02_GEOMETRY_DEPTH.md)

## Field survey checklist

Open **Field Survey Checklist** and select an asset, opening or network candidate. R0–R3 group acquisition work from visible covers and control to conditional documentary or instrument-assisted evidence. Existing eligible observations close tasks. Use **Record disposition** to document unknown, inaccessible or inapplicable observations, and preserve the reason when access is limited. The complete 430-field catalog is searchable, and its versioned implementation mapping can be exported. [TASK 03 workflow and verification](docs/TASK_03_ADAPTIVE_CHECKLIST.md)

## Evidence and uncertainty

Inspect a network candidate or calculate a live geometry scenario, then open **Evidence and uncertainty**. Review the applicable evidence coverage and the independent connectivity and measurement summaries. Enter documented covariance and model assumptions when available. Unresolved covariance or a conflicted physical point is shown as unknown where it affects a result. Use **Freeze Uncertainty Assessment** before exporting project JSON. [TASK 04 formulas, declaration examples, and verification](docs/TASK_04_UNCERTAINTY_CONFIDENCE.md)

## Recommended next measurements

Select a target in **Field Survey Checklist**, then choose **Assess Next Measurements**. The panel groups unresolved actions by engineering purpose, shows access and evidence prerequisites, and links to the existing capture forms. Use **Freeze Measurement Assessment** to preserve the recommendation and its inputs before exporting project JSON. [TASK 05 policy and verification](docs/TASK_05_NEXT_BEST_MEASUREMENT.md)

## NCSF retrospective demo

The pinned fixtures contain 87 synthetic cover records derived from historical GIS manholes. There are 38 historical cover elevations and 49 simulated fills. The original historical vertical datum is unconfirmed and fixture-generation implementation is unavailable. The digest-pinned demo uses an explicitly synthetic UTM 17N working frame. Pen, CCTV, sonde, and QA observations in the fixture are fictional.

| Stage | Original saved result | Live v2.3 coverage |
|---|---:|---:|
| 00 | 14 | 14 |
| 01 | 49 | 49 |
| 02 | 70 | 66 |
| 03 | 100 | 66 |

The original results stay in the export alongside a legacy status index. `LEGACY_NON_REPRODUCIBLE` means the legacy record cannot be verified as an exact replay under the current version. New snapshots bind canonical observation collections and full results under separate SHA-256 digests. They preserve ordered sector endpoints, explicit trace acquisition order and detail-capture revisions. Earlier versioned snapshots retain their original input and result checksums.

Historical Pipe 56 comparison is available for the original unedited final sector. It reads the pinned holdout only on request, verifies dataset identity, and compares the frozen opening-face length with historical centerline length. This is retrospective reference context.

## Checks

```bash
node --check v2-integrity.js
node --check v2-survey.js
node --check v2-network.js
node --check v2-geometry.js
node --check v2-geometry-view.js
node --check v2-engine.js
node --check v2-app.js
node --check v2-checklist.js
node --check v2-checklist-view.js
node --check v2-uncertainty.js
node --check v2-uncertainty-view.js
node --check v2-measurements.js
node --check v2-measurements-view.js
node tests/test-v2.js
node tests/test-ncsf-ui.js
node tests/test-task-00a.js
node tests/test-task-00b.js
node tests/test-task-01.js
node tests/test-task-02.js
node tests/test-task-03.js
node tests/test-task-04.js
node tests/test-task-05.js
```

CI uses Node.js 22. See the [master execution plan](docs/MASTER_EXECUTION_PLAN.md), [engineering decisions](docs/ENGINEERING_DECISIONS.md), and [defect register](docs/DEFECT_REGISTER.md).

See the [TASK 00B coordinate and survey contract](docs/TASK_00B_COORDINATE_INTEGRITY.md) for the allowlist, validation rules, CSV schema, geometry formulas and test results.
