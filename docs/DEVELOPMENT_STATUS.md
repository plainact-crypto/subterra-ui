# SUBTERRA development status

**TASK 00A recommendation — PASS for software evidence integrity, pending Technical Director review.** Operational baseline approval remains withheld. Original generation and checklist records, independent physical evidence, and other engineering gaps remain open.

| Item | Status |
|---|---|
| Development branch | `task-00a-evidence-integrity` |
| Audited parent | `aaa12227e471b67da6bce75566519b172961d9fb` |
| Archived report | [TASK 00 baseline audit](TASK_00_BASELINE_AUDIT.md) |
| Engineering controls | [Master plan](MASTER_EXECUTION_PLAN.md), [decisions](ENGINEERING_DECISIONS.md), [22-finding defect register](DEFECT_REGISTER.md) |
| Production | Verified GitHub `main` and the latest Pages build at the audited commit. |
| Datasets | All tracked files under `data/` match the audited commit byte-for-byte. |
| Later tasks | TASK 00B and TASK 01 await authorization. |

## Before and after

| Finding | Audited behavior | TASK 00A behavior |
|---|---|---|
| D01 | Shipped synthetic CSV was stored as ordinary Total Station evidence. Cover-only NCSF Round 00 reported false for simulation. | The shipped rows acquire `SIMULATED` through CSV import. A source class travels with each observation, including covers. The demo and ordinary projects with synthetic records are flagged from assessment through save, export, UI and re-import. Unclassified legacy or CSV inputs use `UNKNOWN_SOURCE`. |
| D02 | Duplicate points outside the sector and a user checkbox produced `TRACE_SUPPORTED` and an invented 339 m connector in an audit fixture. | Require canonical project and sector, source, acquisition method and order, coordinates, frame, uncertainties, and attributable review bound to point content. Reject incompatible capture and quarantine invalid geometry. Reviewed sparse points appear separately. The connector remains a hypothesis and hidden alignment stays unknown. |
| D04 | Round 02 and 03 saved null geometry Z where v2.1 returned numeric values. Demo startup checked score only. | Preserve original snapshots exactly and identify them as legacy non-reproducible in the UI and export index. New `subterra-snapshot/1` records freeze versioned inputs and complete results with distinct SHA-256 digests, warnings and conflicts. Import verifies both hashes and deterministically replays the results. |
| D09 | Source references disappeared, `UNKNOWN` could match, and revocation could leave QA credit. One exposure declaration could credit both continuity and trace. | Capture source references and document technical review through separately attributed, linked events. Revocation excludes effective credit. Unknown materials and unknown-source attributes earn zero matching credit. Local exposure cannot award continuity or trace credit. Independence and verification remain unestablished by this browser-local review. |
| D11 | Original checklist CSV and fixture generation records unavailable. Holdout author blindness unproved. | Missing inputs and limitations are documented. The committed catalog remains provisional and the fixtures retain their historical bytes. The demo is retrospective. |
| D12 | An edited sector could substitute its 170.406 m length into the Pipe 56 comparison. | Only the original unedited NCSF project, sector and frozen Round 03 can compare its 83.542 m opening-face result against the digest-pinned historical centerline. Switching the sector clears and disables the comparison. Initial calculation remains outside the holdout path. |
| D19 | Acceptance retained a score, reason and task keys without evidence of which exact result was accepted. | Acceptance requires a reason and binds versioned input and output digests, warnings and conflicts. It records `USER_ACCEPTED_WITH_UNRESOLVED_RISK` separately from technical review. |

The historical fixture still stores 14/49/70/100. Live v2.2 assessment returns 14/49/66/66. The last two figures exclude the archived unsupported review, trace, QA and constraint declarations. Both workflows remain synthetic.

## Verification

Run from the repository root on Linux. The audit environment used Node.js `v22.23.5`.

```bash
export PATH="/workspace/.subterra-tools/node-v22.23.5-linux-x64/bin:$PATH"
node --version
node --check v2-integrity.js
node --check v2-engine.js
node --check v2-app.js
node tests/test-v2.js
node tests/test-ncsf-ui.js
node tests/test-task-00a.js
git diff --exit-code aaa12227e471b67da6bce75566519b172961d9fb -- data/
```

