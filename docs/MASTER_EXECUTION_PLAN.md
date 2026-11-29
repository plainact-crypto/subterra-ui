# SUBTERRA master execution plan

| Stage | Dependency and authorization | Acceptance gate |
|---|---|---|
| TASK 00 — Baseline audit | Original production at `aaa12227e471b67da6bce75566519b172961d9fb`. Audit accepted. | Reproducible source and deployment baseline, test record, and 22-finding register. |
| TASK 00A — Evidence integrity | TASK 00 audit. Technical Director approved `510f7581146d7311518aa266c35195f91f55db11` following PR #16 and CI. | AT-00A-01 through 19. Preserve original results and document unresolved evidence sources. |
| TASK 00B — Reference frames, survey control and XYZ | Approved TASK 00A. Technical Director authorized TASK 00B only. | AT-00B-01 through 20. Frame and uncertainty validation, physical point identity, archival integrity, and draft review with CI. |
| TASK 01 — Survey acquisition requirements | TASK 00B review and separate authorization. | Agree field scope, capture requirements and traceable acceptance criteria. |
| TASK 02 — Connection candidates | TASK 01 and compatible observations from TASK 00B. | Deterministic candidate checks with explicit ambiguity and unsupported connections. |
| TASK 03 — Geometry and depth definitions | TASK 02 and compatible invert, crown or surface observations. | Test physical geometry and depth reference calculations against independently specified examples. |
| TASK 04 — Uncertainty | TASK 00B uncertainty inputs, TASK 02 candidates, and TASK 03 geometry. | Test propagation with shared control, covariance and unknown inputs against independent reference cases. |
| TASK 05 — Validation protocol | TASK 01 scope and TASKS 02–04 calculation definitions. | Freeze acquisition, ground-truth holdout, metrics and acceptance thresholds before validation. |
| TASK 06 — Data exchange | TASK 00B frame metadata and TASKS 02–04 result schemas. | Round-trip one agreed GIS format, including provenance, coordinate references, uncertainty and unknowns. |
| TASK 07 — Field workflow and persistence | TASK 01 field requirements and TASK 06 required outputs. | Exercise outage, restart, backup, and recovery on representative devices. |
| TASK 08 — Survey control validation | TASK 00B control schema, TASK 05 protocol and qualified operator evidence. | Demonstrate documented control checks and applicable calibration on controlled measurements. |
| TASK 09 — Deployment and operating evidence | TASK 07 workflow and TASK 08 control procedure. | Document equipment, training, safety, costs and operating assumptions with attributable evidence. |
| TASK 10 — Independent evaluation | TASK 05 plan and evidence from TASKS 06–09. | Evaluate the frozen end-to-end workflow against separately held reference measurements and report failures as measured. |
| TASK 11 — Submission and release review | TASK 10 findings and mandatory requirements matrix. | Technical Director approval of the evidence package, permitted scope and release or submission decision. |

Tasks 01–11 are proposed planning entries. Each requires a separate Technical Director authorization and confirmed scope. The internal submission target is 29 December 2026. Operational engineering and TRL 4 approvals are separate decisions. [TASK 00 audit](TASK_00_BASELINE_AUDIT.md)

Track the base, exact check results and unresolved dependencies in the [development status](DEVELOPMENT_STATUS.md), [engineering decisions](ENGINEERING_DECISIONS.md), and [defect register](DEFECT_REGISTER.md).
