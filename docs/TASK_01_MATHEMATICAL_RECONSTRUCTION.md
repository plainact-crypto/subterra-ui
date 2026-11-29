# SUBTERRA TASK 01 — Mathematical Reconstruction Solver

**Recommendation: PASS for the software acceptance scope, pending Technical Director source review.** The approved TASK 00B base is `d31926b5aca1fabbae789487431ebe970281c944`, reviewed in PR #17. The branch is `task-01-mathematical-reconstruction`. The draft is stacked on the accepted TASK 00B branch. Operational engineering approval, physical detection accuracy and TRL 4 remain withheld.

## Model and scope

`subterra-network/2` stores the surveyed asset list, parent-scoped ports, compatible observations and excluded observation references, visited asset pairs, directed candidates, physical edges, unresolved ports, documentary connectivity and independent hydraulic evidence dimensions, conflicts, matching hypotheses and search metadata. A possible unobserved junction has null coordinates. Each candidate has a provisional calculation status, separate review status and unverified physical continuity. The final-gate changes below supersede the original v1 network semantics.

A port key is the JSON tuple `["PORT", assetId, openingId]`. An unordered asset-pair key uses sorted asset IDs, and a physical edge key uses sorted port keys. A directed candidate key retains endpoint order and distinguishes asset hypotheses from port hypotheses. Canonical sort order controls reproduction and display. It supplies no selection preference.

Input is the TASK 00B normalized, compatible metric inventory. For `N` compatible surveyed covers, the unordered universe is `N(N−1)/2`. The raw surveyed-asset pair universe is also reported before compatibility screening. Once the user confirms the visible inventory, visit each eligible pair in canonical order. Generate both directions for each physical port pair. If either asset lacks ports or has incomplete opening inventory, also emit two asset-only alternatives. These alternatives carry no physical port capacity. An empty or truncated enumeration never establishes physical absence or full network connectivity.

## Features and formulas

Every feature has a nullable value, units, responsible observation IDs, source classifications, evidence references, calculation status, assumptions and conflict status. Material and diameter use exact agreement between recorded values. A missing value makes the relation unknown. Recorded values and their port records remain available. Different or missing values have no exclusion threshold. Roles and conditions remain separately declared.

- Chord length is `L = hypot(E₂−E₁, N₂−N₁)` using eligible endpoint observations. Return nominal metres in the declared grid or local frame, rounded to 0.001 m. Bearing is `atan2(ΔE, ΔN)` clockwise from the declared north, wrapped to [0°,360°) and rounded to 0.1°. Coincident endpoints have null bearing.
- A nominal vertex uses complete invert XYZ where eligible. Other endpoints use eligible opening-center or cover XY and null buried Z. A vertex records its observation ID, frame and formula. No intermediate alignment, depth or hidden-junction coordinates are generated.
- With two compatible inverts, signed fall is `Zfrom−Zto` and signed grade is `100 × fall/L` for nonzero plan length, rounded to 0.01 percentage points. Cover elevations never establish flow or fall. Negative or zero fall is an unresolved engineering disagreement.
- Optional outward opening direction uses two distinct physical observations, the opening center and an outward pipe-axis reference point. It uses the same bearing formula. It remains a measured-direction input, with no inferred flow or connected destination.
- Trace points remain attributable observations and carry sector scope and any supplied opening identity. The accepted TASK 00A trace checks flag disagreement with the provisional chord. Sparse points do not create a continuous pipe. Documented spatial findings are displayed as evidence and are never used as geometry barriers.
- Compatible standard uncertainty, covariance and shared-group records remain visible as inputs. No propagation or confidence calculation is performed. Evidence dimensions are shown separately. Equal and incomparable evidence leaves alternatives unresolved. There is no proximity, weighted scoring, Pareto pruning, likelihood, spanning tree or edge-count optimization.

## Constraints and solver

| Category | Handling |
|---|---|
| Structural validity and scope | Model connections between distinct compatible assets. Exclude unavailable numerical chord calculations and explicitly non-gravity ports from direct gravity-span matching. Retain visible excluded candidates and reasons. |
| Documented physical conflict | A named and effectively reviewed field document may prohibit a precisely scoped direct span or declare a named physical port permanently sealed. Only continuity explicitly documenting one direct external span can require an edge. The result is conditional on documentary evidence, whose authorship and review remain unauthenticated. |
| Soft or unresolved evidence | Role disagreement, material or size difference, apparent reverse or zero grade, trace disagreement, distance, and missing observations remain visible. Ordinary endpoint continuity is documentary support without establishing directness. These facts cannot force or eliminate connectivity. |

