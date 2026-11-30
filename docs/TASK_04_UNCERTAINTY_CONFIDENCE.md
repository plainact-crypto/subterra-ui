# SUBTERRA TASK 04 engineering completion report

**Recommendation — PASS for the deterministic uncertainty and confidence software scope, subject to Technical Director review.** The branch `task-04-uncertainty-confidence` starts from approved TASK 03 commit `93e576916c748db9be0bcbe1f16098fcfef90148` and is stacked on `task-03-adaptive-checklist`.

## Separate outputs

1. **Evidence Coverage Index** reports how much applicable engineering evidence was acquired.
2. **Engineering connectivity support** describes the evidence, modeled feasibility, conflicts and competing hypotheses. It assigns no probability to any connection.
3. **Quantitative measurement uncertainty** describes uncertainty in observed or explicitly conditional quantities. It keeps actual hidden-route uncertainty unestablished.

The structured result is `subterra-uncertainty/1`. It contains the candidate, frame, geometry reference and scenario, raw uncertainty and declared assumptions, diagnostics, coverage slots, connectivity dimensions, measurement and scenario covariance and standard uncertainties, and model limitations. The separate `subterra-uncertainty-snapshot/1` freezes canonical inputs, policy, full output, series linkage and hashes. Import validates the hashes and recalculates the same result. Earlier rubric values and survey, network and geometry snapshots retain their own versions and hashes. All prior source datasets retain their original bytes.

## Coverage rubric

`subterra-engineering-coverage/1` uses `C = 100 × Σ(wᵢ × cᵢ) / Σwᵢ` over applicable requirements. Each `cᵢ` is the fraction of satisfied physical or documentary slots for that requirement. A slot can earn credit once even where several eligible observations support it. Each requirement records its weight, applicability, reason, source IDs, missing slots and contribution. Weights are engineering policy. Higher weights emphasize endpoint reference and connectivity evidence because those directly determine the candidate’s engineering interpretation.

| Requirement | Weight | Satisfaction and applicability |
|---|---:|---|
| Coordinate reference frame | 8 | One declared primary frame with supported coordinates and vertical reference. |
| Traceable survey control | 10 | Compatible observation with instrument, declared observer, session and evidence reference. A local benchmark must be documented. |
| Visible endpoint covers | 14 | One compatible Total Station cover XYZ slot per endpoint. |
| Visible opening inventory | 10 | One declared complete inventory with attributable visible-opening records per endpoint. |
| Selected physical endpoint ports | 8 | One registered physical port per endpoint. This requirement remains outstanding for an asset-only hypothesis. |
| Opening centre XYZ | 10 | One compatible uniquely resolved opening centre per physical port. |
| Internal invert XYZ | 16 | One compatible uniquely resolved internal invert per physical port. |
| Outward opening direction | 8 | One compatible, non-coincident axis and opening-centre pair per physical port. |
| Ground surface at the invert | 8 | One compatible direct co-located sample or explicitly documented local cover-ground tie per invert. Interpolated terrain retains its conditional status. |
| Endpoint continuity record | 16 | One scoped attributable, effectively reviewed document for the physical port pair, with the applicable documentary conflict checks. |
| Scoped trace review | 10 | Applies where attributed trace was submitted, including scoped quarantine. Requires two distinct, consistent, effectively reviewed trace points in one attributable acquisition and no unresolved trace conflict. |

For asset-only candidates the four point-based port rows and continuity row are excluded by the engineering scope rule. The PORT_SCOPE row remains in the denominator. Trace review is excluded for candidates with no attributed trace submission. Operator dispositions have no authority to remove a requirement. Unknown, inaccessible, quarantined, unsupported and conflicting observations cannot fill a slot. Descriptive notes and repeated measurements introduce no additional credit. Corrections and effective revocations recalculate the current result. A decision for a simulated project is explicitly a simulation evidence context.

