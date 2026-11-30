# TASK 08 acceptance and offline field verification

TASK 07 deterministic software is accepted at `455b4d323df67399c06fee1b440fa098e1591f22`. TASK 08 changes export, presentation, backup and caching. Its preservation check compares the accepted engineering source, all original data and the complete benchmark tree to the approved commit. Overall engineering performance targets remain unmet. Independent physical detection, productivity, economics and TRL 4 remain unestablished. [TASK 07 final benchmark](TASK_07_FINAL_INFERENCE.md)

## Acceptance matrix

| Check | Evidence and result |
|---|---|
| AT08-01 Native project round trip | Native JSON and the versioned backup restored identical engineering content. Input and inference digests matched. Frozen rounds and network, geometry and inference snapshots retained their results and hashes. |
| AT08-02 CSV interoperability | Python’s CSV parser independently verified 5 assets, 5 openings, 16 observations and 20 directed candidates. It checked quoted provenance, identifiers, native units, frame, uncertainty, historical quarantine, conditional classification and unresolved elevation. |
| AT08-03 Geographic transformation | PROJ independently validated 8 known north and south UTM probes and 86 exported GeoJSON coordinate positions. Maximum absolute longitude or latitude difference was **4.41 × 10⁻¹³ degrees**, within the fixed **10⁻⁸ degree** tolerance on the fixtures. The independently parsed KML contained 53 placemarks with matching coordinates and properties. |
| AT08-04 Unsupported transformations | Local and unknown frames, mismatched datum, EPSG:4326 input, Web Mercator and invalid zone codes were rejected with an explanation. Out-of-domain records and antimeridian-crossing lines retained their attributes without a geographic geometry. |
| AT08-05 DXF interoperability | ezdxf independently parsed **59 plan entities and 22 profile entities** with **zero audit errors or repairs**. It verified AC1021, metre units, actual XYZ, the 60 m profile, engineering labels, layers and XDATA. |
| AT08-06 Unknown geometry | Eight candidates with an unresolved endpoint Z remained null in the registers and produced no 3D DXF connector. The unresolved profile retained its gaps. Raw historical and quarantined observations remained attributable. |
| AT08-07 Printable plan and profile | Chromium produced a one-page A4 landscape PDF. Its text and geometry distinguished the connector, observed or simulated points, calculated surface and reference levels, selected conditional straight scenario, and unresolved intervals. Repeating print with the straight scenario disabled produced no nominal invert profile line. |
| AT08-08 Offline field workflow | Real Chromium opened the cached project with network disabled and server requests denied. It exercised the adaptive checklist, recommended capture, new invert XYZ, independent bound entry, inference, next measurement panel, rotating 3D and ten downloads, plus the print PDF. |
| AT08-09 Restart and updates | A complete Chromium relaunch with the same browser profile recovered the captured invert, project and two inference snapshots offline. The offline start screen reported all 430 catalog fields. An update missing the catalog failed and left the existing shell and project intact. A complete update waited for open tabs to close, then loaded the same project after another offline restart. |
| AT08-10 Safe import and interruption | Chromium rejected malformed JSON, an unsupported backup schema and a tampered backup digest, while retaining the project. It then restored the valid versioned backup offline. Storage tests also exercised a failed active write with the previous checkpoint preserved, a stale tab save and recovery from damaged primary JSON using the earlier valid checkpoint. |
| AT08-11 Accepted regressions | CI runs the existing deterministic, NCSF, coordinate, network, geometry, checklist, uncertainty, measurement, and browser regressions. It also runs both TASK 07 corrective versions, the TASK 06 and TASK 07 benchmarks, and the supplied independent Python calculation reference. |
| AT08-12 Accepted baseline preservation | The engineering engines, survey and integrity sources, datasets and full benchmark tree compare equal to the accepted TASK 07 commit. CI also reproduces the archived corrective digest and both frozen comparison summaries. |

The independent results describe interoperability for the synthetic fixture, including the horizontal transformation implementation. They do not establish survey accuracy or physical detection performance. [Format specification](TASK_08_EXPORT_FORMATS.md)

## Offline behavior and recovery

The workspace installs a complete, versioned same-origin shell and the pinned field catalog following its first successful load over HTTPS or localhost. **Offline workspace ready** means a service worker controls the page. Installation and tests require the application to be fully loaded once. The field test used headless Chromium 156.0.8078.79 locally. CI runs the same scenario on its installed Chrome.

The offline test disabled the Chromium context’s network and made its test server reject network requests independently. A probe outside the cached shell failed. The application still opened the project, displayed the unavailable-basemap status, loaded the catalog, accepted the follow-up invert through the existing checklist and recalculated with the unchanged inference engine. It exported native JSON, a versioned backup, four CSVs, GeoJSON, KML and two DXF files offline, and generated the browser print PDF. The two restart checks closed the whole Chromium context and reused its browser profile. The update probe used a synthetic worker release stamp and intentionally withheld one asset before testing a complete update.

The application keeps one active local project and a previous valid checkpoint for replacements. Writes use an atomic local storage operation and a stale-save guard. If a normal edit cannot be saved, the app keeps it in memory and shows a persistent unsaved state so the operator can export it. It validates imports before any project write. A damaged primary remains in storage while a previous valid checkpoint is opened for recovery. A confirmed replacement, available storage, and a validated project are required to write the recovered copy.

## Reproduction and evidence

From the repository root with Node.js 22, Python 3.11 or newer and a Git checkout containing the approved commit:

```bash
node tests/test-task-08.cjs /tmp/subterra-task08-samples
python3 -m venv /tmp/subterra-export-parsers
/tmp/subterra-export-parsers/bin/pip install ezdxf==1.4.5 pyproj==3.7.2
/tmp/subterra-export-parsers/bin/python tests/check-task-08-formats.py /tmp/subterra-task08-samples

# Use the Playwright 1.62.0 installation and Chromium binary specified in CI.
SUBTERRA_TASK08_ARTIFACTS=/tmp/subterra-task08-browser node tests/check-task-08-browser.cjs
```

CI uploads `task-08-export-samples` with the native and backup JSON, four CSVs, geographic files, both DXFs and independent parser results. It uploads `task-08-offline-chromium` with the printable PDF, screenshots and the offline verification JSON. [CI workflow](../.github/workflows/v2-ci.yml)

## Remaining limitations

- Local and other unsupported frames export native metric documents only. GeoJSON and KML preserve native Z as attributes. A compatible vertical transformation, direct DWG generation and Revit integration remain outside the supported workflow.
- Offline use after initialization applies to the core field workspace. External basemaps and supplementary on-demand demo and historical comparison files depend on availability. The workspace operates within one browser profile. Clearing its data or exhausting its storage quota requires a saved project backup for recovery. An export provides portability to another profile.
- Browser tabs coordinate through stale-write detection. Simultaneous editing across tabs and devices has no shared transaction or synchronization.
- CAD files were verified with an independent open-format parser. The gate did not exercise proprietary AutoCAD installations, mobile hardware or field deployment.
