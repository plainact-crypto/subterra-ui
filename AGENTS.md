# SUBTERRA engineering workspace

Read the [master plan](docs/MASTER_EXECUTION_PLAN.md), [decision register](docs/ENGINEERING_DECISIONS.md), [defect register](docs/DEFECT_REGISTER.md), and [development status](docs/DEVELOPMENT_STATUS.md) before changing engineering behavior.

- Tasks 00A, 00B and 01–05 are approved within their software scopes. TASK 05 is pinned at `0483605b925cc817f139612bf975d7916390f5b1`. Core engineering feature development is frozen. TASK 06 is approved at `69bbedd4b5d7186270fd8a2b4840f3fb466bca65` within its analytical framework scope. TASK 07 evidence is approved at `6c916c93affa0337a43f0ae4927e3ad4f853e9d5`. TASK 07 deterministic implementation is accepted at `455b4d323df67399c06fee1b440fa098e1591f22`. TASK 08 authorizes engineering interchange, CAD, reporting and offline operation. Preserve the approved engines, benchmarks and archived evidence. Later tasks require Technical Director authorization.
- Keep calculations deterministic and software-first. Start with Total Station XYZ of visible assets. Preserve unknown buried geometry and distinguish source class, calculation status, review, and user acceptance.
- Protect historical inputs and original legacy results. Historical comparisons cannot feed initial reconstruction. Synthetic evidence and retrospective comparisons cannot establish field performance or TRL.
- Work on the dedicated development branch. Run the commands in CI and record actual results. Production branch changes and deployment need explicit approval.
