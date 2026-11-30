# TASK 06 Independent mathematical validation and benchmarking

**Software gate recommendation: PASS for Technical Director review.** TASK06-v2 passed 53 of 53 independent assertions across 17 fixtures and 68 case-rounds. All four metric guard checks passed. Four reads of actual withheld files were denied under the worker's filesystem policy. Two independent executions produced matching deterministic engineering digests for both benchmark datasets. The existing 152 numbered acceptance checks passed across Node and Chromium. TASK 05 at `0483605b925cc817f139612bf975d7916390f5b1` is the approved, frozen engineering base. Git comparison confirmed the engine, app, legacy checks and all original files under `data/` match that base. [Protocol and version history](../benchmarks/task-06/PROTOCOL.md) · [TASK 05 PR](https://github.com/plainact-crypto/subterra-ui/pull/22)

## Connectivity and comparative baselines

Analytical synthetic results use 15 cases with closed answer sets, including the hidden junction and the intentionally truncated search. All asset-level results below are the same across R0–R3. Opening pairs are additionally scored at their own resolution. Two synthetic wire-contract controls are reported separately.

| Method and unit | TP | FP | FN | Precision | Recall | F1 | Prediction coverage | Abstained cases |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| SUBTERRA, declared asset pairs | 0 | 0 | 18 | null | 0% | 0 | 0% | 15/15 |
| SUBTERRA, declared opening pairs | 0 | 0 | 19 | null | 0% | 0 | 0% | 15/15 |
| Nearest cover, asset pairs | 14 | 6 | 4 | 70.0% | 77.8% | 0.737 | 100% | 0/15 |

- Asset candidate recall was 83.3% in each round, with 25 enumerated unordered asset pairs per round summed across cases. Opening candidate recall was 0% at R0 with no enumerated opening pairs and 84.2% at R1–R3 with 34 opening pairs per round. In R3 the hidden junction contributed two missing references and the limited search missed one. All 15 synthetic cases remained unresolved for SUBTERRA.
- Nearest cover achieved greater recall with six false positives. It missed both true crossing spans, invented three edges in that case, and declared an edge in the disconnected case. It detected the C–D span omitted by SUBTERRA's deliberately limited search.
- In the positive R3 software control, the attributable review logic conditionally preferred one direct opening pair, and the nearest-cover baseline missed that pair. The disputed R3 control abstained with zero feasible matchings. These two synthetic fixtures exercise the production API's field-record contract. Their outcomes are excluded from the analytical performance figures.

## Geometry

Figures are R3 results in metres. Vertical and route signed errors use estimate minus reference. Horizontal error is radial. Endpoint observations match the fixture's already supplied coordinates and compatible depth references. Geometry and baseline comparison use the same endpoint scope and the same available stage evidence. The chord model is sampled at defined reference stations.

| Method and quantity | Samples | MAE | RMSE | Median absolute | p95 absolute | Max absolute |
|---|---:|---:|---:|---:|---:|---:|
| Observed endpoints, horizontal | 4 | 0 | 0 | 0 | 0 | 0 |
| Observed endpoints, vertical | 4 | 0 | 0 | 0 | 0 | 0 |
| Co-located invert depths | 2 | 0 | 0 | 0 | 0 | 0 |
| Compatible plan chord lengths | 2 | 0 | 0 | 0 | 0 | 0 |
| Engine straight scenario and chord baseline, horizontal | 6 | 0.500 | 1.225 | 0 | 2.250 | 3.000 |
| Engine straight scenario and chord baseline, vertical | 6 | 0.083 | 0.204 | 0 | 0.375 | 0.500 |
| Chord baseline used as plan route length | 2 | 1.000 | 1.414 | 1.000 | 1.900 | 2.000 |

On the deviating route the straight assumptions miss the interior point by 3 m horizontally and 0.5 m vertically. The chord baseline underestimates the 10 m route by 2 m. SUBTERRA leaves actual buried route length unresolved. Missing or incompatible depth returns null, including the case where invert depth exists but only an incompatible external crown reference is supplied. [Raw geometry CSV](../benchmarks/task-06/results/geometry.csv)

## Measurement efficiency

The stopping criterion is finite scoped signed invert fall and grade. Both policies start from R1 and use a pool of separately enumerated synthetic observations. The fixed schedule acquires ground measurements first. The adaptive policy follows TASK 05 priority groups and the existing stable ordering within a tie. The counts describe the replay schedule.

| Case | Method | Available | Requested | Acquired | Required to reach result | Outcome |
|---|---|---:|---:|---:|---:|---|
| Straight | Adaptive | 4 | 3 | 3 | 3 | Finite fall and grade |
| Straight | Fixed | 4 | 4 | 4 | 4 | Finite fall and grade |
| Inaccessible invert | Adaptive | 3 | 2 | 2 | null | Unresolved after exhausting actionable pool matches |
| Inaccessible invert | Fixed | 3 | 3 | 3 | null | Unresolved after exhausting pool |

