# SUBTERRA — TASK 09 Final Economic Decision (Rev.04)
## GNSS-first walking survey and staged reverse engineering
30 November 2026 | Final planning baseline and conditional economic targets; prospective deployment, not measured performance.

### Scope and deployment decision
The current submission implements sanitary gravity sewer inference. Other utilities are a funded post-award extension, not current detection capabilities. Professional users may supply attributable existing survey records or measurements using the accepted coordinate, physical-reference and uncertainty contracts. The software is device-neutral; native GNSS Bluetooth integration and mobile field deployment have not been demonstrated. No hardware purchase or new survey is authorized before submission.

1. Primary walking inventory: GNSS rover, tablet, qualified crew, surface access and site safety clearance. Use appropriate survey controls and record actual fix status, datum, measurement uncertainty and method. Existing compatible observations may replace repeated capture.
2. Targeted detail: acquire only the discriminating invert, opening centre, independent axis, section, chamber or other evidence required. GNSS surveys exposed surface control; it cannot directly measure a concealed invert. Transfer elevations using a compatible local level or surveyed reference and measured offsets from a safe position. Preserve unknowns.
3. Precision escalation: use a hired or existing Total Station or appropriate levelling equipment only where geometry or uncertainty blocks the decision and a safe measurement can resolve it. Do not assume a more precise surface observation resolves an unknown buried route.
4. Targeted detection: CCTV, sonde, EM, GPR or exposure where suitable, independently authorized and necessary. A mathematical inference is not clearance to excavate. Use site-specific safety and explosive hazard procedures; no confined-space entry by default.
5. Recompute deterministically, preserve alternatives and evidence, and export attributed GIS/CAD results. The user controls project criteria. No fabricated bounds, probabilities or direct verification.

### Reference equipment and resilience
Emlid Reach RS3 is an illustrative base-capable GNSS rover at USD 2,999, plus USD 300 accessory allowance; not a supplier quote for Syria. An alternative RX2 rover costs USD 2,399 and depends on internet-delivered NTRIP corrections. A suitable shared base or correction service is required for RTK; availability in Syria is unverified. RS3 can use compatible local radio corrections without internet, subject to authorization, surveyed base control and suitable coverage. Budget a second receiver and accessories if no shared base is available. Standalone or float solutions are not automatically eligible for precision-dependent decisions. Offline SUBTERRA operation does not guarantee offline RTK corrections.
- https://store.emlid.com/products/reach-rs3
- https://store.emlid.com/products/reachrx2/
- https://docs.emlid.com/reachrs3/rtk-quickstart/rtk-setups/
- https://docs.emlid.com/reachrx2/quickstart/ntrip-workflow/
- https://www.innocentive.com/challenges/detecting-hidden-underground-utilities-for-safer-rehabilitation-in-syria/

### Economic model (USD, undiscounted)
Retain Rev.02 comparator: 60 planned corridor-km/year, five-year life, 0.5 km/day incumbent primary survey, USD 20,000 locator and USD 3,300 shared kit. Planning inputs: 8 km/day walking inventory (owner target), 20% supplemental manual coverage at 0.8 km/day, 5% hired Total Station at USD 250/km, 20% targeted specialist detection at USD 350/km. These rates and shares are unquoted illustrative assumptions; shares may overlap. Annual GNSS correction/data/service allowance USD 600. Crew costs and common QA allowance retained from Rev.02. Compare equivalent final coverage and safety; equivalent service has not been demonstrated. One primary walking crew performs capture during its inventory day; additional office work, where necessary, must be costed. No local procurement, tax, import, mobilization or exceptional site-security quote is available.

| Metric | EM | GNSS-first (one rover, shared corrections) |
|---|---:|---:|
| CAPEX | 23,300 | 6,599 |
| Primary field crew-days/year | 120 | 7.5 |
| Supplemental manual crew-days/year | 0 | 15 |
| Cash annual OPEX | 24,500 | 18,225 |
| Annual economic cost | 29,160 | 19,544.80 |
| USD/planned km | 486 | 325.75 |
| Five-year lifecycle cost | 145,800 | 97,724 |
| Modelled lifecycle saving | — | 32.97% |

A separate base increases CAPEX by USD 3,299 to USD 9,898; retaining all annual allowances yields USD 336.74/km (30.71% saving). At 4 km/day and otherwise unchanged inputs, cost is USD 344.50/km. At 2 km/day it is USD 382.00/km. Break-even specialist share is 65.79% with other base-case inputs fixed. None of these is a measured saving or a field productivity result. The 8 km/day target applies to preliminary surface inventory, not completed verified detection. At 100 m spacing it covers about 80 intervals per day, six gross minutes each including walking; full detailed safe inspection in damaged corridors may take much longer.

