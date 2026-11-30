# SUBTERRA TASK 02 engineering completion report

**Recommendation — PASS for the deterministic software scope, subject to Technical Director review.** The stack is based on approved TASK 01 commit `2e367350077a58e301e21939648d92def14210a1` and uses the `task-02-geometry-depth` branch. Operational engineering approval, substantiated physical detection performance and TRL 4 remain withheld.

## Geometry contract

The browser uses `subterra-geometry/1` for results, `subterra-geometry-snapshot/1` for frozen assessments, and `subterra-vertical-section/1` for source-linked section measurements. Each scalar or coordinate result gives its candidate, versioned frame, formula identifier, contributing observation IDs, source classes, verification statuses, evidence references, assumptions, limitations, flags and geometry status. The result also includes the full frame definition, original raw and normalized observations, their acquisition metadata, and endpoint asset and port identities. The geometry status describes the element's relationship to evidence. Source classification and review status describe its provenance independently.

| Status | Meaning |
|---|---|
| `OBSERVED` | Compatible survey XYZ at its specific physical reference. The source declaration and technical review status remain visible. |
| `CALCULATED_FROM_OBSERVATIONS` | Deterministic result from admissible inputs, such as a chord, section elevation, supported terrain interpolation or endpoint depth. A simulation-derived flag is carried when appropriate. |
| `INFERRED_HYPOTHESIS` | A nominal plan station, scenario position, extrapolation-free interpolation of pipe levels within the straight-span assumption, or a scenario depth. |
| `SIMULATED` | A simulated survey sample. Derived results retain their primary calculation or hypothesis status and simulation provenance. |
| `UNRESOLVED` | A required physical reference, location, source, relationship or compatible numerical value is unavailable. Unknown values are null. An XY-only profile station explicitly has null buried Z. |

Definitions are tied to the Task 00B reference-frame and observation registry. XYZ uses Easting, Northing and positive-up elevation in metres. Calculations use only a surveyed observation normalized to the exact registered primary frame revision, with eligible source classification. Input quarantine, uncertainty and raw records remain available. Historical reference pipe alignments, depths, comparison data and imported pipe observations classified as historical are excluded from initial geometry.

| Reference | Treatment |
|---|---|
| `COVER_CENTER`, `CHAMBER_CENTER`, `OPENING_CENTER` | Three distinct physical points. Cover and opening XY can locate a provisional plan anchor. Their elevations retain the original reference. |
| `GROUND_SURFACE_POINT` | Direct co-located surface RL or an attributable sample for the selected model. A cover can supply only a documented local tie at its own XY. |
| `PIPE_INVERT` | Internal pipe bottom or flowline at the surveyed point. |
| `PIPE_INTERNAL_CROWN` | Internal top or soffit. The legacy `PIPE_CROWN` code is retained as physically unspecified. |
| `PIPE_EXTERNAL_CROWN` | External top. The measured location can differ from that of facts at the invert or internal crown. |
| `PIPE_INTERNAL_CENTERLINE` | Internal section centre on the pipe axis. Axis depth uses this definition. |
| `PIPE_AXIS_POINT` | Point describing an outward local axis reference. It remains distinct from an internal centreline point for axis-depth purposes. |
| `PIPE_TRACE_POINT` | Georeferenced acquired sample. Its physical reference stays unresolved unless supported by the acquisition method, a documented measurement reference and effective review for field evidence. Explicit simulated reference metadata is labelled simulated. |

### Chords and signed grade

For ordered compatible endpoint positions A and B, define `ΔE = E_B − E_A`, `ΔN = N_B − N_A`, and `ΔZ = Z_B − Z_A`.

- `Lxy = hypot(ΔE, ΔN)`. Report the defined projected grid or local-frame chord. Physical ground length remains null pending a documented reduction. When two matching selected pipe references are unavailable, plan-only anchors can still produce a nominal horizontal chord and bearing.
- `L3D = hypot(ΔE, ΔN, ΔZ)` requires the same defined pipe reference at both endpoints. An eligible calculated section elevation can supply that endpoint reference with the section assumptions attached. Opening or cover heights cannot fill missing pipe heights.
- `bearing = wrap360(atan2(ΔE, ΔN) × 180/π)`, clockwise from declared north. Coincident XY leaves bearing and horizontal gradient undefined, while a same-reference vertical chord can still have spatial length.
- `F = Z_invert,A − Z_invert,B` and `S = 100 F / Lxy,invert`. Grades use the horizontal chord between the two inverts. The grade is signed and remains a geometry result even where inspection direction or hydraulic direction is unresolved.

### Circular sections

