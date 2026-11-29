# SUBTERRA TASK 03 engineering completion report

**Recommendation — PASS for the adaptive checklist software scope, subject to Technical Director review.** The dedicated branch `task-03-adaptive-checklist` starts at approved TASK 02 commit `cfa2bf8c6ed208d0417c054baff5ed08240deb50` and is reviewed as a draft against `task-02-geometry-depth`.

## Catalog implementation coverage

The original JSON is the source of all 430 definitions, units, validation tags, provenance tags and requirement classes. The app checks its SHA-256 before generating the mapping. The Git blob is `61e3da3383edb08d0a287be21e56c27450ae3d53` and its SHA-256 is `e9725f3c3fce7785a7a73a9b78ddec1754b0c0cd48c2aa3e1d89578cd7c83de6`. The 88 required, 324 conditional and 18 optional source classifications are preserved.

`v2-checklist.js` generates `subterra-catalog-implementation/1`. **Download implementation mapping** in the full catalog exports the 430-row JSON. Each entry includes the ID, applicable entity, original scope and requirement class, type, units, purpose, applicability, source validation tag, implemented validation, structured record paths, consumers and an implementation status. The source catalog uses a broad scope for several related entities. The mapping only narrows the scope where the field or implemented record defines it.

| Status | Fields | Interpretation |
|---|---:|---|
| Linked | 39 | Linked to a supported structured capture or disposition. |
| Provisional | 311 | 23 link to a related structured record with limits on the source definition, reference, or required detail. The other 288 are reference-only. |
| Descriptive only | 7 | Applicable scoped text can be captured. It has no calculation consumer. |
| Unsupported | 73 | The original enum dictionary or licensed code definitions are unavailable. The field remains visible and searchable. |
| **Total** | **430** | **69** have a record mapping, of which **60** cite an existing consuming component. Consumer references include provenance or frame validation as well as numerical inputs. |

The catalog was reviewed by source family, including metadata, equipment, CRS and control, manholes and components, chambers and access, openings and benches, defects, external geometry, evidence, safety, media and measurement provenance. The full view shows all the entries and their original units and classes. Examples of explicit limits include the application’s supported subset of opening roles, nominal versus measured section diameter, frame north versus the catalog’s true-north bearings, and technical review versus independently verified evidence. Source validation tags without an approved dictionary or implementation remain advisory references. No replacement enums or licensed code tables were introduced.

## Workflow and evidence

| Acquisition level | Conditional behavior and supported actions |
|---|---|
| **R0 — Visible covers and control** | Select the applicable project or asset. Link the declared frame, compatible survey controls and existing visible covers. Record a new cover through the Total Station XYZ path and confirm the visible inventory when at least two compatible covers exist. |
| **R1 — Chamber and essential port observations** | After visible survey confirmation, show the selected asset’s opening inventory and chamber XYZ. Show opening-centre and invert XYZ for the selected registered opening or the two ports of the selected candidate. |
| **R2 — Targeted geometry and attributes** | Show the axis reference for scoped ports. Eligible inverts bring co-located ground, separately defined crowns and explicit cross-section acquisition into scope. External crown uses the existing XYZ definition where it is already visible from a permitted position. The catalog has no equivalent external-crown field. Show known attributes and expose disagreements in XYZ, scoped documents, and selected candidate features for reconciliation. |
| **R3 — Documentary and instrument-assisted evidence** | For a selected physical candidate, explain the outstanding evidence and competing modeled alternatives. Enable additional acquisition only after usable endpoint inverts, within applicable modeled constraints, and for trace only after the operator declares a supported method available. Attach existing continuity documents, evidence sources and attributable review or revocation. |

Rounds describe the work in scope and are not gates that assign a confidence score. An item can become applicable as soon as its physical or documentary prerequisites are met. Cover-only asset hypotheses can guide opening inventory before a physical-port candidate exists. A bounded candidate search retains its uncertainty. The checklist never converts a search budget into a physical exclusion.

The display provides the selected scope, applicable tasks, measurements and instructions, catalog reference links, source and verification status, user dispositions and conflicts. A compatible existing point closes its item and hides ordinary recapture. A correction requires an attributable reason and preserves earlier point records. For XYZ corrections, the supersession links are validated against the same parent asset, opening and physical definition. A direct surface correction also preserves the XY location. The shipped revisions and snapshots retain their original values and digests.

Cover, chamber, opening, invert, crown, axis, ground and trace acquisition use the existing survey and evidence record constructors. Compatible inputs become available to live candidate and TASK 02 geometry assessments. Geometry continues to derive crown or centreline only when its vertical-section contract is satisfied. A new nominal diameter cites a document and is compared only against a matching basis. Structured opening-attribute records preserve field/simulation provenance and support soft candidate comparisons. Older unqualified diameter fields retain their historical replay behavior. Descriptive notes use a small, scoped text allowlist and earn no measurement or verification credit. Source provenance remains subject to the existing simulation rules.

### State and access

