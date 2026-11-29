# TASK 05 — Deterministic Next Best Measurement Engine

**Software gate recommendation: PASS.** The review branch is `task-05-next-best-measurement`, stacked on approved `task-04-uncertainty-confidence` at `f8ca10a1e3257de024684d7a171ca7fedd1c3750`. The Technical Director approved TASK 04 following review of PR #21 and CI. Operational engineering approval and TRL 4 remain withheld. [Master execution plan](MASTER_EXECUTION_PLAN.md) · [Engineering decisions](ENGINEERING_DECISIONS.md) · [Defect register](DEFECT_REGISTER.md)

## Engineering policy

Policy `subterra-measurement-priorities/1` uses the applicable TASK 03 checklist, TASK 01 modeled candidates, TASK 02 geometry and TASK 04 uncertainty. The recommendation assessment uses the selected project, asset, opening or candidate and the current search limits. It carries action identity, physical scope, prerequisite states, methods, evidence references, expected engineering purpose, limitations and capture references. Checklist completion and collection of unrelated descriptive fields confer no priority.

| Group | Engineering trigger | Examples |
|---|---|---|
| A | A prerequisite blocks an intended workflow or existing records disagree. | Compatible frame, visible cover survey and extent, opening inventory, contradictory XYZ, pending documentary review, inconsistent covariance. |
| B | A scoped result can distinguish physical hypotheses within the existing model. | A direct-span finding that can impose an exact edge constraint. An outward axis where retained candidates at the same port predict different nominal bearings. |
| C | A known geometric calculation lacks an applicable input. | Opening-centre or invert XYZ, outward axis for a physical bearing, ground at the compatible invert XY, vertical internal section dimensions or applicable crown XYZ. |
| D | A geometric result or point lacks attributable information needed for uncertainty. | Survey control records, original observation precision, cross-observation covariance or a supported independence assumption, section-dimension uncertainty. |
| E | An attributable input could supply supplementary context. | Nominal material and dimensions, endpoint-only continuity and instrument-assisted trace where it is justified. |

Group order expresses engineering priority. Within each group, the stable identity controls display order and preserves ties or incomparability. Count-based benefits, time, costs and access conditions remain separate. A conflict uses the existing correction or review flow, and an inaccessible action remains visible with its restriction but without a capture link. Already qualified XYZ closes its acquisition request. An eligible precision-only revision retains its XYZ, original observation time, source frame and method, and the project retains the original linked record. Co-located ground requests use one position and frame identity while retaining all physical targets. Directional presentations of an unordered physical documentary edge share one action identity.

A measured outward axis can support comparison when two outward candidate bearings at the same port differ. The comparison uses the existing nominal candidate bearings and the smallest angular separation, `abs(((bearing₂ − bearing₁ + 540°) mod 360°) − 180°)`. An unmeasured axis provides no predicted angular observation, exclusion, count-based value or accuracy improvement. The candidates, contradictions and separate hydraulic and alignment limitations retain their underlying TASK 01–04 meaning. A reviewed direct-span requirement may support a conditional preference within the modeled scope. The engine abstains from selecting a physical route based on measurement priorities or calculable geometry.

## Documentary hypothesis reduction

For a conclusive, effectively reviewed direct-span finding scoped to both physical openings, let `H` be the size of the complete feasible matching set and `n` the number containing the unordered edge `e`.

| Outcome | Matching count | Reduction |
|---|---:|---:|
| Edge documented present | `n` | `H − n` if this branch is feasible |
| Edge documented excluded | `H − n` | `n` if this branch is feasible |
| Inconclusive | `H` | `0` guaranteed |

A branch with zero feasible matchings has no assigned reduction. A single feasible conclusive branch leaves all modeled hypotheses and gives minimum reduction zero. Candidate generation and matching enumeration must both be complete before publishing exact counts. Incomplete search or a documentary conflict with no feasible matching set withholds exact global value. A geometrical capture, endpoint-only inspection or a failure to see a span cannot impose a conclusive direct-span constraint. Conclusive findings must be attributable and reviewed through the existing evidence workflow. Review identity remains user-declared.

The analytical four-port case has seven matchings: one empty matching, four one-edge matchings and two two-edge matchings. A given edge occurs in its own one-edge matching and in one two-edge matching. Presence leaves two and removes five. Exclusion leaves five and removes two. The minimum reduction over conclusive outcomes is two. The inconclusive branch retains all seven. With a declared 40 person-minutes, the conditional lower-bound benefit is `2 / 40 = 0.05` modeled matchings removed per person-minute. The test independently verifies both modeled branches against reviewed evidence using the existing network engine. These counts carry no connection probabilities.

## Effort, safety and workflow

A declaration may supply person-minutes, crew size or requirements, incremental cost with a three-letter currency code, and a supporting reference. Unknown components remain null. Compute minimum conclusive matching reduction per person-minute only for executable actions with exact comparable count units and strictly positive declared effort. No automatic ordering uses that rate. Monetary amounts receive no imputed value or conversion.

Use permitted non-entry methods for field observations. An inaccessible, unresolved or unapproved entry condition requires review outside the affected capture. Instrument-assisted trace requires an unresolved admissible candidate question, compatible checklist prerequisites, enabled equipment, a scoped suitability reference and a scoped non-entry authorization reference. Availability and both references are user-declared. Availability alone grants no capture. The checklist links to the existing survey, control and evidence forms. Actions that require existing documentation or reconciliation link to the corresponding review.