At a named invert XYZ, a referenced circular section with explicit vertical internal diameter `Dv` gives `Zinternal_crown = Zinvert + Dv` and `Zinternal_centerline = Zinvert + Dv/2`. The section must be linked to that exact invert observation and carry a source class and evidence reference. Legacy opening-diameter attributes and axis-normal diameter records cannot supply an exact vertical dimension. Verifiable wall relationships are expressed by an explicit vertical crown offset `Tw`. At a compatible co-located internal crown `Zexternal_crown = Zinternal_crown + Tw`. An unqualified normal wall thickness is retained without conversion. Direct measurements stay at their physical XYZ and take precedence over derived levels. Inconsistent co-located section and observed elevations are flagged. Non-circular or unspecified sections retain measured references and unresolved derived levels.

### Surface and depth

At each actual pipe point, or each declared conditional scenario station, evaluate compatible surface RL at that same XY. Compute each depth as `Zground − Zreference` with the references internal invert, internal crown, external crown (cover depth), and internal centreline (axis depth). Preserve negative values and flag them for reconciliation. Depths above 7 m carry a geometry-only flag. Missing pipe or surface RL leaves depth null.

1. **Direct surface** uses exact co-location in the common frame. Conflicting co-located elevations remain unresolved. Documented cover ties apply only at the cover's XY.
2. **Linear profile** uses two distinct attributable ground observations on the declared profile line. For horizontal vector `d = B − A`, the sample parameter is `u = ((Q−A)·d)/(d·d)` and surface RL is `ZA + u(ZB−ZA)` on the closed interval `0 ≤ u ≤ 1`. The line membership check uses a numerical tolerance of `1e-8 m`. No extrapolation is applied.
3. **Declared terrain triangles** use up to 64 explicitly documented triangles with distinct attributable ground vertices. On a non-degenerate triangle, `u = cross(Q−A,C−A)/cross(B−A,C−A)`, `v = cross(B−A,Q−A)/cross(B−A,C−A)`, and `w = 1−u−v`. Surface RL is `w ZA + u ZB + v ZC` when all weights lie within `[0,1]`. Coincident/conflicting coverage remains unknown where overlapping cell interiors occur or elevations disagree. Shared boundaries with agreeing elevations are usable. Gaps, unsupported areas and ambiguous cells do not produce continuous surface lines. Numerical tolerances diagnose degeneracy and model agreement. They are computational guards, separate from survey precision.

### Nominal alignment, profiles and traces

The analyst can activate the conditional straight, constant-gradient scenario when both same-reference endpoints and a nonzero horizontal chord are eligible. `P(t) = A + t(B−A)` for `0 ≤ t ≤ 1`. The profile carries XYZ, `s = t Lxy` as nominal plan chainage, same-XY reference-specific levels, ground RL and depths. Additional pipe references may interpolate between levels at the two profile endpoints under the explicit linear vertical-offset assumption. Endpoint references at different XY remain separate. Open intervals retain their unresolved physical continuity, even if conditional levels and supported interpolated surface values exist. Actual pipe chainage remains null. Profile rows use the endpoints, quarter stations, and terrain-domain breakpoints. The rendering uses separate axis scales for RL and plan chainage.

Trace observations retain their source, reference definition, sequence or acquisition chainage, and the original directed survey sector. Their projection onto the nominal chord is a display coordinate. Plan discrepancy and elevation discrepancy for comparable physical references are flags. The straight scenario remains fixed. No hidden bend or chamber is created. A linked, attributed and effectively reviewed field trace with documented ordered XYZ and a common eligible physical reference can report a sampled polyline as `Σ hypot(ΔEᵢ, ΔNᵢ, ΔZᵢ)`. Explicitly simulated polyline samples retain that source class. Malformed, duplicate or unlinked samples cannot support the metric. Chord length, sampled length, estimated installed length and independently verified installed length are separate quantities. The last two remain unknown.

Geometry & Depth provides candidate selection, plan, longitudinal section, rotatable orthographic 3D, tables, source IDs, assumptions and reconciliation flags. Solid point symbols identify individual observations. Dashed lines distinguish nominal pipe and interpolated surface. The 3D inspector uses a common metre scale with azimuth and tilt controls. Unknown alignments remain unrendered in 3D. The versioned JSON contract is suitable for future TASK 08 exchange mapping. CAD, DXF and BIM exchange are future work.

### Versioned persistence

Use **Freeze Geometry Assessment**, then **Export JSON**. Canonicalization sorts set-like collections and retains the directed candidate, chronology, physical metadata, surface model, input uncertainty and observed XYZ. SHA-256 digests bind the canonical input, configuration, previous result link and full output. Import verifies the sequence, links and hashes, reruns the exact geometry assessment set, and allows the frozen result to be inspected. Older survey rounds, network snapshots and original dataset files retain their original fields and digests. The 64 MiB project interchange cap applies. Geometry-derived uncertainty values remain null for TASK 04.

