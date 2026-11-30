# TASK 11 demonstration and operator guide

## Install locally and initialize offline

1. Use the TASK 11 review checkout. From its directory run `python3 -m http.server 8000 --bind 127.0.0.1` and open `http://127.0.0.1:8000/` in Chromium. The site is a static application. Use the same origin, path and browser profile on each return. For a hosted origin later, service workers require HTTPS. Opening the HTML directly as a file does not install the offline shell.
2. Connect once to the local server and wait for **Offline workspace ready**. Open the intended project and save a versioned backup. Remote basemaps and any demo datasets outside the shell require separate initialization or a native project export. Cache initialization does not deliver GNSS corrections.
3. Open **Deliverables → Download Versioned Backup** and keep an additional copy on an approved medium. To restore offline, use **Import project or backup** on the initialized origin. Import validates the envelope before replacing the saved project. **Restore Previous Local Project** uses the prior checkpoint when available. Export any unsaved in-memory work before restarting. Offline project data stays in this browser profile. [TASK 08 storage and format rules](TASK_08_EXPORT_FORMATS.md)

## Reproduce the synthetic demonstration

The script rebuilds the accepted TASK 08 five-cover analytical geometry using the browser. Every demo observation is classified `SIMULATED`. The `GNSS` label describes a synthetic manual coordinate transfer. The demonstration uses no receiver telemetry or physical asset measurements. [Verification and artifacts](TASK_11_RELEASE_VERIFICATION.md) · [Download the synthetic samples](evidence/task-11/task-11-synthetic-samples.zip)

| Time for a short walkthrough | Operator action and evidence to show |
|---|---|
| 0:00–0:40 | From the blank project page declare **EPSG:32631** with **EPSG:6326** horizontal datum, grid north, metres and the TASK 08 synthetic vertical reference. Import `synthetic-cover-transfer.csv` through **Import survey CSV**. It carries five cover positions including E with the explicit `GNSS` method, source reference, time and blank standard uncertainties. Open the supplied `synthetic-demo-start.json` to resume once the five opening inventories and seven baseline detail points are in place. |
| 0:40–1:25 | In **Network → Engineering inference**, show the declared model and the initial unresolved state. Open the recommended capture for receiver B/P. Reuse the analytical fixture’s invert XYZ `500060, 4000000, 97.1 m` and documented synthetic standard uncertainties (0.03 m horizontal radial, 0.02 m vertical). Record its independent exact fixture bounds through **Document an observation bound**. |
| 1:25–2:00 | Open **Model assumptions, alternatives and verification**. Show one connection within the declared model, two model exclusions and unresolved physical verification. Freeze and replay **ENGINEERING-1**. Use the separate **Geometry & Depth** panel for the calculated profile and the expressly selected straight alignment scenario. |
| 2:00–2:40 | Under **Deliverables**, show the native JSON, checked backup, four CSVs, supported GeoJSON and KML, plan and profile DXF, and printable plan/profile PDF. Drawing lines preserve the distinction between a bounded model and a physical observation. |
| 2:40–3:00 | Relaunch the initialized Chromium profile offline. Show the project in touch emulation, restore the checked backup, and reopen the archived result. Explain that mobile emulation covers browser operation. Actual field hardware and deployment require independent evidence. |

### Existing GNSS transfer contract

The **Import survey CSV** path preserves the `method` string. Use it for device-neutral transfer of already qualified projected cover coordinates. The on-screen **Add Cover XYZ** and checklist cover entry use `TOTAL_STATION`. Never use those entries to mislabel GNSS records. The imported record can retain the physical point definition, source class, compatible frame/revision and units, observation time, evidence reference, standard uncertainties if documented, and optional XYZ covariance and group. The native record and observation CSV preserve the GNSS method and provenance.

Keep the original instrument record referenced by `evidenceRef`. Cover observations have no dedicated structured GNSS fields for receiver/session identity, correction source/mode, fix or satellite quality, geoid model, datum realization, coordinate epoch or field QA. Record these in the source job and import only coordinate/vertical references that can be justified. Leave unevidenced uncertainties null. Neither the application nor the demo validates RTK quality or transforms an unqualified height. [Coordinate contract](TASK_00B_COORDINATE_INTEGRITY.md)
