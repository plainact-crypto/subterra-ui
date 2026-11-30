# TASK 07 Independent real-world dataset validation and TRL 4 evidence

**Recommendation for Technical Director review.** Accept the published-data adapter and the reproducible, positive-only municipal GIS comparison as validation evidence. Competition material can describe the deterministic prototype, analytical checks and source limitations. Physical detection performance, field productivity, operational use and TRL 4 remain unestablished. The current evidence does not support a detection or TRL 4 competition claim.

The Director approved TASK 06 at `69bbedd4b5d7186270fd8a2b4840f3fb466bca65` within its analytical framework scope. TASK06-v2's main analytical cohort had **0% declared-connection recall and 0% prediction coverage**. Its declared precision was undefined. The stored TASK 06 artifacts and protocols are unchanged and both engineering digests reproduce with the revised adapter. [TASK 06 approval base](https://github.com/plainact-crypto/subterra-ui/pull/23) · [TASK 06 report](TASK_06_INDEPENDENT_VALIDATION.md)

## Source qualification

Original responses were downloaded on 30 November 2026. The manifest records their URLs, response sizes, SHA-256 hashes and any API-level access messages. Public municipal responses were analysed locally. This package retains aggregate results, protocol and hashes. The ArcGIS items provide no redistribution license. [Source manifest](../benchmarks/task-07/source-manifest.json)

