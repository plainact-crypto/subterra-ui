"""Independent TASK 08 checks using Python CSV/XML, PROJ and ezdxf."""
import csv
import json
import math
import sys
from pathlib import Path
from xml.etree import ElementTree

import ezdxf
from pyproj import Transformer

sample = Path(sys.argv[1])
report = {}


def read_json(name):
    return json.loads((sample / name).read_text(encoding="utf-8"))


def read_csv(name):
    with (sample / (name + ".csv")).open(encoding="utf-8", newline="") as stream:
        rows = list(csv.DictReader(stream))
    assert rows and all(None not in row for row in rows)
    return rows


assets = read_csv("assets")
observations = read_csv("observations")
openings = read_csv("openings")
connections = read_csv("connections")
assert {r["asset_id"] for r in assets} == {"A", "B", "C", "D", "E"}
assert len({r["port_id"] for r in openings}) == len(openings) == 5
assert assets[0]["evidence_ref"] == 'Analytical "synthetic" fixture, no site observations'
assert all(r["horizontal_crs"] == "EPSG:32631" and r["xy_unit"] == r["z_unit"] == "m"
           and r["vertical_reference"] == "TASK08-SYNTHETIC-LEVEL"
           for r in assets + observations + openings + connections)
by_obs = {r["observation_id"]: r for r in observations}
assert len(by_obs) == len(observations) == 16
assert by_obs["INVERT-A"]["point_definition"] == "PIPE_INVERT"
assert by_obs["INVERT-A"]["source_class"] == "SIMULATED"
assert json.loads(by_obs["INVERT-A"]["uncertainty"])["vertical"]["value"] == .02
assert by_obs["HISTORY-E"]["source_class"] == "HISTORICAL_RECORD"
assert by_obs["HISTORY-E"]["z_m"] == ""
assert json.loads(by_obs["HISTORY-E"]["raw_xyz"])[2] == 93
assert by_obs["DISPUTED-E-1"]["layer"] == "CONFLICTS"
assert openings[0]["center_observation_id"] == "CENTER-A" and openings[-1]["invert_observation_id"] == ""
assert len({r["candidate_id"] for r in connections}) == len(connections) == 20
ac, = [r for r in connections if r["classification"] == "CONDITIONAL_INFERENCES"]
assert (ac["from_asset_id"], ac["to_asset_id"]) == ("A", "C")
assert ac["physical_verification"] == "UNESTABLISHED" and ac["installed_alignment"] == ""
assert json.loads(ac["assumptions"])["closed"] is True
unknown_ids = {r["candidate_id"] for r in connections if "E" in (r["from_asset_id"], r["to_asset_id"])}
assert len(unknown_ids) == 8
assert all(any(v[2] is None for v in json.loads(r["vertices_m"]))
           for r in connections if r["candidate_id"] in unknown_ids)
report["AT08-02"] = {"assets": len(assets), "openings": len(openings), "observations": len(observations),
                     "directed_connections": len(connections), "candidate_z_unresolved": len(unknown_ids)}
print("PASS AT08-02 four CSV registers, quoted identity, frame, units, provenance and unknowns")

tolerance = 1e-8
errors = []


def compare(crs, xy, ll):
    known = Transformer.from_crs(crs, "OGC:CRS84", always_xy=True).transform(*xy)
    error = [abs(a - b) for a, b in zip(known, ll)]
    assert len(ll) == 2 and max(error) <= tolerance, (crs, xy, ll, known, error)
    errors.extend(error)


probes = read_json("transformation-probes.json")
for probe in probes:
    compare(probe["crs"], [probe["x"], probe["y"]], probe["result"])
assert probes[0]["result"] == [3, 0] == probes[4]["result"]
geo = read_json("field-plan.geojson")
assert geo["type"] == "FeatureCollection" and geo["subterra"]["outputCrs"] == "OGC:CRS84"
assert "crs" not in geo
by_feature = {str(f["id"]): f for f in geo["features"]}
assert len(by_feature) == len(geo["features"])
assert by_feature["COVER-A"]["properties"]["native_coordinates_m"] == [500000, 4000000, 101]
assert by_feature["HISTORY-E"]["geometry"] is None
geo_vertices = 0
for f in geo["features"]:
    g = f["geometry"]
    if not g:
        assert f["properties"]["geographic_geometry_omission"]
        continue
    xy = f["properties"]["native_coordinates_m"]
    if g["type"] == "Point":
        pairs = [(xy, g["coordinates"])]
    else:
        assert g["type"] == "LineString" and len(xy) == len(g["coordinates"])
        pairs = zip(xy, g["coordinates"])
    for native, ll in pairs:
        compare("EPSG:32631", native[:2], ll)
        geo_vertices += 1
