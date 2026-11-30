# TASK 11 release-candidate verification

**Software release-candidate gate: PASS for the current approved deterministic application, with two historical v1 digest exceptions recorded below. Competition eligibility and physical performance remain OPEN.** Review branch `task-11-release-candidate` starts at approved TASK 08 `0a0f427e7cd3db0bc2b5cefabdf83c1c707faaa3` in PR #26. The stacked draft PR records the final commit, review evidence and CI for that commit. [TASK 08 approval baseline](https://github.com/plainact-crypto/subterra-ui/pull/26) · [Technical annex and claims register](TASK_11_TECHNICAL_ANNEX.md)

## Integration and preservation

The final diff against TASK 08 over `v2-*`, `index.html`, `data/` and `benchmarks/` is empty. This covers inference, mathematical rules, measurement planning, uncertainty, survey, browser runtime, service worker, original datasets, historical benchmarks and checked-in outputs. All three TASK 09 and 10 files pass their supplied SHA-256 checks. TASK 11 adds review documentation, CI verification, synthetic evidence files and tests. No runtime fix was required by the workflow. [Engineering decisions](ENGINEERING_DECISIONS.md) · [Planning artifact hashes](evidence/task-09-10/SHA256SUMS.txt)

## Actual regression results

| Suite | Exit | Scope and result |
|---|---:|---|
| Approved TASK 00A–05 deterministic and browser regressions | 0 | 152 unique acceptance IDs across the Node and Chromium runs, including existing v2/NCSF tests. |
| TASK 01 computational benchmark | 0 | Six cases with five samples after one warm-up. Full synthetic NCSF cover scan visited 3,741 pairs and emitted 7,482 directed hypotheses. The default 256-pair scan remained incomplete. Runtime varies by machine. |
| TASK06-v2 independent benchmark | 0 | 17 analytical cases across four rounds, 68 case-rounds and 53/53 assertions. Four separate historical NCSF rounds. Isolated evaluation and both engineering digests matched. Analytical declared-connection recall and coverage were 0%. |
| TASK06-v1 archived analytical replay | 1 | Expected failure, 50/53 with the same three retained assertion failures. The historical engineering digest differs from the checked-in archive even at the approved TASK 06 tree. |
| TASK 07 adapter and angular controls | 0 for current v2, 1 for archived v1 | Five synthetic cases across four rounds. v2 passed 35/35 assertions. Archived v1 retained all three failures and its engineering digest. v2 included one incorrect angular leader in a curved-span case. |
| Municipal GIS studies v1 and v2 | 0 | All pinned raw downloads passed SHA-256. Both observation seals matched. v1 examined 100 selected historical positions with zero eligible reference edges. v2 examined 2,361 historical plan positions with 145 partial positive links and no eligible surveyed XYZ. The v2 engineering digest matched. The v1 count and abstention reproduced, with a legacy digest exception below. |
| TASK 07 corrective cohort | 0 | 10 cases × 3 rounds. Independent Python reference results, archived and current analytical tests, CSV and engineering digest reproduced. The corrective benchmark’s performance failure is retained. |
| Final TASK 07 comparison, original R2 and integrated R4 | 0 | Two ten-case cohorts, 30 and 50 case-rounds. Benchmark thresholds, observation/reference hashes, three method replay digests, exact CSV and acquisition metrics match a fresh run at approved TASK 08. The original cohort returned 1 TP/2 FP/9 FN, 33.3% precision and 10% recall. The integrated cohort returned 4 TP/1 FP/7 FN, 80% precision and 36.4% recall. The identifiable integrated subset recovered 4/4 edges. Both cohorts missed the overall 90% goals. |
| TASK 08 design and interchange | 0 | Native and backup JSON, four CSVs, independent PROJ and ezdxf checks, unsupported/reference case guards and former checkpoint recovery. 8 UTM probes, 86 file vertices, 53 KML placemarks, maximum difference 4.41 × 10⁻¹³ degrees. DXF 59 plan / 22 profile entities, zero errors or repairs. |
| TASK 08 real Chromium offline | 0 | Offline capture, inference, exports, PDF, corrupt import protection and full process restart. Failed worker installation preserved the previous shell and successful installation activated on reopen. |
| TASK 11 release browser test and downloaded-file parser | 0 | Five browser gates passed, including 21 cached assets, new project, metric transfer, follow-up, inference, archive replay, restart/restore in touch emulation and 10 downloads. The downloaded-file parser verified the four CSV row counts 5/5/13/20, 13 independent UTM positions, 47 KML placemarks and 52 plan / 16 profile DXF entities with zero audit findings. |

[Prior accepted benchmark record](TASK_07_FINAL_INFERENCE.md) · [Independent format checks](TASK_08_VERIFICATION.md) · [Actual browser output](evidence/task-11/release-demo-evidence.json) · [Independent sample counts](evidence/task-11/independent-sample-validation.json)

### Digest audit