## Independent reference examples

| Case | Expected independently |
|---|---|
| `A=(0,0,100)`, `B=(3,4,88)` at matching inverts | `sqrt(3²+4²)=5 m`, `sqrt(5²+12²)=13 m`. |
| Same XY with B RL 99.5 instead | `F=+0.5 m`, `S=+10%`, forward bearing ≈36.8699°, reverse ≈216.8699° and −10%. Half station is `(1.5,2,99.75)` at 2.5 m plan chainage. |
| Invert RL 100 m, specified vertical diameter 0.4 m | Internal crown 100.4 m and centreline 100.2 m. Separate 0.1 m vertical crown offset gives external crown 100.5 m. |
| Ground RL 103 m, invert RL 100 m, external crown RL 100.5 m | Invert depth 3 m and external crown cover 2.5 m. Ground RL 99 m gives signed invert depth −1 m. |
| Linear surface RL 103 m to 105 m | Midpoint surface RL 104 m. Against scenario RL 99.75 m, midpoint invert depth is 4.25 m. |
| Terrain vertices `(0,0,100)`, `(6,0,106)`, `(0,8,116)` | The independent plane is `Z=100+X+2Y`. Midpoint at `(1.5,2)` has RL 105.5 m. |
| Sample trace delta `(3,0,4)` | Sampled polyline length 5 m. Installed length remains unknown. |

## Changed files

| Location | Change |
|---|---|
| `v2-geometry.js`, `v2-engine.js` | Geometry, surface, depth, profile, trace metadata, source integration, canonical snapshots and replay. |
| `v2-survey.js`, `v2-integrity.js` | Additional physical reference codes and optional trace CSV metadata. |
| `v2-app.js`, `v2-geometry-view.js`, `v2.css`, `index.html` | Geometry & Depth workspace, capture controls and three view types. |
| `tests/test-task-02.js`, `tests/check-task-00a-browser.cjs`, `.github/workflows/v2-ci.yml` | Analytical, regression, browser and syntax verification. |
| `AGENTS.md`, `README.md`, `docs/` | Authorization, usage, completion report, approved stage plan, engineering decisions and defects, and Chromium screenshots. |

## Verification

Run from the repository root. The local run used Node.js v22.23.5 and Chromium 156.0.8078.79. Production and dataset verification used the approved TASK 01 head as its comparison point.

```bash
export PATH="/workspace/.subterra-tools/node-v22.23.5-linux-x64/bin:$PATH"
node --version
node --check v2-integrity.js
node --check v2-survey.js
node --check v2-network.js
node --check v2-geometry.js
node --check v2-geometry-view.js
node --check v2-engine.js
node --check v2-app.js
node --check tests/check-task-00a-browser.cjs
node tests/test-v2.js
node tests/test-ncsf-ui.js
node tests/test-task-00a.js
node tests/test-task-00b.js
node tests/test-task-01.js
node tests/test-task-02.js
env NODE_PATH=/opt/codex/cua_node/lib/node_modules SUBTERRA_CHROMIUM_PATH=/usr/bin/chromium SUBTERRA_GEOMETRY_SCREENSHOTS=/workspace/work/task-02-screenshots node tests/check-task-00a-browser.cjs
git diff --exit-code 2e367350077a58e301e21939648d92def14210a1 -- data/
git diff --check
```

The acceptance gates combine 29 deterministic TASK 02 checks and one real browser check. The 72 earlier checks comprise 19 for TASK 00A, 20 for TASK 00B, and 33 for TASK 01. AT-00A-11 is in the NCSF UI Node.js check, AT-00B-19 and AT-01-26 are in Chromium, and AT-01-33 also runs in Chromium. Prior fixtures were reused without migration. GitHub Actions covers syntax and deterministic suites. The local Chromium run covers the interactive workflow and screenshot evidence. The existing Actions deprecation annotation is tracked as D30.

All 18 listed commands exited **0**. Actual TASK 02 acceptance output follows.

