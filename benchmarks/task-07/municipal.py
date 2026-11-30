#!/usr/bin/env python3
"""Prepare a bounded GIS comparison from separately downloaded ArcGIS snapshots."""
import argparse
from collections import Counter
from hashlib import sha256
import json
import math
import subprocess
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
MANIFEST = Path(__file__).with_name('source-manifest.json')
DOWNLOADS = {'observations': ('manhole-count', 'manhole-all'),
             'reference': ('pipe-count', 'pipe-rows-0', 'pipe-rows-2000')}


def case_id(version):
    return 'municipal-gis-first-100' if version == 1 else 'municipal-gis-eligible-pool'


def read(path):
    return json.loads(path.read_bytes())


def write(path, value):
    path.write_text(json.dumps(value, indent=2, allow_nan=False) + '\n', encoding='utf-8')


def fingerprint(path):
    return sha256(path.read_bytes()).hexdigest()


def text(value):
    return value.strip() if isinstance(value, str) else ''


def features(path, expected_count, more_expected=False):
    raw = read(path)
    rows = raw.get('features', [])
    if raw.get('error') or bool(raw.get('exceededTransferLimit')) != more_expected or len(rows) != expected_count:
        raise ValueError(f'Incomplete source response: {path}')
    if (raw.get('spatialReference') or {}).get('latestWkid') not in (None, 2272):
        raise ValueError(f'Unexpected horizontal source CRS: {path}')
    ids = [row['attributes']['OBJECTID'] for row in rows]
    if sorted(set(ids)) != ids:
        raise ValueError(f'Source is not ordered by unique OBJECTID: {path}')
    return rows


def download(args):
    manifest = read(MANIFEST)['sources']
    args.out.mkdir(parents=True, exist_ok=True)
    for name in DOWNLOADS[args.scope]:
        expected = manifest[name]
        output = args.out / name
        if output.is_file() and fingerprint(output) == expected['sha256']:
            continue
        if output.exists():
            raise ValueError(f'Existing snapshot differs from the recorded source: {output}')
        with tempfile.NamedTemporaryFile(dir=args.out) as tmp:
            subprocess.run(['curl', '--fail', '--silent', '--show-error', '--location',
                            '--max-time', '60', '--output', tmp.name, expected['url']], check=True)
            blob = Path(tmp.name).read_bytes()
            if sha256(blob).hexdigest() != expected['sha256']:
                raise ValueError(f'Live source bytes changed. A new evaluation version is required: {name}')
            output.write_bytes(blob)


def check_sources(paths):
    manifest = read(MANIFEST)['sources']
    for name, source in paths.items():
        if fingerprint(source) != manifest[name]['sha256']:
            raise ValueError(f'Source bytes differ from the recorded snapshot: {name}')


def observations(args):
    check_sources({'manhole-count': args.count, 'manhole-all': args.input})
    if read(args.input).get('spatialReference', {}).get('latestWkid') != 2272:
        raise ValueError('Municipal observation grid must carry EPSG:2272')
    rows = features(args.input, read(args.count)['count'])
    id_count = Counter(text(row['attributes'].get('STRUCT_ID')) for row in rows)
    eligible = []
    exclusions = Counter()
    for row in rows:
        attrs = row['attributes']
        identifier = text(attrs.get('STRUCT_ID'))
        position = row.get('geometry') or {}
        xy = [position.get(axis) for axis in ('x', 'y')]
        if not identifier:
            exclusions['blankStructureId'] += 1
        elif id_count[identifier] != 1:
            exclusions['nonuniqueStructureId'] += 1
        elif text(attrs.get('SEWER_TYPE')) != 'S':
            exclusions['notSanitaryCodeS'] += 1
        elif any(not isinstance(v, (int, float)) or not math.isfinite(v) for v in xy):
            exclusions['invalidXY'] += 1
        else:
            eligible.append([identifier, *xy])

    selected = eligible[:100] if args.version == 1 else eligible
    if len(selected) < 2:
        raise ValueError('Insufficient unique municipal GIS positions')
    out = args.out
    out.mkdir(parents=True, exist_ok=True)
    derived = out / 'observations.json'
    write(derived, {'schema': 'subterra-benchmark-observations/1', 'cases': {case_id(args.version): {
        'sourceClass': 'HISTORICAL_RECORD', 'surveyComplete': False, 'inventory': [],
        'frame': None, 'covers': [],
        'gisPlan': {'horizontalCrs': 'EPSG:2272', 'horizontalUnit': 'us-ft',
                    'evidenceRef': 'ArcGIS item 7cd5d90e2c5f4fa383d3f300a8c50e5b layer 1',
                    'positions': selected}
    }}})
    write(out / 'observation-seal.json', {
        'sourceSha256': fingerprint(args.input), 'derivedSha256': fingerprint(derived),
        'sourceRecords': len(rows), 'eligible': len(eligible), 'selected': len(selected),
        'excludedBySampleLimit': len(eligible) - len(selected), 'exclusions': dict(exclusions)
    })


