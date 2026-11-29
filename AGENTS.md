# SUBTERRA engineering workspace

Read the [master plan](docs/MASTER_EXECUTION_PLAN.md), [decision register](docs/ENGINEERING_DECISIONS.md), [defect register](docs/DEFECT_REGISTER.md), and [development status](docs/DEVELOPMENT_STATUS.md) before changing engineering behavior.

- Task 00A is limited to evidence integrity, provenance, and reproducibility. Later tasks require Technical Director authorization.
- Keep calculations deterministic and software-first. Start with Total Station XYZ of visible assets. Preserve unknown buried geometry and distinguish source class, calculation status, review, and user acceptance.
- Protect historical inputs and original legacy results. Historical comparisons cannot feed initial reconstruction. Synthetic evidence and retrospective comparisons cannot establish field performance or TRL.
- Work on the dedicated development branch. Run the commands in CI and record actual results. Production branch changes and deployment need explicit approval.