Exact completeness requires every applicable slot to be satisfied. Otherwise the display is truncated to one decimal and capped at 99.9. Acquisition round is an optional label. It supplies no weight or cap. Complete coverage represents the declared evidence scope and supplies neither physical verification nor excavation clearance.

## Connectivity and ambiguity

The assessment uses TASK 01 directed candidates and unordered physical-edge evidence. It reports unresolved, geometrically consistent, supported by attributable trace, documented endpoint continuity, documented direct span or conflicting evidence. Search completeness is separate. Task 01 feasibility and counts describe only the modeled matching problem. Counts carry no statistical interpretation.

At each physical port, the outward alignment comparison is the shortest circular absolute difference between its measured outward bearing and the candidate’s outward chord bearing. At the second port use the reciprocal bearing. For two hypotheses, compare their angular residuals only at a shared port with the same cited axis measurements. A smaller angular residual shows closer agreement with the observed axis. The result supplies no composite score or selection. Material, diameter, invert geometry, trace, documents and matching constraints are separate dimensions. Capacity-free asset hypotheses remain incomparable with physical-port hypotheses. Alternatives excluded under the modeled constraints remain identified as conditional exclusions. Incomplete search leaves potential alternatives unassessed. Physical verification, hydraulic direction, and intermediate alignment retain independent statuses.

## Uncertainty inputs and validation

The input contract reuses TASK 00B physical XYZ, frame, provenance and uncertainty records. Use the same observation ID for every occurrence of a measured quantity. Each supported explicitly vertical section dimension is identified separately by its invert and measurement kind. Inputs in metres and covariance in square metres refer to the declared frame and physical definition.

- **Marginals are total uncertainties.** A reported XYZ covariance and compatible scalars must satisfy `σradial² = ΣEE + ΣNN` and `σZ² = ΣZZ`. Inconsistency stops propagation for that observation. Task 00B quarantine remains effective. Accepted near-symmetric values are symmetrized for calculation while raw input remains preserved.
- **Isotropy is explicit.** Under documented horizontal isotropy `σE = σN = σradial / sqrt(2)` and `Cov(E,N)=0`. Without it the report can show the reported radial standard uncertainty without inferring component standard uncertainties or a region. A separate declaration controls horizontal/vertical independence when covariance is unavailable.
- **Cross blocks, residual independence and shared components.** A referenced block supplies the total cross-observation covariance and may be partial. Null block terms remain unknown. Absent blocks require a documented independence assumption for residual errors. Matching group IDs without an explicit cross block or documented common component keep the correlation unresolved, even under the general residual-independence declaration.
- **Documented shared components.** A common component of standard uncertainty `uₛ` and sensitivities `gᵢ,ₛ` contributes `uₛ² gᵢ,ₛ gⱼ,ₛᵀ`. This contribution is already included in the marginal totals. For documented independent residuals it supplies the cross term between the members. Validate residual covariance by subtracting documented shared terms from the total model.
- **Joint validation.** Evaluate finite values, symmetry, scalar consistency and positive semidefiniteness of specified marginal, cross, and residual components and the assembled covariance used by each Jacobian. Positive semidefiniteness checks use diagonal scaling and pivoted elimination with relative tolerance `1e-10`. Scalar agreement uses relative tolerance `1e-8`. Zero variance can carry only zero covariance. The ancillary tolerance handles floating-point round-off and is not a survey tolerance.
- **Dimension uncertainty.** A section entry supplies a documented standard uncertainty for its measured vertical internal diameter or wall offset. TASK 04 accepts direct XYZ observation cross blocks. Section–observation or section–section links require declared independent residuals in this prototype, otherwise the joint contribution remains unresolved.
- **Contradictory point scopes.** Unsuperseded conflicting TASK 03 point records remain visible. Propagation abstains where an unresolved contradiction affects a measured input. A documented correction can select the eligible revised record without rewriting history.

In the prototype UI, enter written references for the assumptions and an optional advanced JSON object. Example observation IDs must be replaced with the IDs used in the project. Cross-block rows represent the axes of observation `a`, columns the axes of observation `b`, in E/N/Z order. A block is stored in canonical ID order with transposition when needed.