| Canonical output | SHA-256 and disposition |
|---|---|
| TASK06-v2 analytical | `650f87c07cdb2da5840339c084476735365c7bc117aa7c72281a2d36fee45501` matches |
| TASK06-v2 historical NCSF | `b8a4776cf05d883773b2e9b1ce3dccbbc3e0ae10385a91d644da7bf37fba54c1` matches |
| TASK07 angular v1 | `27711e03b79eb105fb6665a4b64c59a76780059212970ec3a691ff7b537b4be5` matches |
| TASK07 angular v2 | `e93dce73245a57fe3d37a524ea6f0b99b26103b0422c90090a1fac1c995bf028` matches |
| TASK07 municipal v2 | `423d26f276bad7d1e8cdc064300fc372bd84bec7f377f64ad735f2bf30cca22f` matches |
| TASK07 corrective | `dca803030d0e6caacc5f7f1917d6b3d2669e4cc98536ce3343257ec0bc8750f6` matches |
| Final TASK07 method | `10e7920bb0a8541a30ae0e22eef2e63e809be292eb80f89f3ec6a80cb00c1c5f` matches approved TASK 08 replay |
| TASK06-v1 analytical | Archived `6b5a74555504ff46d6bb6e626d59332ed64351b33b78d90865f287fd951cb973`. Run at TASK 11 and exact TASK 06 head `69bbedd4b5d7186270fd8a2b4840f3fb466bca65` both produced `efea8b008eed461a458200f0e2b6f6668dfa9359c0a35fc846c54fb2b8071e37`. Failure list matched exactly. Earlier digest capture provenance remains open. |
| TASK07 municipal v1 | Archived `40847a0c143c8128b6d5983b674212fca1180a08c6931bb94e27ec1eb256196c`. Current and exact TASK 08 both produced `6d6d8e226b1f7352b82a91a6f5b6ffaf52a145a5c2202c2c359cc8b11c0e3137`. The observation seal and reference bytes match. A historical checkout could not process the archived ArcGIS transfer-limit flag with its older extractor. The earlier runner also lacked the current published-input contract. |

The integrated freeze files contain runtime metadata and measurement timings, so their outer byte seals differ across executions. Each run verified its own seal. Engineering replay digests, evidence hashes, summaries and thresholds are the deterministic comparison. The approved TASK 08 GitHub artifact fetch was unavailable from this environment. The comparison uses a fresh detached worktree at the exact TASK 08 commit plus the committed summaries and digests. The legacy v1 mismatches are inherited from the accepted trees and remain visible in D41. [Defect register](DEFECT_REGISTER.md)

### Reproduce the commands

Local verification used Node **22.23.5**, Python **3.12**, Chromium **156.0.8078.79** and Playwright **1.62.0** for the unchanged CI browser suites. The final packaged local demonstration used the available Playwright **1.57.0**. The workflow repeats the unchanged checks plus the TASK 11 demo and sample validation on GitHub-hosted Chrome. Workflow jobs provide the exact syntax checks, deterministic tests, original format parser commands and artifact uploads. [CI commands](../.github/workflows/v2-ci.yml)

Run these supplemental commands from the release-candidate root. Each passed with exit 0 unless the comments specify otherwise.

```bash
git diff --exit-code 0a0f427e7cd3db0bc2b5cefabdf83c1c707faaa3 HEAD -- 'v2-*' index.html data/ benchmarks/
(cd docs/evidence/task-09-10 && sha256sum -c SHA256SUMS.txt)
git diff --check
node tests/benchmark-task-01.js

work=/tmp/subterra-task11-verification
mkdir -p "$work"
node benchmarks/task-06/run.cjs --protocol benchmarks/task-06/protocol-v1.json --out "$work/task06-v1"  # exit 1
node benchmarks/task-06/run.cjs --protocol benchmarks/task-07/protocol-angle-v1.json --out "$work/task07-angle-v1"  # exit 1
raw="$work/arcgis-raw"
python3 benchmarks/task-07/municipal.py download --scope observations --out "$raw"
for version in 1 2; do
  python3 benchmarks/task-07/municipal.py observe --version "$version" --input "$raw/manhole-all" --count "$raw/manhole-count" --out "$work/municipal-v$version"
done
cmp "$work/municipal-v1/observation-seal.json" benchmarks/task-07/municipal-observation-seal.json
cmp "$work/municipal-v2/observation-seal.json" benchmarks/task-07/municipal-v2-observation-seal.json
python3 benchmarks/task-07/municipal.py download --scope reference --out "$raw"
for version in 1 2; do
  out="$work/municipal-v$version"
  python3 benchmarks/task-07/municipal.py reference --version "$version" --pages "$raw/pipe-rows-0" "$raw/pipe-rows-2000" --count "$raw/pipe-count" --out "$out"
  node benchmarks/task-06/run.cjs --protocol "$out/protocol.json" --out "$out" --freeze
  node benchmarks/task-06/run.cjs --protocol "$out/protocol.json" --out "$out" --score
done

git worktree add --detach "$work/task08-base" 0a0f427e7cd3db0bc2b5cefabdf83c1c707faaa3
(cd "$work/task08-base" && node benchmarks/task-07-integration/run.cjs --out "$work/task08-replay" --freeze   && node benchmarks/task-07-integration/run.cjs --out "$work/task08-replay" --score)
git worktree add --detach "$work/task06-base" 69bbedd4b5d7186270fd8a2b4840f3fb466bca65
(cd "$work/task06-base" && node benchmarks/task-06/run.cjs --protocol benchmarks/task-06/protocol-v1.json --out "$work/task06-v1-at-task06")  # exit 1
(cd "$work/task08-base" && node benchmarks/task-06/run.cjs --protocol "$work/municipal-v1/protocol.json" --out "$work/municipal-v1-at-task08")

npm install --prefix "$work/browser" --no-package-lock --no-audit --no-fund playwright@1.57.0
NODE_PATH="$work/browser/node_modules" SUBTERRA_CHROMIUM_PATH=/usr/bin/chromium   SUBTERRA_TASK11_ARTIFACTS="$work/demo" node tests/check-task-11-release.cjs
python3 -m venv "$work/parsers"
"$work/parsers/bin/pip" install ezdxf==1.4.5 pyproj==3.7.2
"$work/parsers/bin/python" tests/check-task-11-formats.py "$work/demo"
```