For each physical edge `e`, let `x(e) ∈ {0,1}`. For every physical port `p`, enforce `Σ_{e incident to p} x(e) ≤ 1`. The incidence groups in the result identify mutual exclusion. Different ports of one manhole can connect independently. Two directed views of the same edge share one binary variable, so direction alternatives never duplicate matching capacity. Unmatched ports, empty matching, and disconnected components are permitted.

```text
prepare canonical compatible assets, ports, observations and reviewed documents
for each eligible unordered asset pair in canonical order within the budget
    emit two asset alternatives where opening inventory is incomplete
    for each cross-asset physical port pair
        emit two directed inspection candidates and one matching edge
        attach features, documentary scopes and explicit exclusion reasons
check required edges against prohibited edges and port capacity
if scoped documentary constraints contradict, return CONFLICT
if candidate scan or exact physical-edge scope is incomplete, return INCOMPLETE
initialize occupied ports and selected edges from eligible required edges
visit optional edges deterministically
    first recurse excluding the edge
    then recurse including it if neither physical port is occupied
    at each feasible leaf record selected edge IDs
    stop at the configured search-node limit
report exact hypotheses only after full enumeration
```

The default budgets are **256 asset pairs, 512 directed candidates, 24 eligible physical edges and 20,000 visited search nodes**. Configurable ceilings are 5,000 pairs, 10,000 candidates, 64 eligible physical edges and 100,000 search nodes. A partial pair is identified. The engine reports visited pairs, limits, explicit incomplete reasons, visited nodes, evaluated feasible leaves and a null exact count for incomplete searches. It returns no partial feasible list as an exhaustive result and makes no uniqueness or optimality claim. Exact enumeration covers the modeled space of eligible visible physical ports.

## Reassessment and integration

The network view assesses the latest canonical project after compatible covers, opening inventory, observations, attributes, review or revocation change. The active manual sector is an inspection preference. The existing sector workflow remains available. One selected nominal connector is drawn dashed. The network view exposes counts, evidence features, conflicts, alternatives and unknown states.

**Reassess and Save Network** freezes `subterra-network-snapshot/2`. Its input and output SHA-256 digests cover the calculation inputs, inspection chronology, search mode and limits, lifecycle data and previous result link. Import checks project identity, sequence, previous result identity and exact deterministic replay for v2. Archived v1 results are checked against their original stored input and output digests and retained with their original structure. Candidate lifecycle entries identify new, changed, excluded, returned-to-unresolved, and no-longer-enumerated candidates, with changed feature names and scope reasons. Historical pipe arrays and the active inspection sector are excluded from network inputs. TASK 00A and 00B results and original dataset bytes are preserved.

The browser can export and import a compact project up to 64 MiB. A proposed freeze that would exceed the interchange cap is rejected. Browser-local quota can be smaller. If storage fails, the app keeps the session's result available with an export warning.

## Independently specified analytical checks

- Two sites at (0,0) and (3,4) have one unordered pair, two direction alternatives, a 5 m chord and reciprocal bearings 36.9° and 216.9°. Five sites have 10 unordered pairs and 20 directions.
- Two outlets and two inlets across separate assets produce four cross-asset matching edges. For optional matching the expected cardinalities are one empty, four single-edge and two two-edge sets, totaling seven. The 4×4 benchmark is independently expected to produce `Σ_{k=0..4} C(4,k)²k! = 209` matchings.
- The 5 m invert chord with a −0.5 m signed fall gives −10%. The connection remains optional. A 1 m outward axis point due east gives 90°.
- Two required edges sharing a port, and a required edge incident to a documented sealed port, each give an explicit contradiction.
- NCSF Round 00 has 87 compatible synthetic covers, with expected pair count `87 × 86 / 2 = 3,741`. Its historical pipe reference does not enter the model.

## Execution and acceptance

The following commands ran from the repository root under Node.js v22.23.5. Chromium 156.0.8078.79 exercised the real browser. Each command exited **0**.