ns = {"k": "http://www.opengis.net/kml/2.2"}
kml = ElementTree.parse(sample / "field-plan.kml")
placemarks = kml.findall(".//k:Placemark", ns)
assert len(placemarks) == len(by_feature)
for node in placemarks:
    f = by_feature[node.findtext("k:name", namespaces=ns)]
    properties = json.loads(node.findtext("k:ExtendedData/k:Data/k:value", namespaces=ns))
    assert properties == f["properties"]
    packed = node.findtext("k:Point/k:coordinates", namespaces=ns) or node.findtext("k:LineString/k:coordinates", namespaces=ns)
    if f["geometry"] is None:
        assert packed is None
    else:
        expected = f["geometry"]["coordinates"]
        expected = [expected] if f["geometry"]["type"] == "Point" else expected
        assert [[float(v) for v in position.split(",")] for position in packed.split()] == expected
report["AT08-03"] = {"independent_utm_probes": len(probes), "geojson_vertices": geo_vertices,
                     "kml_placemarks": len(placemarks), "max_absolute_angular_difference_deg": max(errors),
                     "tolerance_deg": tolerance}
print(f"PASS AT08-03 PROJ checked {len(probes)} UTM probes and {geo_vertices} file vertices, "
      f"max difference {max(errors):.3g}°; KML and GeoJSON agree")


def dxf(name):
    document = ezdxf.readfile(sample / name)
    audit = document.audit()
    assert not (audit.errors or audit.fixes), (name, audit.errors, audit.fixes)
    assert document.dxfversion == "AC1021" and document.units == 6 and document.header["$MEASUREMENT"] == 1
    rows = []
    for e in document.modelspace():
        meta = json.loads("".join(tag.value for tag in e.get_xdata("SUBTERRA") if tag.code == 1000))
        assert e.dxf.layer == meta["layer"]
        assert meta["frame"]["verticalReference"] == "TASK08-SYNTHETIC-LEVEL"
        ais = [e.dxf.start, e.dxf.end] if e.dxftype() == "LINE" else [
            e.dxf.location if e.dxftype() == "POINT" else e.dxf.insert]
        assert all(len(p) == 3 and all(math.isfinite(v) for v in p) and p[2] != 0 for p in ais)
        rows.append((e, meta, [tuple(p) for p in ais]))
    return rows


plan, profile = dxf("field-plan.dxf"), dxf("longitudinal-profile.dxf")
cover, = [pts[0] for e, m, pts in plan if e.dxftype() == "POINT" and m["id"] == "COVER-A"]
assert cover == (500000, 4000000, 101)
invert, = [pts[0] for e, m, pts in plan if e.dxftype() == "POINT" and m["id"] == "INVERT-A"]
assert invert == (500000, 4000000, 97)
selected, = [pts for e, m, pts in plan if e.dxf.layer == "CONDITIONAL_INFERENCES"]
assert selected == [(500000, 4000000, 97), (500000, 4000060, 96.4)]
assert {e.dxf.layer for e, _, _ in plan} >= {
    "SIMULATED_ASSETS", "SIMULATED_OPENINGS", "CALCULATED_GEOMETRY", "CONDITIONAL_SCENARIOS", "CONDITIONAL_INFERENCES",
    "UNRESOLVED_ALTERNATIVES", "MODEL_EXCLUDED", "UNCERTAINTY_ENVELOPES", "CONFLICTS"}
assert all(m["id"] not in unknown_ids and m["id"] != "HISTORY-E" for _, m, _ in plan)
assert any(e.dxftype() == "TEXT" and "INVERT-A" in e.dxf.text for e, _, _ in plan)
section, = [pts for e, m, pts in profile if e.dxf.layer == "CONDITIONAL_SCENARIOS"]
assert section == [(0, 0, 97), (60, 0, 96.4)]
assert any(e.dxf.layer == "CALCULATED_GEOMETRY" for e, _, _ in profile)
report["AT08-05/06"] = {"dxf_plan_entities": len(plan), "dxf_profile_entities": len(profile),
                        "parser_errors": 0, "parser_repairs": 0, "unknown_candidate_lines_omitted": len(unknown_ids)}
print(f"PASS AT08-05/06 ezdxf parsed {len(plan)} plan and {len(profile)} profile entities with zero audit findings")
(sample / "independent-validation.json").write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
