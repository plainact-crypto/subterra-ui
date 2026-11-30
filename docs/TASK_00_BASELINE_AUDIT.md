# SUBTERRA — TASK 00 Engineering Baseline Audit

**Technical director decision requested in TASK 00: accept the audit record and withhold baseline approval.**

| Item | Audit result |
|---|---|
| TASK 00 assessment | **FAIL — baseline approval gate** |
| Repository | `plainact-crypto/subterra-ui` |
| Audited commit | `aaa12227e471b67da6bce75566519b172961d9fb`, verified against GitHub `main` |
| Application | SUBTERRA **v2.1**, project schema `subterra-v2` |
| Audit date | 29 November 2026, Cairo |
| Project submission target | 29 December 2026 |
| Official close | 4 January 2027, 11:59 p.m. US Eastern, equivalent to 5 January at 6:59 a.m. Cairo |
| Existing automated checks | **4 of 4 passed** under Node.js 22.23.5 |
| TRL 4 | **Unsubstantiated** for the proposed underground-utility detection workflow |

The pinned application and its four-stage simulation can be run and inspected. The strongest evidence is for a browser-based survey and hypothesis workflow for a selected sewer sector. Approval is blocked by three findings. The ordinary survey workflow accepts the supplied synthetic CSV as Total Station evidence, the engine can qualify an unlinked and invalid trace as supported, and the saved Round 02 and Round 03 geometries differ from live engine output. The original checklist and simulation generator were unavailable, limiting reproducibility from source. The repository was clean before and after TASK 00. All repository and deployment operations in TASK 00 were read-only. [Pinned repository](https://github.com/plainact-crypto/subterra-ui/tree/aaa12227e471b67da6bce75566519b172961d9fb), [Official challenge](https://www.innocentive.com/challenges/detecting-hidden-underground-utilities-for-safer-rehabilitation-in-syria/)

## 1. Repository and deployment baseline

The local checkout was on `work`, with `HEAD`, `origin/main`, and the remote default branch all at the audited SHA. The commit is dated 21 November 2026 and titled “Trigger SUBTERRA CI whenever NCSF UI smoke test changes.” The complete pinned tree contains **19 tracked files**. The audit reviewed all four production files, both test files, the workflow, the README, and the contents and relationships of the 11 files under `data/`. Earlier Git history was consulted for the declared source snapshot and fixture provenance. [Commit](https://github.com/plainact-crypto/subterra-ui/commit/aaa12227e471b67da6bce75566519b172961d9fb)

| Path | Inventory and runtime role |
|---|---|
| `index.html` | Static entry point. Loads `v2.css`, then deferred `v2-engine.js` and `v2-app.js`. |
| `v2-engine.js` | Project and observation mutations, pair assessment, geometry, score, task ordering, round snapshots, acceptance, embedded self-test. |
| `v2-app.js` | Forms, SVG plan, score dashboard, CSV and JSON import, catalog, browser persistence, project JSON export, demo replay, and late historical comparison. |
| `v2.css` | Responsive layouts, forms and tables, score display, simulation banners, and historical comparison styling. |
| `README.md` | Workflow, provenance claims, operating limits, and test documentation. |
| `.github/workflows/v2-ci.yml` | Pull-request CI and path-filtered pushes to `main`. Ubuntu runner, `checkout@v4`, `setup-node@v4`, and Node major 22. Two syntax checks and two test scripts. |
| `tests/test-v2.js`, `tests/test-ncsf-ui.js` | Node built-in assertion tests. The latter runs a DOM and fetch stub against the committed fixtures. |
| `data/field-catalog-v2.json`, `data/SUBTERRA_Synthetic_Total_Station_Example.csv` | Field dictionary and three-row sample of fictional cover coordinates. |
| `data/NC_State_Fairgrounds_All_87_Manholes_103_GIS_Pipes.json` | Legacy combined historical GIS import. |
| `data/demo/` | Three files covering the 87-manhole source, four-round simulation, and 103-pipe historical holdout. |
| `data/validation-protocol/` | Two retained Pipe 56 protocol files for the earlier retrospective workflow. |
| `data/validation-reference/` | One retained Pipe 56 historical reference. |
| `data/independent-evidence/` | One source-discovery JSON and its explanatory README. |

**Runtime and dependencies.** The application uses browser JavaScript, HTML, CSS, inline SVG, `fetch`, `localStorage`, and standard file APIs. The pinned tree has no package manifest, lockfile, build pipeline, runtime third-party library, backend, or model call. Node is used for checks. `v2.1` identifies the UI and asset queries, while `subterra-v2` and `subterra-assessment/v2` identify data structures. The catalog fetch uses a `v=2.0` query. These strings do not identify the exact calculation or rubric revision in an exported assessment. [Entry point](https://github.com/plainact-crypto/subterra-ui/blob/aaa12227e471b67da6bce75566519b172961d9fb/index.html), [CI configuration](https://github.com/plainact-crypto/subterra-ui/blob/aaa12227e471b67da6bce75566519b172961d9fb/.github/workflows/v2-ci.yml)

**Deployment.** The GitHub Pages API reported HTTPS enforcement and publishing from `/` on `main`. The latest Pages build reported the audited commit. A read-only HTTP check returned 200 and byte-for-byte matches for the four production files, the catalog, all three demo data files, the combined historical GIS file, and the separate Pipe 56 reference. The Pages build and engineering CI run both showed success for the same SHA. [Live application](https://plainact-crypto.github.io/subterra-ui/?demo=ncsf&v=2.1), [Pages build](https://github.com/plainact-crypto/subterra-ui/actions/runs/44912058509), [Engineering CI](https://github.com/plainact-crypto/subterra-ui/actions/runs/44912058633)

### Production architecture and evidence flow

1. **Project setup and surface survey.** The user chooses sanitary or stormwater, declares a projected CRS, a vertical datum or benchmark, and XY/Z precision targets. Cover-center XYZ enters through a form or CSV. The engine requires two distinct manhole IDs and a survey-complete declaration before it returns a route. The form and CSV paths normally preselect the first two manholes. The gate relies on a declaration, with no independent check that every visible asset was surveyed.
2. **Sector and detail capture.** The user selects an ordered pair and can register openings, XYZ points, attributes, and documentary evidence. The model supports chamber, opening, invert, channel, bench, step, trace, and other points. Methods include Total Station, calibrated pen, laser scan, sonde, and direct exposure. These are manual capture labels. The application has no device integration or detector.
3. **Assessment and display.** `assess()` returns one route, coverage factors, warnings, and ranked tasks. The UI redraws from the live assessment. The plan displays XY geometry with score-dependent color and lacks a Z profile or uncertainty envelope.
4. **Persistence and replay.** One active project is stored under `subterra_v2_survey_first`. JSON export serializes the project, including rounds. A round deep-copies selected inputs and the assessment. The UI shows round summaries, and the demo selects prebuilt stage projects. There is no authenticated reviewer, multi-user audit log, or release-bound snapshot signature.
5. **Reference comparison.** The final demo stage exposes a separate comparison action which reads the holdout and displays a length comparison. The assessed and stored project data are unaffected. The comparison is susceptible to active-pair changes. [Application source](https://github.com/plainact-crypto/subterra-ui/blob/aaa12227e471b67da6bce75566519b172961d9fb/v2-app.js), [Engine source](https://github.com/plainact-crypto/subterra-ui/blob/aaa12227e471b67da6bce75566519b172961d9fb/v2-engine.js)

## 2. Mathematical and selection inventory

Let `R1(x) = Math.round(10*x)/10`. Distances assume projected metric XY. CRS and datum strings are checked for presence. There is no projection, geoid conversion, grid scale correction, control adjustment, or frame-compatibility check. [Engine assessment](https://github.com/plainact-crypto/subterra-ui/blob/aaa12227e471b67da6bce75566519b172961d9fb/v2-engine.js#L8-L130)

| Calculation or rule | Implemented behavior | Engineering consequence |
|---|---|---|
| Candidate selection | Uses the selected ordered pair, first `OUTLET` at A, first `INLET` at B, and latest applicable point by reverse array search. | No enumeration, alternative search, optimization, or tie resolution. Capture order decides the portals, without selection by condition, orientation, material, or diameter. |
| Endpoints | Uses opening-center XY when available, cover XY otherwise. Z is the chosen invert Z or `null`. | A vertex can mix coordinates of distinct physical points. Invert XY is ignored. |
| Trace eligibility | Requires a reviewed listed evidence type and at least two `PIPE_TRACE_POINT` records at either manhole. | No point-to-evidence, pipe, sector, opening, order, spatial limits, or method checks. Duplicates satisfy the count. |
| Trace order | Sorts by dot product `(P-A)·(B-A)` with point ID tie-breaker, and includes every eligible point. | Projection ignores bends, backtracking, stacked utilities, and extrapolation. Random point IDs can affect geometry at ties. |
| Plan length | Sum of XY segment hypotenuses `L`; stores `R1(100L)/100` at 1 mm quantization. With no trace, uses a chord. | Constructed length supplies no positional-accuracy or surveyed pipe-length evidence. |
| Bearing | `R1((atan2(ΔX,ΔY)*180/π+360)%360)` on the endpoint chord. | Grid bearing clockwise from grid north. No segment or reciprocal bearings. Coincident points return 0°, and rounding can return 360°. |
| Invert fall and grade | `ΔZ=ZA−ZB`. With both inverts, positive fall and `L>0`, returns `R1(1000ΔZ/L)/10` percent. Other cases return null grade. Non-positive fall is a conflict. | Threshold lacks the vertical error budget and verified benchmark. Grade can combine different endpoint definitions, and tiny positive fall can display as 0.00% without conflict. |
| XY input sigma | `R1(1000*hypot(σXY,A,σXY,B))/1000`, with cover sigma fallback. | Endpoint root-sum-square omits correlation, control uncertainty, trace uncertainty, cover-to-pipe offsets and hidden alignment uncertainty. |
| Attributes and channels | Exact diameter and case-insensitive material match. Any channel point at each manhole qualifies. | The literal `UNKNOWN` can match, and a channel can belong to a different opening. Neither check establishes continuity. |
| State and completeness | Conflict, trace-supported when trace and continuity qualify, otherwise provisional. Completeness is 10× ten selected endpoint flags. `hiddenAlignmentUnquantified` becomes false on trace eligibility. | Round 02 reaches 100% completeness without continuity and trace. Eligibility can hide the unknown flag before continuity qualifies, and produces no numerical route uncertainty. |
| Map and comparison | SVG centers on XY extent with minimum span 18 m and scale `min(750/spanX,300/spanY)`, flips Y. Demo focus radius `max(145 m,1.4 × cover chord)`. Route RGB interpolates by score. Historical length feet multiplied by 0.3048 and subtracted from plan length. | Drawing constants are presentation settings. The length difference uses different endpoint definitions and gives no route residual or accuracy estimate. |

Defaults include 0.030 m XY and 0.025 m Z project target sigmas, 0.020 m XY and 0.010 m Z cover sigmas, a 3 m maximum accepted target and a 5 m maximum observation sigma. No terrain or crown model, depth-from-surface, hydraulic calculation, or buried position-error propagation exists. The retained Phase 2A protocol documents Haversine distance with radius 6,371,008.8 m, great-circle azimuth, invert drop, chord gradient, and cover-to-invert difference. The script it names is absent from the current runtime. [Engine](https://github.com/plainact-crypto/subterra-ui/blob/aaa12227e471b67da6bce75566519b172961d9fb/v2-engine.js#L63-L130), [Map and comparison](https://github.com/plainact-crypto/subterra-ui/blob/aaa12227e471b67da6bce75566519b172961d9fb/v2-app.js#L71-L128), [Phase 2A protocol](https://github.com/plainact-crypto/subterra-ui/blob/aaa12227e471b67da6bce75566519b172961d9fb/data/validation-protocol/NCSF_PIPE56_phase2a_method_v1.json)

### Scoring and next-measurement ranking

The weights total 100. Define `Q(σ,t) = min(1,t/σ)` for finite positive values and zero otherwise. The sum is rounded to one decimal and capped at 35 for non-positive invert fall. The rubric has no calibration to detection probability, horizontal error, depth error, or reliability.

| Factor | Max | Award rule | Fixed task priority |
|---|---:|---|---:|
| Survey control | 8 | Four base points for declared Total Station control, CRS and datum, plus 2Q each for XY and Z using the larger cover sigma. | No control task once a route exists |
| Chamber centers | 10 | Six base, two per center. | 1.3 |
| Opening inventories | 10 | Five per complete declaration. | 10.0 |
| Portal XYZ | 15 | 7.5Q per selected opening-center XY. | 7.5 |
| Invert XYZ and gravity | 12 | 6Q per invert Z for two positive-fall inverts. Two points for partial or conflicting evidence. | 6.0 |
| Matching attributes | 6 | Material and diameter agreement in selected openings. | 3.0 |
| Flow-channel XYZ | 5 | Any channel point per manhole. | 1.7 |
| Continuity | 12 | Reviewed CCTV continuity or exposure. | 2.4 |
| Buried trace | 12 | Reviewed eligible evidence and at least two trace points. | 2.4 |
| Spatial constraints | 4 | Any matching pair-scoped `SFP-REVIEW = COMPLETE`. | 1.3 |
| Independent QA | 6 | Any matching pair-scoped `SFP-QA = INDEPENDENT_REVIEWED`. | 2.0 |

Missing points are displayed, but priority uses fixed numerator divided by fixed effort, rounded to one decimal, with a key tie-break. The UI shows five tasks. Ranking omits actual effort, access, safety, prerequisites, uncertainty reduction, and value of information. The rounded score can set `fullRubricSatisfied` despite an incomplete factor. Acceptance stores score, reason, and task keys, with no warnings or assessment identity. [Scoring, ranking and acceptance](https://github.com/plainact-crypto/subterra-ui/blob/aaa12227e471b67da6bce75566519b172961d9fb/v2-engine.js#L87-L140)

## 3. Survey catalog and data integrity

### 430-field catalog

The committed JSON contains **430 unique IDs across 13 named sections**, including **52 opening fields**. It carries ID, type, scope, units, description, requirements (**88 R, 324 C, 18 O**), validation and provenance. Coverage includes control, access, chambers and openings, evidence, safety, media, and measurement lineage. All IDs match the engine pattern. The declared original `SUBTERRA_Field_Checklist.csv` was unavailable in the tree and searched history, so transcription fidelity could not be established. [Catalog](https://github.com/plainact-crypto/subterra-ui/blob/aaa12227e471b67da6bce75566519b172961d9fb/data/field-catalog-v2.json)

The UI checks the catalog count, filters it, and displays up to 60 results. It saves free text and a scope string without checking membership, types, units, applicable scope, referential integrity, repeat rules, or validation codes. The source reference is discarded. Chromium saved `AUDIT_INVALID_VALUE` for the numeric opening field `OPN-020` at project scope and confirmed the source reference was absent.

The only calculation integration is two status markers outside the catalog, `SFP-REVIEW` and `SFP-QA`. An invert catalog value does not create an invert or change grade. Geometry uses the separate point form. Catalog constraint, reviewer, CRS, provenance, and safety fields do not gate scoring. Round 03 has 134 entries, **43 actual catalog IDs plus two markers**. The score does not measure checklist completion. [Catalog form](https://github.com/plainact-crypto/subterra-ui/blob/aaa12227e471b67da6bce75566519b172961d9fb/v2-app.js#L204-L219), [Score consumers](https://github.com/plainact-crypto/subterra-ui/blob/aaa12227e471b67da6bce75566519b172961d9fb/v2-engine.js#L55-L100)

### NCSF datasets and replay

| Dataset | Contents and evidence role |
|---|---|
| Combined GIS and manhole extract | **87 manholes and 103 pipes**, with the combined file byte-identical to declared source commit `92486ace69b87d134cf9504d250cbafc3a7b72ba`. All 87 historical IDs, WGS84 XY and cover values were cross-checked. **38 covers recorded, 49 missing**. Original vertical datum unknown. |
| Four-round simulation | All 87 cover XY positions correspond to projected EPSG:32617 historical positions. Independent PROJ residuals were about **0.004–0.026 m** against unperturbed XY. Source cover Z values match to fixture precision and 49 missing values are labelled inverse-distance interpolations. Generator, parameters, seed and evidence-generation recipe unavailable. The openings, pen, CCTV, sonde and QA have no contemporary measurements. |
| Historical holdout | All 103 records matched combined GIS IDs, coordinate sequences, diameters, materials and source text. Pipe 56 coordinates matched the separate reference. Stored length **278.8987187557639 ft**, or **85.0083294768 m**. |
| Legacy protocols and source discovery | Phase 1 acknowledges prior exposure and preselected endpoints. Offset thresholds are retrospective demonstration targets. Phase 2A describes a retired calculation. Phase 2C documents road queries and imagery availability with no extracted road edge, constraint or physical subsurface evidence. |
| Sample CSV | Three fictional covers with no row classification. The download is labelled simulated, but imported rows become `TOTAL_STATION`. |

The snapshots match cumulative stage inputs. Full output comparison revealed differences missed by score-only checks. [Pinned data](https://github.com/plainact-crypto/subterra-ui/tree/aaa12227e471b67da6bce75566519b172961d9fb/data), [GIS source commit](https://github.com/plainact-crypto/subterra-ui/commit/92486ace69b87d134cf9504d250cbafc3a7b72ba)

| Round | Live score | Detail XYZ / field entries | Live plan length | Live grade | Z in saved result / live geometry |
|---|---:|---:|---:|---:|---|
| 00 | 14 | 0 / 0 | 85.026 m | Unknown | 2 null / 2 null |
| 01 | 49 | 18 / 104 | 83.526 m | Unknown | 2 null / 2 null |
| 02 | 70 | 22 / 133 | 83.526 m | 3.12% | 2 null / 2 numeric |
| 03 | 100 | 27 / 134 | 83.542 m | 3.12% | 7 null / 7 numeric |

Round 03 subtracts historical recorded length from simulated plan length and gives **−1.466 m**. These lengths use different endpoints. The delta measures neither lateral nor depth error. The historical line has two vertices and the endpoints were preselected, defeating a route-discovery claim. [Four-round fixture](https://github.com/plainact-crypto/subterra-ui/blob/aaa12227e471b67da6bce75566519b172961d9fb/data/demo/NCSF_87_MH_Pipe56_Four_Rounds.json), [Historical reference](https://github.com/plainact-crypto/subterra-ui/blob/aaa12227e471b67da6bce75566519b172961d9fb/data/validation-reference/NCSF_PIPE56_reference_v1.json)

### Can historical reference data influence initial reconstruction?

**Yes through simulated manhole anchors and a preselected sector. The separate historical pipe file stays outside the normal Round 00 calculation.**

- Chromium opened a fresh Round 00 with reference requests blocked, made no historical pipe request through Round 03, then fetched the holdout once on request. The comparison changed neither stored project nor assessment. Replaying Round 00 reproduced the assessment. Injected separate historical arrays left all four engine results unchanged.
- Moving the historical-derived B cover anchor changed Round 00. Historical cover Z supplies context while buried end Z stays null. The preselection and prior exposure preclude a prospective blind claim.
- Both the holdout and the combined historical file are publicly served. A UI gate is not access isolation or author blinding. Without the generator, exclusion of pipe geometries during scenario creation cannot be verified. Normal v2 import cannot distinguish historical values copied into ordinary observation fields.
- Changing the final sector to **MH-1 → MH-45** displayed its **170.406 m** length in the Pipe 56 comparison. The comparison needs a pinned pair and assessment. [Replay and comparison](https://github.com/plainact-crypto/subterra-ui/blob/aaa12227e471b67da6bce75566519b172961d9fb/v2-app.js#L41-L88)

### Engineering principles and unsupported claims

| Principle | TASK 00 finding |
|---|---|
| Software-first and optional equipment | Software-first capture, with manual labels for optional advanced equipment. Buried detection still requires a specified, tested way to observe buried assets. |
| Total Station first and manual XYZ | Initial form/CSV and sign-off, then manual detail XYZ. Instrument, setup, source checks and collection time lack required traceability. JSON can bypass normal capture. |
| Deterministic mathematics | Explicit non-AI JavaScript, with outcomes sensitive to array order and sometimes ID order. Capture IDs/timestamps vary. No explicit calculation version defines replay identity. |
| Preserve unknowns | Round 00 marks the chord provisional and keeps Z unknown. Later trace eligibility can suppress the uncertainty flag without linking or validating point quality. Conflict lines are solid. |
| Distinct evidence classes | Some method and simulation tags and a clear demo banner. Imports, scores and exports fail to carry consistently separate observed, calculated, inferred, simulated and independently verified information. |

Synthetic counts and scores establish software replay only. The baseline does not establish independently discovered connectivity, physical accuracy, 430-field completion at 100/100, authenticated review, certified pen capability, or TRL 4. [README](https://github.com/plainact-crypto/subterra-ui/blob/aaa12227e471b67da6bce75566519b172961d9fb/README.md#L29-L72)

## 4. Actual test execution

All checks below ran from `/workspace/subterra-ui` on Debian 13 x86-64, starting at 13:00:58 Cairo on 29 November 2026. Node was **22.23.5**. These were all automated checks in the pinned tree and CI workflow.

```bash
export PATH="/workspace/.subterra-tools/node-v22.23.5-linux-x64/bin:$PATH"
node --version
node --check v2-engine.js
node --check v2-app.js
node tests/test-v2.js
node tests/test-ncsf-ui.js
```

| Check | Actual result |
|---|---|
| `node --check v2-engine.js` | Exit 0, no output. |
| `node --check v2-app.js` | Exit 0, no output. |
| `node tests/test-v2.js` | Exit 0. Catalog inventory, survey gate, unknown initial grade, positive and adverse fall, round preservation under the tested edit, acceptance, four fixture scores. |
| `node tests/test-ncsf-ui.js` | Exit 0. Mocked DOM/fetch test covered deep link, 87 manholes, four stages, zoom, final comparison, replay and acceptance. |

The tests compared frozen and live scores, but only tested numeric final Z on live geometry. The review panel test did not verify network isolation. [Engine tests](https://github.com/plainact-crypto/subterra-ui/blob/aaa12227e471b67da6bce75566519b172961d9fb/tests/test-v2.js), [UI test](https://github.com/plainact-crypto/subterra-ui/blob/aaa12227e471b67da6bce75566519b172961d9fb/tests/test-ncsf-ui.js)

### Supplemental checks

Node probes and Chromium **156.0.8078.79** tests used disposable data and exited zero on matching the expected observations, including reproduced failures.

| Check | Observed |
|---|---|
| Fresh demo, reference blocked, then replay and comparison | Early requests absent. Stage scores 14/49/70/100. Late request did not modify stored project or assessment. |
| Ordinary import of sample into `EPSG:4326` project | Angular CRS accepted. Three synthetic samples entered as Total Station without classification. Round 00 got 14 and `simulationFlag:false`. |
| Catalog and review form proof | Invalid field type and scope accepted. Entered catalog and review proof references discarded. |
| Coincident covers and multiple outlets | 0 m, 0°, 14 points. First capped outlet chosen over a measured open outlet. |
| Hybrid endpoint and uncertain fall | Invert XY discarded. A 1 mm fall with 1 m endpoint Z sigmas avoided conflict and displayed 0% grade. |
| Invalid trace | Duplicate out-of-sector trace plus one reviewer-less `DIRECT_EXPOSURE` produced 24 trace/continuity points, `TRACE_SUPPORTED` and a 339 m constructed line in the fixture. |
| QA revocation and rounding | Revoked QA still earned six points. Near-complete port factor left a task while the rounded score and complete flag indicated 100. |
| Cold offline operation | Fresh navigation failed with `ERR_INTERNET_DISCONNECTED`. |

Missing coverage included full versioned replay/export-input equality, source preservation, validation of units and schemas, point linkage, uncertainty and unobserved states, correct-pair holdout isolation, ambiguous and duplicate geometry, stacked traces, correction and revocation, malformed imports, recovery and offline startup, GIS round trip, and prospective independently referenced metrics.

## 5. UNDP mandatory requirements

The official page lists eight mandatory items and minimum TRL 4. R6 includes methodology, performance, diverse conditions and impacts. R1 uses and/or across eligible utility types, allowing an evidenced gravity-sewer scope. [Official requirements](https://www.innocentive.com/challenges/detecting-hidden-underground-utilities-for-safer-rehabilitation-in-syria/)

| # | Requirement, paraphrased | Baseline verdict and gap |
|---:|---|---|
| 1 | Detect one or more eligible water, sewerage, telecom or electrical utilities. | **Not demonstrated.** Sanitary/stormwater modelling uses visible assets and supplied observations. No separately referenced physical detection or continuity, and no established coverage beyond sewer scope. |
| 2 | Show practical meter-level or better location and alignment, with confidence, limits and risks. | **Not demonstrated.** Chords or generated traces, no location residuals, missed assets, false positives, or coverage calibration. Historical length comparison is insufficient. |
| 3 | Estimate depth where feasible, with utilities potentially 7 m below road. | **Not demonstrated.** Invert RL and fixture grade are available. No validated co-located surface-to-asset depth estimate or depth limits. |
| 4 | Technical specifications of equipment and technology with operation. | **Partial.** Application and input method labels exist. No specified calibrated setup, control, QA, operating envelope or pen capability evidence. |
| 5 | Evidenced CAPEX, annual OPEX per unit, and service life. | **Evidence unavailable.** No auditable equipment, calibration, operator, maintenance or replacement schedule. |
| 6 | Practical Syria method, labelled performance, diverse conditions and impacts/safeguards. | **Partial.** Surface-first workflow exists. No accuracy, depth-envelope/degradation, swath or daily-coverage evidence. Soil, congestion, informal settlements, access, low connectivity, local training, environmental/social and occupational/conflict/do-no-harm workflow unverified. |
| 7 | Structured output interoperable with GIS or asset-management systems. | **Partial.** Proprietary project JSON and inbound station CSV only, with no downstream import and no verified CRS/provenance/uncertainty round trip. |
| 8 | Credible solver experience and application to the challenge. | **Evidence unavailable.** Software activity is visible. Named roles, comparable deployment and attributable experience or validation outcomes unavailable. |

No mandatory item could be marked met from the repository evidence.

## 6. Prioritized defect and blocker register

| ID | Severity | TASK 00 finding and disposition |
|---|---|---|
| D01 | **CRITICAL** | Simulated data accepted as Total Station field evidence, and demo cover-only assessment flagged as real. Preserve classifications end to end. |
| D02 | **CRITICAL** | Duplicate unlinked and out-of-sector points plus a declaration can establish trace support. Require canonical IDs, linkage, validity and unresolved segments. |
| D03 | **CRITICAL** | Independent physical validation absent. Freeze a controlled protocol with unseen truth before claiming TRL or physical performance. |
| D04 | **HIGH** | Saved Round 02/03 Z differs from live. Bind versions and full outputs, test replay equality. |
| D05 | **HIGH** | CRS, datum, units and uncertainty declared without validation. Require correct units, reference and benchmark lineage. |
| D06 | **HIGH** | First role and latest point win, including capped openings. Represent ambiguity, qualified alternatives and supersession. |
| D07 | **HIGH** | Hybrid XYZ and coincident points can yield misleading geometry. Use defined physical observations. |
| D08 | **HIGH** | Grade and depth underqualified. Use explicit reference surfaces and uncertainty-aware status. |
| D09 | **HIGH** | Review flags, unknown attributes and tokens over-credit. Require effective sourced reviews and revocation. |
| D10 | **HIGH** | Checklist capture lacks validation, linked provenance and engineering mapping. Enforce typed scope and explicit mapping. |
| D11 | **HIGH** | Original catalog, generator, parameters and seed unavailable. Holdout author blindness unproved. Recover or recreate only with transparent provenance. |
| D12 | **HIGH** | Pipe 56 comparison can use the wrong sector. Pin pair, endpoint definition, assessment and reference. |
| D13 | **HIGH** | Weak JSON boundary, one active slot, legacy storage removal, unescaped imported demo metadata and recovery gaps. Validate and migrate safely. |
| D14 | **HIGH** | No tested cold offline start and recovery. Qualify on representative devices and workflows. |
| D15 | **HIGH** | No tested interoperability. Prove output in a named target with CRS, lineage and unknowns. |
| D16 | **HIGH** | Safety, operating envelope and Syria applicability evidence absent. Specify stop criteria, local controls and limitations. |
| D17 | **MEDIUM** | Rounding, completeness and fixed task ordering overstate progress. Clarify completion and effort context. |
| D18 | **MEDIUM** | CSV quoting and identity delimiters fragile. Use robust parsing and structured identity. |
| D19 | **MEDIUM** | Incomplete snapshot context and acceptance traceability. Store versions, hashes, warnings and assessment reference. |
| D20 | **MEDIUM** | Submission equipment, cost, service life, local training and solver evidence unavailable. Obtain attributable records. |
| D21 | **MEDIUM** | Core engineering invariants lack tests. Add repeatable regression and integration checks. |
| D22 | **LOW** | Ranking documentation inaccurate, pipe Z label relies on grade, reciprocal bearing claim unsupported. Align definitions with outputs. |

Critical findings block reliable engineering use or readiness claims. High materially affects correctness, provenance, reproducibility or mandatory requirements. Medium limits robustness, fidelity or maintainability. Low affects traceability or presentation.

## 7. Recommended implementation sequence

1. Recover authoritative catalog and generation provenance or designate transparent replacements. Close snapshot differences and pin schema and calculation versions. Require replay invariants and stable evidence linkage.
2. Scope to gravity sewer with safely observable surface assets. Require Total Station cover XYZ with declared, validated metric control and vertical benchmark. Accept typed source-linked detail XYZ and optional independent trace evidence. Retain unknowns and equipment limitations.
3. Qualify deterministic geometry, alternatives and ambiguity, source and review rules, valid traces, and uncertainty-sensitive depth and fall. Separate evidence coverage from positional confidence.
4. Validate the integrated approach in a controlled physical lab or testbed with truth established and held independently. Pre-register cases, thresholds, sampling and reference release. Include alternative, disconnected, bend and relevant overlap/access cases. Compare cover-only hypotheses with optional trace evidence. Record detection, misses, false positives, XY and depth errors at a consistent point definition, ambiguity and aborts, maximum reliable depth, degradation, width, timing, sample size and repeatability. Label extrapolations and estimated costs.
5. Prove output in a named GIS, offline recovery, and operational handoff. Assemble the equipment, cost, deployment, local training, solver and do-no-harm evidence aligned to each requirement. Distinguish the demonstrated lab envelope from prospective Syria conditions.

**Final disposition — TASK 00 FAIL.** The commit, production inventory, official requirements, live deployment and existing tests were verified. The shipped baseline fails provenance protection, trace qualification and full snapshot reproducibility. The original source catalog and generation records remain unavailable. The audit can be accepted as an evidence record while baseline approval and a TRL 4 claim remain withheld.