```text
PASS AT-02-01 — 3 m east and 4 m north give a 5 m plan chord
PASS AT-02-02 — a 5 m horizontal chord and 12 m fall give a 13 m matching-reference spatial chord
PASS AT-02-03 — a 0.5 m invert fall over 5 m gives positive 10 percent
PASS AT-02-04 — reversed endpoints give reciprocal bearing and negative signed grade
PASS AT-02-05 — unknown endpoint elevation leaves spatial chord and scenario unknown
PASS AT-02-06 — coincident XY leaves bearing and horizontal gradient undefined
PASS AT-02-07 — opening centre, invert, legacy crown and directional point stay distinct
PASS AT-02-08 — vertical internal diameter 0.4 m yields crown RL 100.4 m and centreline RL 100.2 m
PASS AT-02-09 — unknown wall prevents derivation while a directly observed external crown remains eligible
PASS AT-02-10 — co-located ground RL 103 m and invert RL 100 m yield 3 m invert depth
PASS AT-02-11 — co-located external crown RL 100.5 m yields 2.5 m cover
PASS AT-02-12 — missing compatible ground leaves depth unknown and cover ties are explicit and local
PASS AT-02-13 — incompatible vertical benchmark cannot produce depth
PASS AT-02-14 — a horizontally unrelated surface cannot directly establish depths
PASS AT-02-15 — negative depth is preserved and flagged and depths above 7 m remain geometric only
PASS AT-02-16 — linear and triangular surface evaluation reproduce independent elevation cases
PASS AT-02-17 — surface evaluation outside supported interval remains unknown with explicit gaps
PASS AT-02-18 — explicit straight scenario gives XYZ (1.5, 2.0, 99.75) at 2.5 m plan chainage
PASS AT-02-19 — nominal intermediate geometry carries hypotheses and cited inputs
PASS AT-02-20 — underlying hidden alignment is unresolved even with a scenario
PASS AT-02-21 — conflicting trace is retained in acquisition order without forcing a bend
PASS AT-02-22 — sampled trace polyline (5 m) is distinct from chord and installed length
PASS AT-02-23 — unknown geometry, depths and uncertainty survive export and import as null
PASS AT-02-24 — projected grid chord is distinct from physical ground length
PASS AT-02-25 — versioned replay is canonical and preserves prior assessment hashes
PASS AT-02-26 — prior deterministic TASK 00A, 00B and 01 checks pass; browser checks run separately
PASS AT-02-27 — Chromium verified plan, section, rotatable 3D, assumptions, unknowns and frozen JSON replay
PASS AT-02-28 — all original dataset blobs match the approved digest manifest
PASS AT-02-29 — holdout alignment and depth cannot seed initial geometry
PASS AT-02-30 — axis-normal circular diameter in an inclined pipe is never used as an exact vertical dimension
```

### Chromium evidence

Screenshots show a synthetic analytical case. Purple dots and rings identify simulated point evidence. Dashed pipe lines are scenario calculations.

![Chromium screenshot of the longitudinal profile](images/task-02-longitudinal-profile.png)

![Chromium screenshot of the interactive 3D inspector](images/task-02-3d-inspection.png)

## Prospective UNDP field pilot protocol

This prepared protocol is for future approval and implementation. The internal competition evidence plan prioritizes independent mathematics and published real-world utility datasets. The pilot is optional for the internal submission gate.

1. Agree the evaluation scope with the utility owner and local safety lead. Select representative accessible test areas, coordinate control, utility types, pipe-reference definitions, and an authorized access and incident plan. Hold truthful reference observations and ground conditions with a separate custodian. Exclude unsafe or inadequately controlled locations from field work and record why.
2. Preregister eligible methods, common frame and benchmarks, scenario setup, acceptance thresholds, uncertainty conventions, scoring denominators, and missing-data rules before viewing reference results. Preserve route, elevation and depth as distinct outcomes. Define how wrong physical-reference pairings and unresolved cases enter reporting.
3. Survey visible assets, ground and authorized detail points. Record timestamps, raw data, reference definitions, equipment and calibration evidence where applicable, observer IDs and uncertainty records. Freeze geometry with only admissible initial observations. Repeat a predeclared sample where practical to assess repeatability. Apply any independent technologies under approved procedures.
4. Reveal independent reference data only after freeze. Establish the applicable physical reference and documented datum tie before comparing each case. Record horizontal and elevation errors and cover-depth agreement only where corresponding independently measured quantities exist. Retain failures, unresolved cases, deviations and missing ground truth. Report evidence coverage and uncertainty as well as errors.
5. Tag every record as retrospective comparison, synthetic simulation, physical measurement evidence or prospectively collected validation. Report published GIS alignment comparability and known data limitations separately from physical detection results. Release or archive the approved evidence and adjudication history with provenance. Send any operational use or TRL 4 decision to the Technical Director.

## Remaining blockers and review

Independent physical detection validation, authenticated survey-control and calibration verification, ground-distance reduction, uncertainty propagation, later exchange and off-site operational recovery remain open. Original historical NCSF datum and generation provenance remain unconfirmed. The candidate engine is still bounded by its disclosed TASK 01 search limits. Request Technical Director source review of the stacked draft PR. TASK 03 and prospective field activity require separate authorization.
