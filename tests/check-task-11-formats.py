"""Independently inspect the files downloaded during the TASK 11 browser demonstration."""

from pathlib import Path
import csv
import json
import sys
import xml.etree.ElementTree as ET
import ezdxf
from pyproj import Transformer

directory = Path(sys.argv[1])
def one(pattern):
    item, = directory.glob(pattern)
    return item

def rows(kind):
    with one(f'*_{kind}.csv').open(newline='') as file:
        return list(csv.DictReader(file))

observations = rows('observations')
gnss, = (row for row in observations if row['method'] == 'GNSS')
assert gnss['source_class'] == 'SIMULATED' and gnss['observation_id'] == 'COVER-E'
assert all(value is None for value in json.loads(gnss['uncertainty']).values())
assert (gnss['x_m'], gnss['y_m'], gnss['z_m']) == ('500080', '4000080', '102')
connections = rows('connections')
geo = json.loads(one('*.geojson').read_text())
features = [f for f in geo['features'] if f['properties'].get('observation_id') in {r['observation_id'] for r in observations}]
assert len(features) == 13
convert = Transformer.from_crs(32631, 4326, always_xy=True)
errors = []
for feature in features:
    x, y, z = feature['properties']['native_coordinates_m']
    actual = feature['geometry']['coordinates']
    assert len(actual) == 2
    errors.extend(abs(a-b) for a,b in zip(actual, convert.transform(x,y), strict=True))
assert max(errors) < 1e-8
kml = ET.parse(one('*.kml'))
placemarks = kml.findall('.//{http://www.opengis.net/kml/2.2}Placemark')
assert len(placemarks) == len([f for f in geo['features'] if f['geometry'] is not None])
dxf_counts = {}
for suffix in ['plan', 'profile']:
    drawing = ezdxf.readfile(one(f'*_{suffix}.dxf'))
    audit = drawing.audit()
    assert not audit.errors and not audit.fixes and drawing.units == 6
    dxf_counts[suffix] = len(drawing.modelspace())
register_counts = {'assets': len(rows('assets')), 'openings': len(rows('openings')),
                   'observations': len(observations), 'connections': len(connections)}
assert register_counts == {'assets': 5, 'openings': 5, 'observations': 13, 'connections': 20}
summary = {'rows': register_counts,
           'geographicPositionsChecked': len(features),
           'maximumHorizontalAngularDifferenceDegrees': max(errors), 'kmlPlacemarks': len(placemarks),
           'dxfEntities': dxf_counts, 'dxfAuditErrorsOrFixes': 0}
print(json.dumps(summary, indent=2))