Each check exited **0**. Syntax checks and the dataset comparison had no output. Actual test output:

```text
NCSF replay: 87 manholes, 103 reference pipes, four preserved legacy rounds, separate current assessment.
SUBTERRA v2 QA passed: catalog inventory, surface gate, unknown initial invert, round preservation, conflict cap, user acceptance.
PASS AT-00A-11 — sector switch clears comparison and blocks holdout access
NCSF UI validated: deep link, real 87-MH fixture, 14→49→66→66 live round buttons, 87-site zoom, deferred holdout comparison, replay and acceptance.
PASS AT-00A-01 — synthetic source survives station CSV uptake
PASS AT-00A-02 — cover-only Round 00 is simulated across project, assessment and export
PASS AT-00A-03 — duplicate coordinates or IDs cannot establish trace coverage
PASS AT-00A-04 — unrelated, outside-width, out-of-sector and inconsistent points cannot qualify
PASS AT-00A-05 — trace requires a linked source, a frame and reviewed point content
PASS AT-00A-06 — a checkbox, point exposure or sparse trace cannot verify alignment
PASS AT-00A-07 — review is separate, attributed and revoked sources lose credit
PASS AT-00A-08 — UNKNOWN materials and unknown-source attributes cannot earn matching credit
PASS AT-00A-09 — versioned snapshots replay full results and preserve legacy rounds exactly
PASS AT-00A-10 — JSON round trip preserves provenance, references and canonical inputs
PASS AT-00A-12 — historical pipe alignment never enters initial calculation
PASS AT-00A-13 — unclassified legacy provenance cannot qualify for verified status
PASS AT-00A-14 — acceptance binds the assessment, warnings, conflict and reason without certification
PASS AT-00A-15 — surface-first, catalog, XYZ, snapshot, import and replay remain operational
```

An additional local Playwright probe exited **0** using Chromium **156.0.8078.79**. Playwright and Chromium are optional test dependencies. The audit used the environment's preinstalled copies.

```bash
SUBTERRA_CHROMIUM_PATH=/usr/bin/chromium node tests/check-task-00a-browser.cjs
```

It covered the real DOM, actual file fetches, CSV input, trace capture, documented review and revocation, a saved assessment, and the browser's JSON download and re-import. All probe data were isolated and used solely for verification.

```text
Chromium 156.0.8078.79
PASS real browser: demo provenance, stage progression, pinned comparison, sector invalidation.
PASS real browser: bundled CSV becomes simulated and its frozen result retains provenance.
PASS real browser: linked trace, documented review, revocation, saved round, JSON download and import.
```

## Review blockers for operational use

- D03 remains blocked on controlled physical observations and independently retained reference measurements. Demo and test assertions establish software behavior.
- D11 remains blocked on the source checklist and scenario-generator lineage, or a formally approved replacement with reproducible generation.
- D05–D08 remain open for frame validation, candidate selection, point definitions, uncertainty, and depth.
- D10 and D13–D18 retain schema, persistence, field operating, policy and interchange gaps. D20–D22 retain submission evidence, test coverage, and documentation gaps.
- The reviewed-source ledger documents claims and references. It cannot authenticate the claimant or prove external review, continuous alignment, or field performance.

**Requested decision:** review TASK 00A and its remaining blockers before authorizing any further stage.

## TASK 00A final review gate

Implemented against the reviewed local tree at `14fa6855ce7672c03b39f117f72a4ef954eaffd2`. The GitHub review history uses the same reviewed source tree with repository-account no-reply metadata. The original review commit is retained locally.

- The prior version used chord width, projected station limits and increasing chord station as eligibility boundaries. Version 2.2.1 retains otherwise valid observations that disagree with those predictions and flags them in field verification, frozen results and acceptance records. It does not extrapolate or replace the provisional connector.
- Project scope is established by project and sector identifiers, attributable source, acquisition method, reference frame and any referenced opening. Documentary spatial constraints remain separate evidence. The optional predicted corridor is solely an unverified geometric comparison.
- A valid conflicting field trace suspends the sector's trace coverage credit. Independently submitted continuity documents retain their documentary review status. User-declared source and reviewer identities remain unauthenticated, and concealed alignment remains unresolved.
- Canonical calculation collections are sorted before hashing and evaluation. Ordered sector endpoints, acquisition sequence or chainage and explicit detail-capture chronology retain their meaning. Ambiguous opening roles require selection, and unresolved detail revisions do not choose a record by array order. Exact v2.2.0 results and acceptance records are retained as archival evidence with original digests.