### Future cross-utility inverse constraints
Use a common referenced 3D evidence ledger and shared swept-volume geometry. Future modules for water, power and telecom have their own utility-specific route and operating models; no gravity rule transfers indiscriminately. Declared code clearance, cover, chamber types, conduit matrices, utility crossings, parallel routing, verified structure envelopes and installation constraints can narrow joint candidate domains. Cross-utility evidence may reduce uncertainty but no performance gain is demonstrated. A code violation alone is not proof of physical impossibility in legacy networks. Physical exclusions require independently established occupancy and bounds across the admitted route family; unknown or contradictory data remain unresolved. Apply local code, documented exceptions and applicable asset era; do not invent universal clearance distances. Joint inferences must not circularly validate one another. Future extension is conditional on funding, requirements and independent verification.

### Final sensitivity decision — conditional savings exceeding 50%
The incumbent comparison remains USD 145,800 over five years for 300 planned corridor-km. The primary GNSS walking inventory is assumed to achieve 8 km/day. Hold CAPEX at USD 6,599 (one rover with shared corrections), supplemental manual productivity at 0.8 km/day and cost at USD 150/crew-day, hired Total Station coverage at 5% and USD 250/km, specialist detection at USD 350/km, and all other Rev.03 inputs fixed. Retain the USD 7,500 annual independent QA and verification allowance and existing safety provisions. No safety-critical verification is waived; its actual scope and cost must be sufficient for equivalent service. The following target scenarios are not measured results, and the percentages are hypothetical service shares, not demonstrated detection rates.

| Scenario | Supplemental manual coverage | Specialist detection coverage | Annual OPEX (USD) | Five-year cost (USD) | USD/planned km | Lifecycle saving |
|---|---:|---:|---:|---:|---:|---:|
| Planning baseline | 20% | 20% | 18,225.00 | 97,724.00 | 325.75 | 32.97% |
| Approximately half-cost target | 4% | 5% | 13,275.00 | 72,974.00 | 243.25 | 49.95% |
| More-than-half saving target | 4% | 3% | 12,855.00 | 70,874.00 | 236.25 | 51.39% |

Formula: five-year cost = 97,724 + 5 × 60 × [(manual share − 0.20) × 150 / 0.8 + (specialist share − 0.20) × 350]. Shares may overlap. At 4% manual coverage, the specialist share must be below approximately 4.93% to exceed 50% modeled lifecycle savings. These targets presume sufficient attributable existing data, effective engineering inference, safe access, suitable GNSS control and equivalent verified coverage. Additional acquisition, review, mobilization, safety or specialist work required to meet the service standard must be charged, even if the saving falls below target. The comparison is undiscounted, with five-year service life and no residual value assumed. The reference rates remain unquoted planning assumptions except the identified published device prices and competition baseline. The Rev.03 workbook retains the adjustable baseline model; the target sensitivity calculation above supplements it.

### Competition-facing claim (approved wording for draft submission)
SUBTERRA proposes a GNSS-first, software-led reverse-engineering workflow that prioritizes existing engineering information and low-cost field observations before commissioning targeted specialist detection. The illustrative five-year economic model estimates a 33% lifecycle cost reduction against the challenge's electromagnetic-locator baseline. Under favorable but unverified operating conditions, savings could exceed 50% if reliable existing information, deterministic inference and focused follow-up reduce supplemental manual surveying to approximately 4% of corridor length and specialist detection to approximately 3%, while maintaining equivalent verified coverage, accuracy and safety. These figures are prospective scenario estimates, not measured field performance. The proposed pilot will test the actual acquisition productivity, follow-up shares, verification requirements and cost per successfully verified corridor-kilometre. The initial implementation is limited to gravity sewer reconstruction; cross-utility expansion is a future funded development path, not a current capability or a source of quantified savings.

### Final gate decision
TASK 09 is accepted and closed for theoretical economic feasibility and planning only. The base case remains the Rev.03 GNSS-first estimate; the >50% case is a conditional stretch target, not the base case or a guaranteed benefit. The 90% engineering precision/recall targets, independent field performance, equivalent verified service, actual productivity, procurement costs and TRL 4 remain open. No new hardware integration, code changes, equipment purchase or field survey are authorized. TASK 10 may proceed using this planning basis. Preserve this decision and the existing master plan for the final repository handoff. Final submission wording remains subject to the project owner's approval.