def reference(args):
    check_sources({'pipe-count': args.count, 'pipe-rows-0': args.pages[0], 'pipe-rows-2000': args.pages[1]})
    out = args.out
    observed_file = out / 'observations.json'
    observation_hash = fingerprint(observed_file)
    if observation_hash != read(out / 'observation-seal.json')['derivedSha256']:
        raise ValueError('Observations changed after the freeze')
    scope = {r[0] for r in read(observed_file)['cases'][case_id(args.version)]['gisPlan']['positions']}
    expected = read(args.count)['count']
    if expected <= 2000 or expected > 4000:
        raise ValueError('Pipe count changed outside the frozen two-page fetch specification')
    rows = features(args.pages[0], 2000, more_expected=True) + features(args.pages[1], expected - 2000)
    ids = [row['attributes']['OBJECTID'] for row in rows]
    if sorted(set(ids)) != ids:
        raise ValueError('Pipe page overlap or out-of-order source records')
    counted = Counter()
    type_counts = Counter(text(row['attributes'].get('SEWER_TYPE')) or '(blank)' for row in rows)
    edges = set()
    codes = {'S'} if args.version == 1 else {'S', 'Sanitary'}
    for row in rows:
        a = row['attributes']
        ends = tuple(sorted(text(a.get(k)) for k in ('MH_ID_US', 'MH_ID_DS')))
        if text(a.get('SEWER_TYPE')) not in codes:
            counted['notSanitaryCodeS'] += 1
        elif not all(ends):
            counted['blankEndpoint'] += 1
        elif ends[0] == ends[1]:
            counted['selfLink'] += 1
        elif not set(ends) <= scope:
            counted['outsideSelectedScope'] += 1
        elif ends in edges:
            counted['collapsedParallelOrDuplicate'] += 1
        else:
            edges.add(ends)
    answer = out / 'reference.json'
    write(answer, {'schema': 'subterra-benchmark-reference/1', 'cases': {case_id(args.version): {
        'edges': None, 'assetEdges': sorted(edges),
        'assetReferenceScope': 'CLOSED_PUBLISHED_GIS_SCOPE' if args.version == 1 else 'PARTIAL_PUBLISHED_GIS_POSITIVES'
    }}})
    write(out / 'reference-audit.json', {
        'sourcePageSha256': [fingerprint(p) for p in args.pages], 'derivedSha256': fingerprint(answer),
        'sourceRecords': len(rows), 'scoredAssetEdges': len(edges), 'sewerTypeCounts': dict(type_counts),
        'exclusions': dict(counted)
    })
    protocol = read(ROOT / 'benchmarks/task-06/protocol-v2.json')
    protocol['evaluationVersion'] = f'TASK07-MUNICIPAL-GIS-v{args.version}'
    protocol['datasets'] = [{
        'id': case_id(args.version), 'kind': 'published', 'rankOpeningDirections': args.version >= 2,
        'input': {'path': str(observed_file.resolve()), 'sha256': observation_hash},
        'reference': {'path': str(answer.resolve()), 'sha256': fingerprint(answer)}
    }]
    write(out / 'protocol.json', protocol)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest='phase', required=True)
    fetch = sub.add_parser('download')
    fetch.add_argument('--out', type=Path, required=True)
    fetch.add_argument('--scope', choices=DOWNLOADS, required=True)
    fetch.set_defaults(function=download)
    for phase, function in [('observe', observations), ('reference', reference)]:
        phase_parser = sub.add_parser(phase)
        phase_parser.add_argument('--version', type=int, choices=(1, 2), required=True)
        phase_parser.add_argument('--out', type=Path, required=True)
        phase_parser.add_argument('--count', type=Path, required=True)
        phase_parser.set_defaults(function=function)
        if phase == 'observe':
            phase_parser.add_argument('--input', type=Path, required=True)
        else:
            phase_parser.add_argument('--pages', type=Path, nargs=2, required=True)
    options = parser.parse_args()
    options.function(options)