All six configured Node.js checks passed under **v22.23.5**, including the rerun of AT-00A-01 through 15. The real-browser workflow passed in Chromium **156.0.8078.79**. The commands are listed in the Verification section. The additional test output was:

```text
PASS AT-00A-16 — source-linked observations outside the predicted corridor are retained for reconciliation
PASS AT-00A-17 — conflicting trace earns no route credit and leaves continuity and geometry unresolved
PASS AT-00A-18 — declared field sources and review identities remain unauthenticated
PASS AT-00A-19 — permuting record collections preserves canonical input, replay, and acquisition semantics
PASS real browser: linked trace, reconciliation, review and revocation, saved round, JSON download and import.
PASS v2.2.0 snapshot and acceptance retained with original content and verified stored digests.
```

The draft PR records the GitHub Actions run for the published head. Technical Director source review, operational approval and independent physical validation remain pending.

## TASK 00B — Coordinate and survey integrity

The Technical Director approved TASK 00A at `510f7581146d7311518aa266c35195f91f55db11` and authorized TASK 00B only. Work is on `task-00b-coordinate-integrity`, with a draft review stacked on the accepted TASK 00A branch. The [TASK 00B report](TASK_00B_COORDINATE_INTEGRITY.md) records the frame and observation contract, independent numerical cases, exact checks, and all 20 acceptance results. The draft pull request records the published head and GitHub Actions run. Technical Director review is requested before further work.

## TASK 01 — Mathematical Reconstruction Solver

TASK 00B was approved at `d31926b5aca1fabbae789487431ebe970281c944`. TASK 01 is on `task-01-mathematical-reconstruction`, stacked on the accepted TASK 00B branch. The [mathematical report](TASK_01_MATHEMATICAL_RECONSTRUCTION.md) records the model, exact matching, evidence constraints, commands, measured performance and acceptance results. The final gate and approval are recorded below.

### TASK 01 final engineering gate

The Technical Director provisionally accepted `f15dd426f2df75c39e7887a2d2d8f6c1ce7beae0` and requested corrections on draft PR #18. The final-gate implementation gives both directed views the same physical-edge documentation, records hydraulic flow separately, and distinguishes local eligibility from exact matching participation. The complete NCSF cover scan visits 3,741 pairs and generates 7,482 hypotheses. New snapshots use the v2 network model. V1 snapshots retain their original data and digests. The report records AT-01-28–33, real-browser evidence and the unchanged source datasets.

The Technical Director subsequently approved TASK 01 at `2e367350077a58e301e21939648d92def14210a1` within software scope after reviewing PR #18 and CI.

## TASK 02 — Deterministic 3D Geometry, Depth and Longitudinal Profile Engine

TASK 02 is on `task-02-geometry-depth`, stacked on the approved TASK 01 branch. The Technical Director approved `cfa2bf8c6ed208d0417c054baff5ed08240deb50` within its deterministic software scope. The [TASK 02 report](TASK_02_GEOMETRY_DEPTH.md) captures the formulas, physical reference model, actual test results, browser evidence and prospective UNDP pilot protocol.

## TASK 03 — Adaptive Field Survey Checklist

TASK 03 is on `task-03-adaptive-checklist`, stacked on the approved TASK 02 branch. The Technical Director approved `93e576916c748db9be0bcbe1f16098fcfef90148` within its adaptive checklist software scope. The [TASK 03 report](TASK_03_ADAPTIVE_CHECKLIST.md) records catalog coverage, conditional acquisition, disposition and capture controls, the acceptance outputs, and Chromium screenshots.

## TASK 04 — Deterministic Uncertainty and Confidence Engine

