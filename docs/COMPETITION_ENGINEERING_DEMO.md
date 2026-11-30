# Ridgeway Gravity Sewer competition demonstration

The released application at `65bf0e08fea11914fb2a8c6e808bfa85c02be9d8` is the engineering baseline. Ridgeway is a synthetic survey of 15 manholes in a fictional metric UTM grid. Its generated coordinates, levels, materials, sections and measurement bounds are simulation evidence. The branch leaves the approved engines, scoring and frozen benchmarks intact. The bundle lives outside the frozen `data/` tree. [Survey bundle](../demo/Ridgeway_Gravity_15.json)

[Desktop screenshot](images/competition-demo-desktop.png) · [Mobile screenshot after an offline restart](images/competition-demo-mobile.png)

## Judge walkthrough

- **Complete Engineering Demo** opens the completed scope and draws the five conditional connectors between observed endpoints. The amber lines show the two retained downstream alternatives. The assessment presents the model exclusions and the unchanged selected-sector evidence-coverage score.
- **Replay Survey Rounds** opens the cover-only survey. Use the four round buttons to see chambers and openings, invert and ground elevations, and then pipe sections, axes and bounded assessment. Recorded results for each round are available in **Rounds**.
- **Inspect Network & Candidates** opens the approved network view with a nominated candidate. The scope panels show exclusions and dependencies. The downstream scope exposes the existing recommended invert capture. The checklist and next measurement planner are also available from **Field Survey Checklist**.
- **Explore 3D & Profile** opens an existing straight scenario for MH-07 to MH-09. **Deliverables** offers native project JSON, registers, GeoJSON, KML and DXF. The browser print sheet labels conditional geometry and unresolved buried alignment.
- **NCSF 87-Manhole Demo** opens the pinned legacy simulation. **Start Real Project** opens a separate project form. The active real project is replaced only after explicit confirmation on these paths. **Return to Local Project** closes the Ridgeway preview without using the local project or its recovery checkpoint as demo storage.

The Ridgeway preview is temporary. Export its JSON to retain changes made during exploration. After a successful online load over HTTPS or localhost, both demo bundles are cached for offline use. A fresh or restarted browser with no local project returns to the completed round. The historical pipe reference is loaded only by explicit NCSF comparison.

## Observations and results

| Round | Added observations | Conditional matches | Model exclusions |
| --- | --- | ---: | ---: |
| R0 | 15 cover XYZ | 0 | 0 |
| R1 | Chamber centers, dimensions and opening inventories for the declared survey scope | 0 | 0 |
| R2 | Invert and co-located ground levels | 4 | 3 |
| R3 | Outward axis points, diameters, material, measured section bounds and reference data | 5 | 5 |

The final match is conditional within the declared port sets. The downstream scope has two surviving destinations and recommends acquiring a receiving invert. Context manholes retain incomplete opening inventories. Physical continuity, installed geometry and field accuracy remain unestablished.

The approved engine creates the four project states and frozen round results from explicit observations. The separately retained authored topology is an evaluation fixture. Neither the generator nor the browser imports it. Its 14 links define a coherent synthetic gravity network and are separate from the subset inferred in the presentation. [Deterministic generator](../scripts/build-competition-demo.cjs) · [Test-only reference](../tests/fixtures/competition-reference.json)

## Legacy NCSF recovery

Startup checks a stored unframed NCSF round against the digest-pinned original. An unchanged round uses the pinned simulation importer to reconstruct the compatible working frame in memory. The original saved bytes remain intact until an explicit save. An edited unframed copy remains available for export. Selecting the NCSF control prompts before replacing it and retains the previous local copy. A normal saved project takes precedence over automatic demonstration startup.

## Verification

Use Node 22 with the repository’s Playwright Chromium setup. CI generates a desktop screenshot, mobile offline screenshot, browser PDF and an acceptance JSON record. The regular release regressions run alongside the competition checks.

```bash
node tests/test-competition-demo.cjs
node tests/check-competition-browser.cjs
```