`subterra-checklist/1` persists the selected target, declared instrument methods and scoped dispositions in project JSON. Required now, conditional, completed, unknown, not accessible, not applicable, conflicting and unsupported remain distinct. Completed and conflicting states come from structured evidence. A preserved access restriction can coexist with an unresolved conflict and suppress capture. Inaccessible or inapplicable dispositions require an operator reason. Earlier records remain traceable through import and reassessment. No disposition inserts a numeric value or measurement. Reopening the checklist after import restores the selection and evaluates current evidence.

The workspace directs acquisition from permitted surface or remote positions. Technical review remains unauthenticated. Checklist completion does not authorize entry, certify physical continuity, or establish operational clearance.

## Verification

The local run used Node.js **v22.23.5** and Chromium **156.0.8078.79** from the repository root.

```bash
export PATH="/workspace/.subterra-tools/node-v22.23.5-linux-x64/bin:$PATH"
node --version
node --check v2-integrity.js
node --check v2-survey.js
node --check v2-network.js
node --check v2-geometry.js
node --check v2-geometry-view.js
node --check v2-engine.js
node --check v2-checklist.js
node --check v2-checklist-view.js
node --check v2-app.js
node --check tests/check-task-00a-browser.cjs
node tests/test-v2.js
node tests/test-ncsf-ui.js
node tests/test-task-00a.js
node tests/test-task-00b.js
node tests/test-task-01.js
node tests/test-task-02.js
node tests/test-task-03.js
env NODE_PATH=/opt/codex/cua_node/lib/node_modules SUBTERRA_CHROMIUM_PATH=/usr/bin/chromium SUBTERRA_CHECKLIST_SCREENSHOTS=/workspace/work/task-03-screenshots node tests/check-task-00a-browser.cjs
git diff --exit-code cfa2bf8c6ed208d0417c054baff5ed08240deb50 -- data/
git diff --check
```

The previous acceptance set comprises 102 checks across TASK 00A, TASK 00B, TASK 01 and TASK 02, including earlier browser gates. The NCSF UI fixture now serves the catalog’s actual bytes so the new hash check is exercised. Original data files and prior archived fixtures were reused. GitHub Actions runs the syntax and deterministic checks. Chromium independently exercised the full browser suite and captured the images below.

All 21 listed checks exited **0**. Actual TASK 03 output follows.

```text
PASS AT-03-01 — all 430 original IDs have a versioned implementation record and the catalog bytes match the baseline
PASS AT-03-02 — the 88 required, 324 conditional and 18 optional classifications remain exact
PASS AT-03-03 — cover-only projects receive focused R0 and selected-asset R1 requirements
PASS AT-03-04 — applicability responds to parent scope, opening, candidate and compatible inputs
PASS AT-03-05 — structured checklist capture reaches network and geometry without separate XYZ entry
PASS AT-03-06 — eligible XYZ closes its item and the workflow rejects duplicate capture
PASS AT-03-07 — unknown, inaccessible and not applicable remain separate and create no numeric value
PASS AT-03-08 — invalid values, units, frames and parent scope cannot drive engineering calculations
PASS AT-03-09 — contradictory XYZ is actionable and a documented correction updates grade while retaining source history
PASS AT-03-10 — descriptive completion cannot alter route coverage or verification
PASS AT-03-11 — inaccessible items require a reason and never demand entry or fabricate an observation
PASS AT-03-12 — advanced detection stays conditional and scoped evidence is reflected after review and revocation
PASS AT-03-13 — scoped dispositions, settings, capture and previous hashes survive export/import and reassessment
PASS AT-03-14 — previous deterministic acceptance remains operational; Chromium tests cover the prior browser gates
PASS AT-03-15 — Chromium verified scoped adaptation, XYZ capture, safe disposition, candidate reassessment, catalog and JSON replay
```

### Chromium screenshots

The screenshots use an analytical synthetic project. Chromium captured the opening-centre XYZ through the focused checklist, recorded an inaccessible chamber with a reason, and corrected an invert. Candidate reassessment changed the signed grade from 10% to 20%, while physical continuity remained unverified.

![Focused Field Survey Checklist in Chromium](images/task-03-focused-checklist.png)

![Scoped R1 capture and an accessibility disposition in Chromium](images/task-03-capture-and-access.png)

## Remaining limitations

The original checklist CSV, approved enum dictionaries, full dimensional and repeated-record rules, and licensed condition codes remain unavailable. The mapped subset supports the competition workflow. A location with zero recorded visible openings uses an explicit disposition and retains the existing engine’s unresolved inventory. Legacy cover-coordinate reconciliation remains in Survey Controls. Some historical or incompatible observations require source reconciliation to qualify. Advanced methods depend on actual availability, suitability, permissions and evidence records. Numerical measurement prioritization, propagation of uncertainty, independent physical validation, operational engineering approval and TRL 4 remain outside this acceptance. Request Technical Director review of the stacked draft before starting TASK 04.