The one matched successful replay required 25% fewer observations. In the inaccessible case neither policy reached the result, so the case contributes no efficiency ratio. The adaptive policy left one ground observation unused because a required invert was inaccessible. Field duration, access costs and productivity are unmeasured. [Acquisition CSV](../benchmarks/task-06/results/acquisition.csv)

## NCSF retrospective and execution times

The original bundle preserves 87 historical manhole locations and a separate holdout of 103 GIS features from source commit `92486ace69b87d134cf9504d250cbafc3a7b72ba`. The synthetic project uses perturbed cover XYZ and synthetic chamber, opening, invert, channel, CCTV and sonde observations. Some cover elevations were interpolated in the existing fixture. The sector NCSF-MH-42 to NCSF-MH-45 was preselected. Original fixture-generation records are unavailable, and author blindness cannot be established. The historical vertical datum is unconfirmed. The GIS reference is historical WGS84 geometry and can be incomplete, inaccurate or outdated. Feature 56 is ArcGIS sanitary sewer gravity main Layer 4, OBJECTID 56, attributed to a 2004 Stantec AutoCAD survey record. The documented GIS length is **85.008 m** after converting feet. SUBTERRA's projected nominal chord and that recorded GIS length represent different quantities. Detection, positional error, buried depth error and route-length accuracy all remain unscored. [Historical reference](../data/validation-reference/NCSF_PIPE56_reference_v1.json)

| Round | Records | Visible assets | Ports | Asset pairs visited | Directed candidates | Matching status | Chord (m) | Network assessment (ms) |
|---|---:|---:|---:|---:|---:|---|---:|---:|
| R0 | 87 | 87 | 0 | 3,741 | 7,482 | Cover scan | 85.026 | 884.1 |
| R1 | 111 | 87 | 6 | 3,741 | 7,498 | Complete, 34 | 83.526 | 986.7 |
| R2 | 115 | 87 | 6 | 3,741 | 7,498 | Complete, 34 | 83.526 | 544.5 |
| R3 | 122 | 87 | 6 | 3,741 | 7,498 | Complete, 34 | 83.526 | 357.7 |

Timing measures one actual network assessment per case-round. Local Node 22.23.5, Linux 6.18.57 x64, Intel Xeon Platinum 8370C and four available logical CPUs. Synthetic case medians by round were 0.407, 0.605, 0.774 and 0.756 ms. Candidate enumeration was complete for the NCSF run. Search completeness refers to the model and observed inventory within the frozen limits. The timing excludes preprocessing, replay, geometry and scoring. [Results JSON](../benchmarks/task-06/results/results.json) · [Connectivity CSV](../benchmarks/task-06/results/connectivity.csv)

## Target and limitation register

| Target or limitation | Disposition |
|---|---|
| 1 m horizontal p95 | Met for four matching analytical endpoints. The straight scenario and chord baseline exceed 1 m across the six sampled positions. Physical route performance remains unestablished. |
| 1 m depth p95 | Met for two compatible analytical invert depths. Physical depth performance remains unestablished. |
| 90% declared connection precision and recall | Recall missed at 0% with 0% coverage. Precision is null. Nearest cover also missed both targets. |
| 25% fewer observations | Met exactly in one synthetic matched replay. Both methods remain unresolved in the restricted case. |
| Determinism | Met in both datasets with equal engineering hashes on isolated replay. Timings vary by execution. |
| Reference and authorship | Analytical validation uses designed answers. The historical demo lacks independent physical ground truth, confirmed vertical datum and fixture-generation provenance. |
| Hidden paths and bounded search | Hidden junctions, incompatible points and incomplete searches can reduce candidate recall or require abstention. A matching candidate does not establish a detection. |
| Earlier evaluation failure | TASK06-v1 failed three frozen expectations. v2 records the corrected total-marginal inputs and the independently derived empty-set expectation. The v1 findings remain available. |

[Retained TASK06-v1 failures](../benchmarks/task-06/results/v1-failures.json) · [Version history](../benchmarks/task-06/PROTOCOL.md)

## Reproduction and review

Run in the repository with Node.js 22. The two phases support a separate reference custodian. Retain the frozen assessment and seal before allowing scoring access to reference files. The sealed files are generated outputs and are included in the CI artifact, along with JSON and CSV results. The checked-in results document one local run.

```bash
node benchmarks/task-06/run.cjs --out /tmp/subterra-task-06 --freeze
node benchmarks/task-06/run.cjs --out /tmp/subterra-task-06 --score
node benchmarks/task-06/run.cjs --protocol benchmarks/task-06/protocol-v1.json --out /tmp/subterra-task-06-v1
git diff --exit-code 0483605b925cc817f139612bf975d7916390f5b1 -- data/ 'v2-*' index.html tests/
```

The v1 command intentionally exits 1 and retains the failure results. The existing GitHub Actions workflow runs the legacy tests, v2 assessment and scoring, and the existing real-browser regression. The separately specified observation and reference schemas are available for independently sourced published datasets. Technical Director review is the next gate. [Dataset contract](../benchmarks/task-06/DATA_FORMAT.md)

Engineering performance acceptance remains open.
