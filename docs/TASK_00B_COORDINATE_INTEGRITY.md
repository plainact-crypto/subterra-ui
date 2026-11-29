# TASK 00B — Coordinate reference systems, survey control and XYZ integrity

**Recommendation: PASS for the software acceptance scope, pending Technical Director source review.** The base is the approved TASK 00A commit `510f7581146d7311518aa266c35195f91f55db11` ([PR #16](https://github.com/plainact-crypto/subterra-ui/pull/16)). Branch `task-00b-coordinate-integrity` is reviewed as a stack on the approved TASK 00A branch. Operational engineering and TRL 4 approval remain withheld.

## Architecture and eligibility

- `subterra-survey/1` stores the primary frame, additional source frames, benchmark documentation and control observations. A frame has a stable ID and explicit revision, a horizontal CRS and datum, horizontal and vertical units, vertical datum/benchmark identity, axis convention, north reference and survey control ID. Frame revisions are immutable under their registration ID. A distinct revision uses a new ID.
- `subterra-metric-crs/1` is a documented software allowlist. `LOCAL_METRIC` is a local engineering frame with an identified origin or horizontal datum and local north. WGS 84 UTM supports EPSG:32601–32660 and EPSG:32701–32760 with datum identifier `EPSG:6326` and grid north. The supported UTM coordinate envelope is 100,000–900,000 m easting and 0–10,000,000 m northing. All modes require Easting X, Northing Y, and upward elevation Z in metres. The software does not project geographic inputs or convert feet, rotate axes, convert grid to true north, or apply a vertical tie. Geographic inputs must be projected using validated external tooling before import.
- Each physical point retains an observation ID, project/asset/component IDs, opening ID where applicable, a point code, raw XYZ and units, source frame ID and revision, normalized XYZ and frame when eligible, method, evidence reference, reported UTC observation time, record time, provenance, verification status and uncertainty. A blank acquisition time stays unknown. Cover observations are attached to manhole assets, detail observations are separate records, and control observations retain their measurement and documentation references. Descriptive opening roles, diameter and material remain separate.
- Eligibility is recomputed from raw data at capture, import and assessment. A point requires finite XYZ, declared metre units, and the exact primary frame ID and revision. An observation referring to another registered frame may report horizontal mismatch, vertical mismatch, and/or identity mismatch. Same CRS alone cannot establish a shared vertical datum or local origin. Asset, component and opening identities, observation identities, and uncertainty declarations are checked. Quarantined coordinates are preserved. Imported normalized coordinates do not establish eligibility.
- Unknown legacy references can be explicitly reconciled by recording a source frame, metre units and a supporting reference. The reconciliation leaves raw values and original unknown declarations intact. Known incompatible values remain in quarantine pending a documented tie or compatible resurvey. No cross-frame transformation or tie is inferred.
- A benchmark starts as `DECLARED` and can become `DOCUMENTED` with an attributable record. Control observations include control point and benchmark IDs, XYZ, source frame, method, instrument, observer, calibration reference/status, session and time. Recording a calibration document or benchmark reference does not establish calibration validity, closure or independent control verification. The existing coverage rubric retains its weights and labels the survey-input factor as provisional.
- The pinned NCSF bundle alone gets a synthetic WGS 84 UTM 17N working frame at demo load. Its historical vertical datum is `UNCONFIRMED`. Ordinary imported legacy projects remain quarantined until reference reconciliation. All source dataset bytes, archived snapshots and archived hashes are preserved.

## Geometry and uncertainty

For compatible endpoints, a nominal connector uses the complete invert observation at an end where it is available. Otherwise, it uses the opening center XY or cover XY and leaves buried Z null. Each vertex identifies its formula and contributing observation ID. An opening-center Z never becomes invert Z, and no vertex combines one point's XY with another point's Z.

- Plan chord length is `hypot(ΔE, ΔN)` in metres, displayed from a result rounded to 0.001 m.
- Bearing is the clockwise angle from declared grid/local north, `atan2(ΔE, ΔN) × 180/π`, wrapped to [0°, 360°) and rounded to 0.1°. Coincident endpoints have null directional bearing.
- With two compatible invert observations and nonzero plan distance, the existing positive gravity-fall grade is `100 × (Zfrom − Zto) / L` percent, rounded to 0.01 percentage points. Non-positive fall retains the existing conflict behavior. Unknown or ineligible invert Z keeps grade null.
- Horizontal radial standard uncertainty is specified in metres and describes planar position uncertainty. Vertical standard uncertainty is specified in metres. Each supplied scalar must be finite and positive. Each unknown scalar is null. Optional XYZ covariance is a finite 3×3 matrix in m². Zero covariance is stored only when explicitly supplied. A nullable group ID records common control or covariance grouping.
- Covariance validation divides by the largest absolute matrix entry. Zero matrices are positive semidefinite. Symmetry uses relative tolerance `10⁻¹²` on the normalized entries. The validator averages symmetric entries within tolerance and performs diagonal-pivoted Schur elimination on the normalized matrix shifted by `10⁻¹² I` to accommodate roundoff. The reported matrix stays unchanged. Route uncertainty propagation and assumptions about correlations are deferred to TASK 04.

Software reference cases include a 3–4–5 metre triangle with a 0.5 m invert fall, expected 5 m length, 36.9° bearing and 10% grade. Covariance cases use independently known eigenvalues, including a rank-one matrix with {3,0,0} and indefinite matrices with {3,1,−1} and {1.9,1.9,−0.8}. These are synthetic numerical tests.

## Interchange and snapshots

CSV requires `id,x,y,z`. It accepts quoted commas, doubled quotes, multiline text, CRLF and UTF-8 BOM. Empty or malformed coordinates, invalid quoting, and duplicate IDs are rejected. A record can include `observationId,assetId,pointDefinition,openingId,sourceFrameId,sourceFrameVersion,horizontalUnit,verticalUnit,sourceClass,method,evidenceRef,observedAt,sigmaXY,sigmaZ,uncertaintyUnit,horizontalUncertaintyDefinition,verticalUncertaintyDefinition,covariance,covarianceUnit,covarianceGroupId,evidenceSourceId,sequence,chainageM`. Covariance is a quoted JSON array with the associated unit. Cover CSV defaults to `COVER_CENTER`. Other manhole point definitions require the existing asset and any applicable opening. Structured control observations use the control form or project JSON. Explicit CSV metadata takes precedence over batch declarations for omitted values.

New snapshots retain canonical raw and normalized observations, full frame metadata, uncertainties, quarantine status and the complete result under engine 2.3.0 with SHA-256 input and output hashes. Existing v2.2.0 and v2.2.1 snapshots retain original digests and results. Archived acceptance records do not become acceptance of a new assessment. Legacy demo results are retained separately from live assessment.

## Before and after

| Finding | Before TASK 00B | TASK 00B |
|---|---|---|
| D05 | Arbitrary CRS and datum strings could enter metre geometry. New detail points could silently inherit the project datum. | Validate supported frame, revision, units, and uncertainty. Preserve unsupported or incompatible source measurements in quarantine. |
| D07 | A vertex could combine an opening center or cover XY with a physically separate invert Z. Coincident coordinates could give 0° bearing. | Use complete invert XYZ or a nominal plan projection with unknown buried Z. Record contributor and formula. Return null bearing for coincident XY. |
| D18 | Splitting CSV on commas could misread quoted fields. | Parse quoted/multiline cells and reject malformed numeric values and duplicate record identities. |
| D04/D19 regression risk | Prior canonical round and acceptance hashes applied to the pre-survey schema. | Verify old digests with their historical projectors and bind new assessment metadata to new digests. |

## Actual test execution

The following ran from the repository root under Node.js v22.23.5. All commands exited **0**. Four syntax checks had no diagnostic output. The browser used Chromium 156.0.8078.79.

```bash
export PATH="/workspace/.subterra-tools/node-v22.23.5-linux-x64/bin:$PATH"
node --version
node --check v2-integrity.js
node --check v2-survey.js
node --check v2-engine.js
node --check v2-app.js
node tests/test-v2.js
node tests/test-ncsf-ui.js
node tests/test-task-00a.js
node tests/test-task-00b.js
SUBTERRA_CHROMIUM_PATH=/usr/bin/chromium node tests/check-task-00a-browser.cjs
git diff --exit-code 510f7581146d7311518aa266c35195f91f55db11 -- data/
```

The actual TASK 00B acceptance output follows. Test 19 comes from Chromium. Test 17 verifies all 19 TASK 00A pass markers across its two scripts.

```text
PASS AT-00B-01 — explicit local metric XYZ is accepted
PASS AT-00B-02 — supported WGS 84 UTM requires explicit datum and frame metadata
PASS AT-00B-03 — geographic EPSG:4326 and degree-like UTM XY are barred from metric geometry
PASS AT-00B-04 — unsupported CRS, unknown units and missing version cannot enter metric calculations
PASS AT-00B-05 — registered incompatible horizontal frames are retained and quarantined
PASS AT-00B-06 — a second vertical benchmark cannot supply compatible invert fall
PASS AT-00B-07 — three-four-five plan chord and half-metre fall reproduce 5 m, 36.9 degrees and 10 percent
PASS AT-00B-08 — opening, invert, crown and surface remain physically distinct observations
PASS AT-00B-09 — opening center contributes XY only when buried Z is unknown
PASS AT-00B-10 — coincident XY yields zero plan length and null bearing and grade
PASS AT-00B-11 — uncertainty units and covariance are validated using independent matrix examples
PASS AT-00B-12 — unknown uncertainty and covariance are preserved as null
PASS AT-00B-13 — benchmark, calibration and control declarations cannot authenticate control or closure
PASS AT-00B-14 — quoted CSV round-trips fields and rejects malformed and duplicate records
PASS AT-00B-15 — JSON round-trip retains raw, normalized and quarantined observations and their provenance
PASS AT-00B-16 — pinned NCSF has a synthetic working frame and unconfirmed original datum
PASS AT-00B-17 — the complete TASK 00A acceptance suite still passes
PASS AT-00B-18 — full snapshot replay binds frame, raw coordinates and uncertainty metadata
PASS AT-00B-19 — real browser preserves compatible capture and incompatible-frame warnings through export/import
PASS AT-00B-20 — all original datasets match the approved baseline Git blob identities
```

An additional local compatibility probe executed the exact approved 2.2.1 engine, created a saved round and acceptance, and imported both into 2.3.0. It confirmed exact archival retention and rejection of edited archival results. The probe exited 0.

## Remaining work

Authoritative field control and calibration verification, measured vertical ties and any validated transformation, independent physical validation, original checklist and fixture provenance, and later engineering tasks remain open. Coverage factors still describe the existing evidence rubric. No measured detection accuracy or field performance is inferred from these tests.