```json
{
  "crossBlocks": [
    {
      "a": "invert-A",
      "b": "invert-B",
      "unit": "m²",
      "reference": "Document reference for total cross covariance",
      "matrix": [[null, null, null], [null, null, null], [null, null, 0.008]]
    }
  ],
  "sectionDimensions": [
    {"invertId": "invert-A", "kind": "DIAMETER", "standardM": 0.01, "reference": "Dimension uncertainty record"}
  ]
}
```

Example alternative common component with documented independent residuals and no explicit block for the same pair.

```json
{
  "sharedComponents": [
    {
      "id": "vertical-tie",
      "reference": "Survey control error model and applicable setup",
      "standardM": 0.05,
      "members": [
        {"observationId": "invert-A", "gain": [0, 0, 1]},
        {"observationId": "invert-B", "gain": [0, 0, 1]}
      ]
    }
  ],
  "discrepancy": {"horizontalAllowanceM": 0.3, "verticalAllowanceM": 0.1, "reference": "Engineering sensitivity scenario"}
}
```

## Propagation and decision limits

Use first-order `Σy = J Σx Jᵀ`. Add derivatives of repeated observation variables before evaluating the covariance. Use original, unrounded geometry values. For scalar outputs `u_c = sqrt(Var(y))` and `U = k u_c`. The default `k=2` gives an expanded interval without assigned scalar probability. An exact probability would require an independently justified distribution and model. This implementation uses TN 1297 Appendix A and section 6 as methodological references and claims no formal standards certification. [NIST law of propagation of uncertainty](https://www.nist.gov/pml/nist-technical-note-1297/nist-tn-1297-appendix-law-propagation-uncertainty) · [NIST expanded uncertainty](https://www.nist.gov/pml/nist-technical-note-1297/nist-tn-1297-6-expanded-uncertainty)

| Output | Formula and analytical sensitivities |
|---|---|
| Endpoint vector difference | `d = B − A`, with `J = [−I, I]` for the supported coordinates. |
| Plan chord | `L = hypot(dE,dN)`, with derivatives `(dE/L, dN/L)` on the difference vector. |
| Spatial chord | `D = hypot(dE,dN,dZ)`, with derivatives `(dE/D, dN/D, dZ/D)`. The two Z coordinates must describe the same physical reference. |
| Bearing clockwise from the declared north | `atan2(dE,dN)` with derivatives `(dN/L², −dE/L²)` in radians, multiplied by `180/π` for degrees. Expanded intervals are shown on a local unwrapped angular scale. |
| Invert fall | `F = Z_A − Z_B`, with vertical Jacobian `(+1, −1)`. The variance is `Var(Z_A)+Var(Z_B)−2Cov(Z_A,Z_B)`. |
| Signed invert gradient | `S = 100F/L`, using the invert plan chord. Sensitivities in `(dE,dN,F)` are `(−100F dE/L³, −100F dN/L³, 100/L)`. |
| Circular-section levels | `Z_crown = Z_invert + D_v` and `Z_centre = Z_invert + D_v/2`, with sensitivities `(1,1)` and `(1,1/2)`. External crown adds a documented vertical wall offset with sensitivity `+1`. |
| Co-located depths | `Z_ground − Z_pipe` combines the surface variable with the negative of the observed or derived physical reference's sensitivities. The supported depth propagation uses one uniquely referenced co-located measurement or a documented cover tie. |
| Straight profile positions | `P(t) = (1−t)A + tB`. At fixed fractions 0, 0.25, 0.5, 0.75 and 1 the Jacobian is `[(1−t)I, tI]`. With joint endpoint covariance `ΣP=(1−t)²ΣA+t²ΣB+t(1−t)(ΣAB+ΣABᵀ)`. Derived endpoint levels use their own section sensitivities. |

For nonlinear chords, bearing and gradient, numerical degeneracy at a chord of `1e-9 m` or shorter precludes evaluation. The engine also abstains when the root sum of driver difference component variances exceeds 10% of the governing chord length. This is a documented screening rule for the first-order prototype rather than an assurance of approximation accuracy. Missing driver uncertainty or any required joint term leaves the output unresolved. General surface interpolation and variable profile breakpoints need their own Jacobians and error model, so this version supplies no propagated uncertainty for them.

An expanded interval wholly above zero supports geometrically positive fall or gradient. A wholly negative interval supports the negative geometric sign. An interval containing zero leaves the sign unresolved. Missing required uncertainty yields insufficient inputs. Neither sign is hydraulic verification or proof of physical non-connection.

For a valid horizontal covariance `[[a,b],[b,c]]`, `λ±=(a+c±hypot(a−c,2b))/2`. The azimuth of the major direction is represented counterclockwise from East toward North by `atan2(2b,a−c)/2` modulo 180°. Isotropy has no unique major direction. A singular or numerically singular matrix retains its principal values and no probability ellipse. Under an explicitly documented joint normal measurement model and full rank, `r=sqrt(−2 ln(.05))≈2.447747`; the conditional horizontal 95% semiaxes are `r sqrt(λmax)` and `r sqrt(λmin)`.

The normalized decision region covers the stated measurement model. An optional documented sensitivity allowance can add a horizontal or vertical model allowance to the corresponding expanded measurement radius. The result is an additive sensitivity envelope with no assigned probability. It leaves actual buried-route uncertainty unestablished and supplies no verified corridor, detection accuracy or excavation clearance.

## Independent reference calculations

| Analytical fixture | Expected result |
|---|---|
| `u_A=0.03` m and `u_B=0.04` m, declared independent | `sqrt(0.03²+0.04²)=0.05` m. |
| `Var(Z_A)=Var(Z_B)=0.01` m², covariance `0.008` m² | Fall variance `0.004` m². Midpoint variance `0.009` m². |
| Common 0.05 m vertical offset, residuals 0.03 m and 0.04 m | Total variances `0.0034` and `0.0041` m². Subtract `2×0.0025` m² for the shared offset. Residual fall uncertainty 0.05 m. |
| `d=(3,4,−12)` m, covariance of difference `0.02 I` m² | Plan 5 m and spatial 13 m, both standard uncertainty `sqrt(.02)≈0.141421` m. Bearing standard uncertainty `180/π × sqrt(.02)/5≈1.620569°`. Gradient 240% with standard uncertainty `52×sqrt(.02)≈7.353911` percentage points. |
| `F=0.5` m, horizontal 3–4–5 chord and `Cov(dE,dZ)=0.012` m² | Gradient Jacobian on `(dE,dN,dZ)` is `(−1.2,−1.6,−20)`. Variance `8.08 + 2(−1.2)(−20)(.012)=8.656` percentage-points squared. |
| Circular section with `u_inv=.03`, `u_D=.01`, `u_wall=.02`, `u_ground=.04` m and declared independence | Crown variance `0.001` m², centreline `0.000925` m², external-crown depth `0.003` m². |
| Fall 0.02 m with 0.05 m standard uncertainty and `k=2` | Interval `[−0.08,0.12]` m, sign unresolved. |
| Full-rank isotropic bivariate normal error, 0.10 m component standard uncertainty | Both semiaxes 0.244775 m. |
| Independent 0.01 m component standard uncertainty at both endpoints, fixed midpoint | Midpoint standard uncertainty `sqrt(.00005)≈0.007071` m. Actual intermediate route uncertainty remains unknown. |

## Verification

Run from the repository root. Local acceptance used Node.js **v22.23.5** and Chromium **156.0.8078.79**.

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
node --check v2-uncertainty.js
node --check v2-uncertainty-view.js
node --check v2-app.js
node --check tests/check-task-00a-browser.cjs
node tests/test-v2.js
node tests/test-ncsf-ui.js
node tests/test-task-00a.js
node tests/test-task-00b.js
node tests/test-task-01.js
node tests/test-task-02.js
node tests/test-task-03.js
node tests/test-task-04.js
env NODE_PATH=/opt/codex/cua_node/lib/node_modules SUBTERRA_CHROMIUM_PATH=/usr/bin/chromium SUBTERRA_UNCERTAINTY_SCREENSHOTS=/workspace/work/task-04-screenshots node tests/check-task-00a-browser.cjs
git diff --exit-code 93e576916c748db9be0bcbe1f16098fcfef90148 -- data/
git diff --check
```

The prior acceptance set comprises 117 checks across TASK 00A, 00B, 01, 02 and 03, including the browser workflow. All original source datasets and archived fixtures were reused. The NCSF browser and deterministic checks guard against use of historical pipe holdout alignment or depth in initial assessment.

All 24 listed checks exited **0**. Actual TASK 04 output follows.

```text
PASS AT-04-01 — applicable weighted requirements and individual slots make coverage reproducible
PASS AT-04-02 — coverage reaches exactly 100 in every acquisition round only for complete applicable evidence
PASS AT-04-03 — descriptive notes, duplicate evidence and access dispositions add no coverage credit
PASS AT-04-04 — conflict, justified correction and revocation update coverage, support and fall
PASS AT-04-05 — unknown, unresolved group correlation and explicit null entries remain unknown
PASS AT-04-06 — declared independent .03 m and .04 m elevations give .05 m fall standard uncertainty
PASS AT-04-07 — total elevation variances .01 with covariance .008 produce .004 m² difference variance
PASS AT-04-08 — a documented identical vertical offset cancels, with independent residuals retained
PASS AT-04-09 — scalar-covariance inconsistency and indefinite joint blocks prevent propagation
PASS AT-04-10 — independent isotropic .10 m horizontal components give .141421 m chord uncertainty
PASS AT-04-11 — analytical spatial chord, bearing, grade and first-order degeneracy checks
PASS AT-04-12 — derived levels and co-located depth include diameter, wall and elevation uncertainties
PASS AT-04-13 — expanded intervals spanning zero leave fall sign unresolved without excluding the connection
PASS AT-04-14 — a declared full-rank normal model yields .244775 m semiaxes; singular covariance stays separate
PASS AT-04-15 — fixed-fraction straight-span uncertainty remains separate from actual hidden-route accuracy
PASS AT-04-16 — competing and incomplete matches remain unresolved without connection probabilities
PASS AT-04-17 — canonical snapshots bind assumptions, joint inputs, unknowns and historical hashes
PASS AT-04-18 — previous deterministic acceptance remains operational; Chromium exercises the prior browser gates
PASS AT-04-19 — Chromium verified progressive evidence, uncertainty regions, conflicting observations, limitations and frozen replay
PASS AT-04-20 — original dataset digests match and historical alignment or reference depth cannot seed assessment
```

### Browser screenshots

The screenshots are from a synthetic browser case. Compatible captured inputs supported fall uncertainty of 0.050 m and a geometric sign interval spanning zero. An unsuperseded contradictory invert then withheld the affected propagated uncertainties while preserving the earlier frozen assessment.

![Separate assessment dimensions, expanded intervals and conditional horizontal regions in Chromium](images/task-04-assessment-and-regions.png)

![Conflicting field observations and withheld propagation in Chromium](images/task-04-conflicting-evidence.png)

## Remaining limitations

TASK 04 relies on documented input models and covariance. Route discrepancy and detection probability are uncalibrated. General terrain propagation, dimension cross-covariance beyond declared independent residuals, nonlinear or near-singular estimation beyond the supported rules, and independent physical validation remain outside this software acceptance. There is no numerical next-measurement ranking. GitHub Actions action-runtime maintenance remains tracked as D30. Request Technical Director review before TASK 05. Operational engineering approval and TRL 4 remain withheld.