| Candidate and publication | Access, rights and provenance | Coordinate and measurement qualification | Identity, reference and disposition |
|---|---|---|---|
| University of Twente / Ramon ter Huurne, *Ground Penetrating Radar dataset with ground-truth data of utility surveying activities*, 4TU.ResearchData v1, 5 September 2023 | CC0 1.0. Downloaded and verified the publisher checksums for README, codebook, 125-row metadata CSV and site 07. The metadata mentions sewer in 31 of 125 activities. Site 07 supplies 29 SEG-Y radargrams, four survey maps and four trial-trench images. | README identifies a 500 MHz GPR, GNSS SP80 receiver, 0.02 m trace spacing, 512 samples per trace and a 50 ns window. It does not identify a transferable horizontal CRS or vertical datum for the traces and trench images. The checked site 07 files describe survey paths and trench-relative metre distances/depths. These do not identify compatible cover XYZ, pipe-invert XYZ, an invert vs crown reference or published per-observation precision. | Activity IDs and trace paths are available. Trench observations are independent physical observations for the GPR study. No linked manhole, opening or pipe-span identities, closed network, or transferable trench-to-SUBTERRA point reference were established. No SUBTERRA position, depth, topology or R3 continuity score. [DOI and files](https://doi.org/10.4121/96303227-5886-41c9-8607-70fdd2cfe7c1.v1) |
| Municipal ArcGIS *Sanitary Sewer Manholes – Main Layer* and paired *Sanitary Sewer Lines – Main Layer* | Public item owner `csteinert`. The manhole subset names local asset owners including O'Hara Township, Alcosan and Shaler Township. Engineering authorship and acquisition lineage are unspecified. Downloaded all **2,557** manhole rows and all **2,565** pipe rows from the service. Both items have empty license/credit fields. | EPSG:2272 (NAD83 / Pennsylvania South, US survey feet) plan geometry. The manhole layer reports `hasZ: false`. The full projection has top elevations on 2,499 rows and an invert-elevation scalar on 2,378. They lack documented vertical datum, units for the elevation attributes, physical XYZ point ties or sufficient provenance. GPS, survey and visit date fields are all null in this export. The five `IN_PIPE*_POS` fields are all empty. Each of the three legacy `POS_INL*` fields has one populated record, without a documented bearing convention, opening linkage or reference. | `STRUCT_ID` joins explicit `MH_ID_US` / `MH_ID_DS` line endpoints on part of the dataset. No complete pipe-to-opening crosswalk. The paired line list shares the GIS publisher, so independence from manhole compilation or conflation is unestablished. Admitted only as a published historical GIS positive-link reference. [Manholes](https://www.arcgis.com/home/item.html?id=7cd5d90e2c5f4fa383d3f300a8c50e5b) · [Lines](https://www.arcgis.com/home/item.html?id=b1944a4356e54aada81ee97be937be34) |
| 3 Rivers Wet Weather Rainways API and Sewer Atlas, Allegheny County | Downloaded public API docs, ArcGIS item and web-map metadata, and Atlas access and editing docs. The Atlas download page presented a login and the actual structure and pipe endpoints returned ArcGIS code 499 `Token Required`. A linked resource returned ArcGIS 403. The accessible public gauge layer describes rainfall geometry. The combined infrastructure data is available to contributing entities and to others on request. | Atlas docs describe consolidation of ALCOSAN and municipal records, plus editing that preserves model topology. Per-record methods, numerics, CRS/units, vertical datum and physical point definitions could not be verified from the restricted sewer records. The Rainways Sub-Surface API documentation describes planned soils/geology endpoints. | A public web-map definition identifies the pipe and structure services, but no qualifying sewer observation/answer bytes, identity crosswalk or redistribution rights were obtained. The Atlas composite, if obtained, would still need a lineage and independence check. [Rainways API](https://3rww.github.io/api-docs/) · [Atlas access](https://mds.3riverswetweather.org/atlas/docs/services_and_downloads/) · [Atlas QA/QC](https://mds.3riverswetweather.org/atlas/docs/editing_process/) |

## Municipal published-data evaluation

The v1 scope was fixed before reading pipe answers and returned zero eligible explicit links. In the documented v2 revision the whole eligible observation pool was used, with the published sanitary code and label accepted for line rows. Incomplete endpoint identities preclude treating unlisted links as disconnected. The v2 observation artifact was sealed before the revised answer was produced. The isolated TASK 06 worker was denied reference access and reproduced its engineering digest. Neither the worker nor nearest-neighbour baseline received the pipe endpoint list. [Protocol and revisions](../benchmarks/task-07/PROTOCOL.md) · [Retained v1 result](../benchmarks/task-07/municipal-v1-results.json)

- Manholes yielded **2,361** eligible plan positions after excluding **11** blank identifiers and **185** non-`S` records. All 2,361 are historical plan records. None qualify as surveyed cover XYZ.
- Pipe rows yielded **145** positive within-scope matched asset pairs after **1,831** exclusions for sewer code/label, **539** exclusions for missing endpoints among sanitary-coded/labeled records, and **50** for links outside the eligible scope. Of all line rows, **1,820** had a blank sewer type. There were zero matched self-links or parallel pairs under the frozen rules.
- R0–R3 returned the same connectivity outcome. There were no eligible new opening, geometry or continuity observations to release. The staged replay tests data readiness and abstention without representing a field acquisition sequence.

| Measure, in each round | SUBTERRA declared | Nearest plan neighbour |
|---|---:|---:|
| Candidate asset pairs | 0 | null |
| Connection outputs | 0 | 1,640 assumptions |
| Matched explicit reference links | 0 / 145 | 90 / 145 |
| Reference links missed | 145 | 55 |
| Positive-list recall | 0% | 62.1% |
| Unassessed assumptions | 0 | 1,550 |
| False positives / precision / F1 | null | null |
| Case-level connection coverage | 0% (1 abstention) | 100% (1 evaluated scope) |

SUBTERRA's candidate recall is 0/145 because the XYZ survey gate closed before enumeration. The nearest assumption is ranked from the same native grid input, limited to the historical XY that the baseline can consume. The engine's observation and reference requirements are part of this comparison. Neither the positive-list recall nor the 1,550 unassessed assumptions establishes physical recall or precision. No opening-level score has a joinable reference. No horizontal positional score has matched independent physical anchors. No vertical or burial-depth score has a compatible frame and physical reference. No acquisition-efficiency score has a qualified new observation pool. No field accuracy target is scored. [Aggregate JSON and CSV](../benchmarks/task-07/results/)

## Zero-coverage diagnosis and angular ranking

The frozen network engine generates physical opening candidates when compatible surveyed anchors and inventories exist. It keeps candidate geometry, roles, signed invert fall, attributes, matching feasibility and observed continuity distinct. Nominal bearing, grade, attribute agreement and feasible matching never create the attributable, reviewed direct-span requirement needed by the TASK 05 conditional preference. Simulation provenance excludes field documentary qualification. The benchmark additionally requires candidate generation and matching to be complete before counting conditional declarations. Even complete candidate enumeration therefore can coexist with zero declaration coverage. The municipal run also fails the earlier XYZ survey gate.

The preregistered exploratory policy compares local center-to-axis outward residuals for alternative candidates that share a physical port and comparable anchors. It records the existing roles, fall, material and diameter alongside the comparison without using them as weights or hard constraints. The engine's structural and documentary constraints are respected. Ties, missing anchor definitions, incomplete searches and uncertain intermediate assets remain explicit. The policy never writes a declaration to the engine. No published source yielded matched qualifying opening axes and a closed opening reference, so published angular performance is null.

Five synthetic controls verified 35 expected outputs. The one missing-anchor fixture encoding error and the three resulting v1 failed assertions are retained. The v2 fixture correction leaves the policy and expected outputs fixed.

| R3 synthetic control | At nominated port A | Reference result |
|---|---|---|
| Straight span with a closer offset distractor | Unique leader A–B, residuals 0° and 31° | A–B agrees |
| Curved span with local departure toward the distractor | Unique leader A–C, residuals 31° and 0° | A–C disagrees |
| Two equal bearings | Tied at 0° | No unique leader |
| Missing remote opening center | Retains unscored alternative | No unique leader |
| Truncated search | Matching scope incomplete | No unique leader |

Ranked agreement was **1/2** where the policy produced a leader, with **2/10** coverage across observed ports with positive reference links. There were 15 observed ports in total and eight positive-reference abstentions. The original engine declared no connections in the five controls. The nearest-cover baseline recovered **0/5** true asset pairs and produced ten false positives in these closed synthetic cases. The curved control shows how a correct measurement can rank the wrong whole-span candidate. The policy has software evidence and a known failure mode. These limited results do not justify a production inference change. [Angular controls and retained v1 failures](../benchmarks/task-07/results/angle-controls.json) · [v1 assertions](../benchmarks/task-07/angle-v1-failures.json)

## TRL 4 evidence matrix

| Capability | Established evidence | Still unestablished |
|---|---|---|
| Deterministic reconstruction software | Approved TASK 01–05 engines, TASK 06 analytical assertions, browser flows and repeated engineering digests. | Validated use on a controlled physical sewer network with measured inputs and independent reference observations. |
| Provenance, missingness and withheld data | Adapter regression verifies supplied precision, method and date are preserved, unknowns stay unknown, frame/reference errors are quarantined, and GIS-only records never become survey XYZ. Reference isolation and sealed replay passed. | End-to-end ingestion of a qualifying field dataset with documented custody, benchmark and independently known connections. |
| Topology and geometry performance | Synthetic analytical cases, explicit GIS positive-list overlap and a measured-angle software experiment with a retained counterexample. | Verified asset and opening connectivity precision/recall/coverage, hidden alignment, comparable positional error and physical depth error. |
| Instrument-assisted evidence | Twente independently trench-checked raw GPR data exists. The engine handles qualified source-linked trace records in software. | Integration with matched manhole/opening geometry and like pipe reference, integrated sensor/software validation, and detection accuracy. |
| Measurement efficiency | TASK 06 met the 25% observation-count target in one synthetic replay. TASK 07 identified the missing acquisition data. | Field observation count reduction, person-time, access, costs and productivity. |

Controlled documented physical validation remains necessary for a TRL 4 claim about the integrated sewer reconstruction capability. Newly commissioned testing or equipment purchases were outside this work. The next decision is Technical Director review of the available evidence and any claims made in competition material.

## Reproduction

Run from the repository root with Node.js 22, Python 3 and curl. The live services are mutable. The download helper verifies the recorded SHA-256 for every raw response and stops if the current bytes differ. Use the recorded snapshots for exact reproduction. Frozen municipal files contain provider data and stay in the local output directory. Only aggregate results are included here. [Published input contract](../benchmarks/task-07/INPUT_CONTRACT.md)

```bash
raw=/tmp/subterra-task07-source-snapshot
out=/tmp/subterra-task07-published-run
python3 benchmarks/task-07/municipal.py download --scope observations --out "$raw"
python3 benchmarks/task-07/municipal.py observe --version 2 --input "$raw/manhole-all" --count "$raw/manhole-count" --out "$out"
python3 benchmarks/task-07/municipal.py download --scope reference --out "$raw"
python3 benchmarks/task-07/municipal.py reference --version 2 --pages "$raw/pipe-rows-0" "$raw/pipe-rows-2000" --count "$raw/pipe-count" --out "$out"
node benchmarks/task-06/run.cjs --protocol "$out/protocol.json" --out "$out" --freeze
node benchmarks/task-06/run.cjs --protocol "$out/protocol.json" --out "$out" --score

node benchmarks/task-07/test-adapter.cjs
node benchmarks/task-06/run.cjs --out /tmp/subterra-task06-replay
node benchmarks/task-07/check-task06-replay.cjs /tmp/subterra-task06-replay/results.json
node benchmarks/task-06/run.cjs --protocol benchmarks/task-07/protocol-angle-v2.json --out /tmp/subterra-task07-angular
```
