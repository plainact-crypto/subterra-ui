# TASK 08 engineering export format specification

The Deliverables tab exports the active project. Geometry & Depth supplies an explicit candidate and physical reference for profile DXF and print. A live geometry calculation can appear as a separate layer in the project spatial files. An opened frozen geometry assessment supplies its own profile and print context. Live connection registers continue to use the active declaration and search.

| File | Encoding and scope | Reference and unknown values |
|---|---|---|
| Native JSON | UTF-8 `subterra-v2`. Retains observation history, registered frames, reviews, declarations, uncertainty configuration, and all frozen assessment histories. | Uses the accepted project schema. Existing native JSON is supported. |
| Versioned backup JSON | UTF-8 `subterra-project-backup/1`. Fields are `projectSchema`, `projectSha256`, and `project`. | SHA-256 uses the application’s canonical project encoding. Restore verifies the digest and replays the existing project validators before the active file is changed. |
| Asset and opening CSV | UTF-8, comma-separated, CRLF, quoted embedded commas, quotes and newlines. One row per asset or registered opening. Ports have a parent asset and opening ID. | Opening center and invert are separate references and link to their source observations. The source-frame fields and native units are explicit. |
| Observation CSV | Same CSV rules. One row per cover, detail or survey control observation, including quarantined observations. | Includes raw XYZ and units, normalized XYZ, physical definition, frame, evidence, time, review, uncertainty and quarantine reasons. Blank cells and JSON null values represent unknowns. |
| Candidate and inferred connection CSV | Same CSV rules. One row per directed candidate, including coarse cover hypotheses. Shared physical-edge IDs are separate. | Includes candidate and endpoint IDs, modeled XYZ, physical reference formulas, search status, scope and exclusions, conditional assumptions, priority, uncertainty inputs and physical-verification status. Search bounds may leave candidates unassessed. |
| GeoJSON | RFC 7946 FeatureCollection, WGS 84 longitude and latitude in that order. CRS84 output is declared in collection metadata. | Registered WGS 84 UTM north and south zones are supported. Native coordinate tuples, elevations, uncertainty and source-frame metadata remain feature properties. Invalid or unavailable geography is a null geometry with an omission reason. |
| KML | UTF-8 KML 2.2, one folder per engineering layer. Feature properties are available as JSON in ExtendedData. | Uses the same WGS 84 tuples as GeoJSON. Rendering is clamped to the display terrain. Native elevations and their references are in ExtendedData. Records without geography retain an attributed placemark without geometry. |
| Plan and 3D DXF | ASCII group-code exchange file with UTF-8 text, DXF AC1021 (AutoCAD 2007 generation), metre units via `$INSUNITS=6` and metric `$MEASUREMENT=1`. POINT, LINE and TEXT on named layers. | Easting, Northing and native elevation in the registered frame. Incomplete 3D entities are omitted. Observation labels retain point definitions and IDs. |
| Profile DXF | Same DXF format. Separate nominal section plane, with X as nominal horizontal chord station, Y fixed to the section plane and Z as native elevation. | Discrete observations, calculated levels and surface, and a selected conditional straight case use distinct layers. Unknown intermediate levels leave gaps. |
| PDF | Browser print of the plan and longitudinal profile, with A4 landscape CSS. | Includes source classification, exact geometry basis, frame and elevation datum, endpoint observation IDs, nominal chainage, conditional assumptions, and unresolved continuity. Geometry comes from the existing plan and profile renderers. |

Objects and arrays in CSV cells are JSON. The register header distinguishes horizontal and vertical units and references. DXF uses the registered `SUBTERRA` XDATA application for feature identities, frame, evidence and model metadata. When a record exceeds the documented export payload budget of 12,000 encoded characters, the XDATA retains the feature identity and points to the complete project and companion registers. The full declaration and snapshot history are available in native JSON.

The implementation uses the inverse Transverse Mercator equations for WGS 84 UTM EPSG:32601–32660 and EPSG:32701–32760. It checks the registered WGS 84 datum, metre units, axes, north convention and supported coordinate domain. Local grids, unregistered frames and other CRSs are unavailable for geographic export. Positions outside the supported UTM domain, and lines crossing the antimeridian, retain their attributes and omission reasons. Two-dimensional geographic exports intentionally keep native elevations outside the longitude and latitude coordinate tuple. [RFC 7946](https://www.rfc-editor.org/rfc/rfc7946) · [EPSG method 9807](https://epsg.io/9807-method) · [OGC KML 2.2](https://www.ogc.org/standards/kml/)

## Layer semantics

| Layer or group | Interpretation |
|---|---|
| `OBSERVED_ASSETS`, `OBSERVED_OPENINGS`, `OBSERVED_POINTS`, `OBSERVED_CONTROL` | Attributed XYZ with its recorded physical point definition. `SIMULATED_*` and `UNCLASSIFIED_RECORDS` retain different provenance. |
| `CALCULATED_GEOMETRY` | Derived reference positions or documented interpolated surface from the selected geometry assessment. |
| `CONDITIONAL_INFERENCES` | Endpoint connector for an inference within the declared model. Its conditional assumptions and verification recommendation are attributes. |
| `CONDITIONAL_SCENARIOS` | A user-selected straight constant-gradient scenario using compatible endpoints. |
| `UNRESOLVED_ALTERNATIVES` / `MODEL_EXCLUDED` | Nominal endpoint connectors or incomplete records with their model disposition. An excluded model leaves physical absence unknown. |
| `VERIFICATION_EVIDENCE` / `EVIDENCE_REGISTER` | Attributable reviewed records or qualified sampled points. A document with no eligible geometry stays an attributed record. Application review does not authenticate identities. |
| `HISTORICAL_RECORDS` / `CONFLICTS` | Historical source and competing active observations stay separate. Quarantined native values stay in attributes or CSV. |
| `UNCERTAINTY_ENVELOPES` | Existing bounded engineering-model outer boxes for supported compatible straight scenarios. The lines represent box edges. No probability or installed-route certainty is implied. |

A connector or conditional scenario supplies an engineering interpretation of endpoints. Installed geometry, physical verification and intermediate depth remain unresolved unless their own records support those conclusions. AutoCAD interoperability was verified against the open format using ezdxf. Native DWG and Revit files are outside the task. [Acceptance results](TASK_08_VERIFICATION.md)