The Technical Director approved TASK 04 at `f8ca10a1e3257de024684d7a171ca7fedd1c3750` within deterministic software scope following review of PR #21 and successful CI. The TASK 04 report records the evidence rubric, covariance model, analytical propagation, verification and limitations. [TASK 04 report](TASK_04_UNCERTAINTY_CONFIDENCE.md)

## TASK 05 — Deterministic Next Best Measurement Engine

TASK 05 is on `task-05-next-best-measurement`, stacked on the approved TASK 04 branch. The scoped checklist panel links recommendations to acquisition, reassesses after evidence changes, and preserves frozen results. Engineering benefits, access, effort and costs are shown separately. TASK 06, operational engineering approval and TRL 4 remain subject to Technical Director authorization. [TASK 05 report](TASK_05_NEXT_BEST_MEASUREMENT.md)

## TASK 06 — Independent mathematical validation and benchmarking

The Technical Director approved TASK 05 at `0483605b925cc817f139612bf975d7916390f5b1` within its deterministic software scope after review of PR #22 and CI. Core engineering features are frozen. TASK 06 is limited to validation, benchmarking and evidence generation. The TASK06-v2 runner passed 53 analytical assertions, reference isolation, deterministic replay and the prior acceptance suite. Analytical and retrospective evidence remains insufficient for engineering performance acceptance. The Technical Director accepted the analytical framework. [TASK 06 report](TASK_06_INDEPENDENT_VALIDATION.md)

## TASK 07 — Published-data validation and TRL 4 evidence

The Technical Director approved TASK 06 at `69bbedd4b5d7186270fd8a2b4840f3fb466bca65` within the analytical framework scope. The published adapter preserves unknown observations. The municipal comparison measures agreement with partial historical GIS positives. An exploratory opening-angle policy has synthetic controls and a curved-span failure. Field performance and TRL 4 remain open. [TASK 07 report](TASK_07_INDEPENDENT_DATASET_VALIDATION.md)

### TASK 07 corrective gate

The Technical Director approved the TASK 07 evidence package and authorized the consolidated bounded-rule correction on its exact head. The corrective run demonstrated conditional inference and targeted capture with a retained false exclusion. Precision and recall targets were missed. The Technical Director accepted the final deterministic implementation within software scope. [Corrective report](TASK_07_CORRECTIVE_ENGINEERING.md)


## TASK 08 — GIS, CAD, 3D deliverables and offline field operation

The Technical Director accepted TASK 07 deterministic software at `455b4d323df67399c06fee1b440fa098e1591f22` in draft PR #25. Its engineering source, benchmark thresholds, inputs and results are frozen. Overall performance targets remain unmet. Physical detection, productivity, economic performance and TRL 4 remain unestablished.

TASK 08 runs on `task-08-gis-cad-offline`, stacked on `task-07-corrective-engineering`. It adds validated project backup and recovery, engineering registers, supported WGS 84 interchange, metric plan and profile DXF, browser PDF and an offline field workspace. The deterministic source and dataset diff against the accepted parent is empty. The Technical Director accepted PR #26 at `0a0f427e7cd3db0bc2b5cefabdf83c1c707faaa3`. [Format specification](TASK_08_EXPORT_FORMATS.md) · [Acceptance and offline evidence](TASK_08_VERIFICATION.md)


## TASKS 09 and 10 — Economic and deployment planning

TASK 09 is accepted for theoretical economic feasibility. Rev.04 governs the planning model and Rev.03 is the adjustable workbook. TASK 10 is accepted for prospective deployment planning and a desktop scenario, including staffing, safety, evidence custody and an independent validation protocol. Actual cost, productivity, equivalent service and field performance remain open. [Original artifacts and hashes](evidence/task-09-10/README.md)

## TASK 11 — Release-candidate review

Branch `task-11-release-candidate` is stacked on accepted TASK 08. The release evidence includes the clean-start browser demonstration, offline backup and export checks, exact regression comparisons and the official must-have claims register. Competition eligibility and physical performance are a separate open decision. [Verification and release gate](TASK_11_RELEASE_VERIFICATION.md) · [Technical annex and claims register](TASK_11_TECHNICAL_ANNEX.md)