The workflow is **Assess → Recommend → Capture → Reassess**. Eligible evidence updates candidates and associated geometry and uncertainty. The panel explains actions that are added, reassessed, satisfied or withdrawn from the current result. Conflicting invert inputs withhold current fall and grade in the recommendation view pending reconciliation. Opening a recommended capture preserves its starting assessment when project storage allows. The operator can also freeze any current assessment explicitly. Both preserve the canonical inputs, configuration, result and linked history digests under `subterra-measurement-snapshot/1`. JSON import validates and replays each new snapshot. Previous observation history and earlier snapshot formats and hashes are retained. Archived recommendations open in review mode without capture controls.

## Acceptance results

| Test | Result | Verified behavior |
|---|---|---|
| AT-05-01 | Pass | Cover-only projects expose visible survey, survey completion and scoped opening inventories. |
| AT-05-02 | Pass | Missing invert, outward axis and co-located ground name distinct geometric calculations and prerequisites. |
| AT-05-03 | Pass | Eligible evidence suppresses repeated acquisition, and co-located ground requests merge. |
| AT-05-04 | Pass | A conflicting invert is a blocking correction, with fall and grade withheld. |
| AT-05-05 | Pass | The seven-match fixture gives branches of two and five and minimum conclusive reduction two. |
| AT-05-06 | Pass | An inconclusive source retains seven hypotheses and guarantees zero reduction. The two conclusive branches change constraints only after effective review. |
| AT-05-07 | Pass | Forced incomplete search withholds exact totals and reduction. |
| AT-05-08 | Pass | Unknown time, crew and cost remain null. Scoped positive effort supports the analytical rate. |
| AT-05-09 | Pass | Inaccessible opening and documentary tasks lack an executable capture, including the reversed candidate direction. |
| AT-05-10 | Pass | Trace capture requires scoped suitability, authorization, available equipment and an unresolved admissible question. |
| AT-05-11 | Pass | Capture updates fall, uncertainty and pending work. A documented uncertainty revision preserves source XYZ and history. |
| AT-05-12 | Pass | Distinct chord bearings can justify an axis recommendation. Ties and alternatives retain no numerical precedence. |
| AT-05-13 | Pass | Reordering equivalent records preserves results. JSON round trip validates declarations, both frozen results and prior uncertainty history. |
| AT-05-14 | Pass | All prior suites passed. Original dataset digests and repository bytes agree with the approved base. |
| AT-05-15 | Pass | Real Chromium opened the conflicting invert from the recommendation, captured a synthetic correction, retired the action, reported a 0.5 m fall and 0.05 m standard uncertainty, preserved unresolved physical continuity, and reimported both frozen assessments. |

### Commands and exit codes

Node.js `v22.23.5` and Chromium `156.0.8078.79`. Each syntax check, each JavaScript suite, the browser script and both Git checks exited **0**. The CI workflow runs syntax and deterministic suites. The real-browser command uses a local static server and system Chromium. It also checks that the NCSF planning view requests no historical pipe holdout before a user explicitly requests the separate retrospective comparison.

```bash
node --version
for file in v2-integrity.js v2-survey.js v2-network.js v2-geometry.js v2-geometry-view.js \
  v2-engine.js v2-app.js v2-checklist.js v2-checklist-view.js v2-uncertainty.js \
  v2-uncertainty-view.js v2-measurements.js v2-measurements-view.js \
  tests/test-task-05.js tests/check-task-00a-browser.cjs; do
  node --check "$file"
done
node tests/test-v2.js
node tests/test-ncsf-ui.js
node tests/test-task-00a.js
node tests/test-task-00b.js
node tests/test-task-01.js
node tests/test-task-02.js
node tests/test-task-03.js
node tests/test-task-04.js
node tests/test-task-05.js
NODE_PATH=/opt/codex/cua_node/lib/node_modules SUBTERRA_CHROMIUM_PATH=/usr/bin/chromium \
  SUBTERRA_MEASUREMENT_SCREENSHOTS=/workspace/work/task-05-screenshots \
  node tests/check-task-00a-browser.cjs
git diff --exit-code f8ca10a1e3257de024684d7a171ca7fedd1c3750 -- data/
git diff --check
```

### Chromium screenshots

Synthetic A/P and B/P evidence demonstrates the application cycle. [Before correction](images/task-05-recommendation-before.png) · [After reassessment](images/task-05-recommendation-after.png)

## Changed files

| Files | Change |
|---|---|
| `v2-measurements.js`, `v2-measurements-view.js` | Versioned recommendations, count partitions, effort, safe escalation and review panel. |
| `v2-checklist.js`, `v2-checklist-view.js` | Scoped capture, direct-span findings and revisions to uncertainty metadata with original XYZ retained. |
| `v2-engine.js`, `v2-uncertainty.js` | Reuse existing assessments and validate canonical recommendation snapshots on JSON import. |
| `v2-app.js`, `v2.css`, `index.html` | Panel, direct capture links, existing-workflow integration and browser assets. |
| `tests/test-task-05.js`, `tests/check-task-00a-browser.cjs`, `.github/workflows/v2-ci.yml` | Deterministic acceptance tests, Chromium workflow and CI checks. |
| `AGENTS.md`, `README.md`, `docs/` | TASK 04 approval, policy, defect status, operating instructions and two browser screenshots. |

## Remaining limitations

- Exact global counts depend on the scope and completion of the existing TASK 01 search. An incomplete search preserves unassessed alternatives. The documentary case measures reduction only in that modeled set.
- Documentary evidence, geometry and uncertainty may support separate engineering conclusions. Physical continuity, intermediate alignment, appropriate field methods and excavation clearance remain separate determinations.
- No site was surveyed for TASK 05. Field productivity, equipment suitability, actual incremental costs and route-detection performance remain unestablished. Implemented field prerequisites depend on attributable declarations and local authorization.
- An automatic metadata-only revision requires an original directly identified source frame and units. Observations with legacy reconciliations require review of their source records. [Defect register](DEFECT_REGISTER.md)