The original sealed municipal source snapshots were verified and retained locally according to the published-data protocol. The package contains aggregate outcomes and synthetic files only. The DATA and benchmark Git trees match the approved baseline byte-for-byte. [Published-data provenance and redistribution limits](TASK_07_INDEPENDENT_DATASET_VALIDATION.md)

## Browser evidence and samples

| Gate | Actual observation |
|---|---|
| AT-11-01 | Same-origin shell under a subpath cached all 21 required assets. |
| AT-11-02 | Blank project registered a valid EPSG:32631 simulation frame. Five covers, five openings and seven baseline detail points were entered. The GNSS example retained source, method, reference, time and null uncertainty through CSV. |
| AT-11-03 | Before follow-up the declared scope was unresolved. Receiving invert B/P with a synthetic independently declared bound allowed one modeled connection to C/P and two model exclusions. Buried alignment and physical verification stayed unresolved. The frozen result was replayed. |
| AT-11-04 | Ten downloads plus one A4 landscape PDF generated offline. Native JSON, hashed backup, four CSVs, GeoJSON, KML, plan DXF and profile DXF were checked. |
| AT-11-05 | Full browser relaunch with the server refusing requests preserved saved bytes. Pixel 7 emulation at 412 × 839 CSS px exercised Network, Checklist and Deliverables without horizontal page overflow. Tampered backup rejected, valid backup restored, no browser page errors and no holdout requests. |

- [Unresolved model and follow-up](evidence/task-11/01-unresolved-and-follow-up.png) · [Conditional connection and model exclusions](evidence/task-11/02-conditional-and-exclusions.png)
- [Plan/profile PDF](evidence/task-11/engineering-plan-profile.pdf) · [Print screenshot](evidence/task-11/03-print-preview.png) · [Mobile emulation screenshot](evidence/task-11/04-mobile-offline-deliverables.png)
- [Synthetic sample bundle and SHA-256 manifest](evidence/task-11/task-11-synthetic-samples.zip) · [Operator demonstration](TASK_11_DEMONSTRATION.md)

## Open review items

- **Competition eligibility and physical accuracy.** Minimum TRL 4, independent controlled physical validation, meter-level buried alignment, maximum reliable depth and depth degradation, width coverage, false or missed connections under real conditions, installed route and vertical reference. The 90% overall precision/recall objectives are unmet. A defensible declaration must account for noncompliant legacy assets and closed-scope assumptions.
- **Operational scope.** Gravity sewer only. Power, water, telecommunications and UXO detection are outside the implemented scope. Licensed local safety and access procedures, equipment performance, actual GNSS correction and device support, depth capability and independent verification remain field dependencies. Browser emulation covers browser behavior.
- **Economics and pilot.** Verify local procurement rates, service life, full crew and vehicle costs, oversight, training, mobilization, specialist follow-up and true cost per comparable verified kilometre. Pilot needs participating authorities, access permission, data custody and a blind reference. No measured speed or saving is available.
- **Review and provenance.** D41 contains the two historical v1 digest exceptions. D30 tracks the GitHub action runtime maintenance warning. The full defect register includes prior open engineering items. The owner must approve CV, experience and applicant contribution, AI disclosure, any IP terms and eventual submission. The Technical Director must separately decide whether outstanding evidence permits an eligibility claim. [Defect register](DEFECT_REGISTER.md) · [Competition claims and risks](TASK_11_TECHNICAL_ANNEX.md)

Handoff stops at Technical Director and owner review of the draft.