```bash
export PATH="/workspace/.subterra-tools/node-v22.23.5-linux-x64/bin:$PATH"
node --version
node --check v2-integrity.js
node --check v2-survey.js
node --check v2-network.js
node --check v2-engine.js
node --check v2-app.js
node tests/test-v2.js
node tests/test-ncsf-ui.js
node tests/test-task-00a.js
node tests/test-task-00b.js
node tests/test-task-01.js
SUBTERRA_CHROMIUM_PATH=/usr/bin/chromium node tests/check-task-00a-browser.cjs
node tests/benchmark-task-01.js
git diff --exit-code d31926b5aca1fabbae789487431ebe970281c944 -- data/
```

At the final gate the same commands were rerun with the pre-gate TASK 01 head as the dataset-diff baseline, using `git diff --exit-code f15dd426f2df75c39e7887a2d2d8f6c1ce7beae0 -- data/`. All commands exited **0**. The TASK 00B dataset manifest independently checked the original dataset blobs.

AT-01-25 combines the deterministic TASK 00A and 00B regressions with the real-browser AT-00B-19 result. AT-01-26 comes from the same browser suite.

Actual TASK 01 acceptance output

```text
PASS AT-01-01 — two covers produce a provisional pair and both directions with unknown continuity
PASS AT-01-02 — five cover assets produce ten pairs and twenty directions
PASS AT-01-03 — NCSF 87 covers have 3,741 unordered pairs before budget
PASS AT-01-04 — candidate proximity never selects a physical connection
PASS AT-01-05 — cover elevations never infer flow direction or invert fall
PASS AT-01-06 — one asset can have two incident edges through different ports
PASS AT-01-07 — every enumerated hypothesis uses a port at most once
PASS AT-01-08 — unmatched ports are possible including the empty hypothesis
PASS AT-01-09 — disconnected hypotheses remain feasible
PASS AT-01-10 — equally supported alternatives stay ambiguous
PASS AT-01-11 — unknown material and diameter remain unknown
PASS AT-01-12 — recorded material or diameter mismatch is soft evidence
PASS AT-01-13 — non-positive invert fall is soft and outward opening direction is analytical
PASS AT-01-14 — incompatible observations do not contribute geometry
PASS AT-01-15 — missing buried Z, depth and intermediate geometry stay unknown
PASS AT-01-16 — valid unexpected trace survives and flags reconciliation
PASS AT-01-17 — conflicting document constraints are explicit
PASS AT-01-18 — canonical candidate results ignore input listing order and inspection selection
PASS AT-01-19 — historical pipe reference changes cannot seed the network
PASS AT-01-20 — revocation removes document constraint and records reassessment change
PASS AT-01-21 — K2,2 has exactly seven optional matchings
PASS AT-01-22 — candidate and solver limits report incomplete results
PASS AT-01-23 — identically named openings retain parent-scoped identities
PASS AT-01-24 — network snapshot replay, export and history preserve canonical results
PASS AT-01-25 — TASK 00A and TASK 00B deterministic regression suites pass
PASS AT-01-26 — browser network generation, ambiguity inspection, progressive reassessment and snapshot round-trip
PASS AT-01-27 — all original dataset blobs pass the approved digest manifest
```

## Final engineering gate

The Technical Director provisionally accepted the initial implementation at `f15dd426f2df75c39e7887a2d2d8f6c1ce7beae0` and requested corrections on draft PR #18.

### Documentary semantics

Both directed views read the same connectivity record from the unordered physical edge. Reversing the inspection changes the retained inspection metadata while leaving the physical support and feasible matchings unchanged. Keep the ordered inspection endpoints, observation time when supplied, record time, source reference and effective review references. A reviewed report of endpoint continuity documents connectivity with directness unresolved. A reviewed report of one direct external span can require that edge under the modeled assumptions. Review is unauthenticated and physical continuity remains unverified.

Hydraulic flow has its own reviewed observation with explicit origin and destination ports, dated UTC acquisition, and a direct-flow or tracer-transit method. Its default is unresolved. Conflicting or variable reviewed directions leave a single direction unresolved and retain the records. Inspection order, source order, cover elevations and the signed invert difference do not supply hydraulic direction.

### Matching participation and candidate coverage

Let `M` be the set of completed feasible modeled matchings and let `m(e) = |{ H ∈ M : e ∈ H }|`. After complete exact enumeration, global feasibility in that modeled scope is `m(e) > 0`. A locally eligible edge sharing a physical port with a required edge can have zero participation. Its record retains the competing edge, the documented requirement and the exclusion reason. Port records expose local eligibility and global participation separately. Required edges remain conditional on the documents and the one-connection-per-port rule.

Candidate or solver truncation leaves global feasibility, participation and exact matching counts unknown. A documented required edge can still conditionally block another edge at their shared port. Documentary contradiction is a separate unresolved state, with all implicated evidence references retained and excluded from the connection inventory used for documentary support. The solver does not establish physical absence, including when a completed model gives zero participation.

The default NCSF Round 00 scan visits **256 of 3,741** compatible cover pairs and leaves **3,485** unvisited pairs unassessed. **Scan All Cover Pairs** explicitly visits **3,741 of 3,741** and emits **7,482** directed asset hypotheses. It omits physical-port matching. It respects ceilings of 5,000 pairs, 10,000 directed candidates and 64 MiB project interchange when saving. Canonical order is for reproducibility and display. There is no proximity pruning or engineering rank. The browser test observed zero historical pipe or holdout requests during the scan.

### Acceptance output

The Node.js suite repeated AT-01-01–27 with the browser workflow supplying AT-01-26. The AT-01-24 regression now loads a synthetic v1 snapshot frozen by the original commit, compares the stored data and hashes, links and replays a new v2 snapshot after export/import, and rejects an altered v1 result. All 19 TASK 00A and 20 TASK 00B checks passed across the Node.js and browser suites. The remaining new output was:

```text
PASS AT-01-28 — unordered reviewed connectivity is shared by both views and leaves hydraulic flow unresolved
PASS AT-01-29 — reversed inspection preserves unordered support and matching feasibility
PASS AT-01-30 — required-edge occupation separates local eligibility from exact global feasibility
PASS AT-01-31 — documentary contradictions are unresolved and their evidence is retained
PASS AT-01-32 — partial search never establishes global participation, exclusion or uniqueness
PASS AT-01-33 — explicit complete NCSF cover scan produces 3,741 pairs and 7,482 directions
Chromium 156.0.8078.79
PASS AT-01-33 browser — explicit complete scan visits 3,741 pairs, emits 7,482 candidates, and makes no historical pipe request
PASS AT-00B-19 — real browser preserves compatible capture and incompatible-frame warnings through export/import
PASS browser connectivity — both directed views share CCTV evidence and preserve inspection order with unresolved hydraulic flow
PASS AT-01-26 — browser network generation, ambiguity inspection, progressive reassessment and snapshot round-trip
```

## Measured computational performance

The final-gate rerun used v22.23.5 on Linux x64, Intel(R) Xeon(R) Platinum 8370C CPU @ 2.80GHz, 2 available logical CPUs. One warm-up and five timed runs per case. Timings cover assessment only and exclude fixture construction, UI, snapshot serialization and fieldwork. Default limits are as specified above. Full cases in this command use the ordinary network mode with 5,000 pairs and 10,000 candidates and default physical matching limits.

| Input | Pair universe | Visited | Directed candidates | Physical edges | Matching result | Min / median / max (ms) |
|---|---:|---:|---:|---:|---|---:|
| Synthetic 5 covers | 10 | 10 | 20 | 0 | Complete, 1 modeled matching | 0.70 / 2.02 / 2.41 |
| Synthetic 25 covers | 300 | 300 | 600 | 0 | Complete, 1 modeled matching | 35.72 / 39.17 / 71.51 |
| Synthetic 50 covers | 1,225 | 1,225 | 2,450 | 0 | Complete, 1 modeled matching | 126.94 / 138.95 / 187.86 |
| Synthetic 2 assets x 4 ports | 1 | 1 | 32 | 16 | Complete, 209 modeled matchings | 4.36 / 6.44 / 10.35 |
| NCSF 87 covers default | 3,741 | 256 | 512 | 0 | Incomplete | 53.55 / 59.56 / 77.40 |
| NCSF 87 covers full pair universe | 3,741 | 3,741 | 7,482 | 0 | Complete, 1 modeled matching | 383.82 / 422.79 / 544.53 |

The NCSF full-scope network benchmark has zero physical-port edges and produces the empty visible-port matching. The explicit cover scan in the browser omits matching. The 4×4 case visited 921 search nodes and returned all 209 expected matchings.

## Remaining blockers

Independent physical verification of control and calibration, observed subsurface connections and holdout references are unavailable. Grid-to-ground reduction, scalar/covariance consistency, and uncertainty-sensitive direction remain deferred in D23–D26. Original checklist and NCSF generation provenance, vertical ties, independently verified field evidence and operational recovery remain open. No physical detection or field productivity claim follows from these tests.

Technical Director source review is requested. TASK 02 requires separate authorization.
