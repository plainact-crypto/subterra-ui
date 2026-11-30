'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { chromium, devices } = require('playwright');
const { engine, fixture, declaration, frame, date } = require('./task-08-fixture.cjs');

const root = path.resolve(__dirname, '..');
const output = path.resolve(process.env.SUBTERRA_TASK11_ARTIFACTS ?? '/tmp/subterra-task11-release');
const runtime = engine();
const { KEY } = runtime.SubterraProjectStorage;
const scenario = fixture(runtime, { acquired: false });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const mount = '/subterra-review/';
const gnssRef = 'TASK 08 fixture position E, synthetic GNSS transfer, no receiver used';
const form = (page, name) => page.locator('[data-form="' + name + '"]');
const button = (page, name) => page.getByRole('button', { name, exact: true });
const snapshotBytes = page => page.evaluate(key => localStorage.getItem(key), KEY);
const project = async page => JSON.parse(await snapshotBytes(page));
const csvField = value => '"' + String(value ?? '').replaceAll('"', '""') + '"';

async function fill(formElement, values) {
  for (const [name, value] of Object.entries(values)) {
    const input = formElement.locator('[name="' + name + '"]');
    if (await input.evaluate(el => el.tagName) === 'SELECT') await input.selectOption(value);
    else await input.fill(value);
  }
}

function coverCsv() {
  const S = runtime.SubterraSurvey;
  const header = 'id,observationId,x,y,z,sourceClass,sourceFrameId,sourceFrameVersion,horizontalUnit,verticalUnit,' +
    'sigmaXY,sigmaZ,uncertaintyUnit,horizontalUncertaintyDefinition,verticalUncertaintyDefinition,method,evidenceRef,observedAt';
  const rows = scenario.manholes.map(({ id, cover }) => {
    const gnss = id === 'E', { x, y, z } = cover.raw, { horizontal, vertical } = cover.uncertainty;
    return [id, cover.observationId, x, y, z, 'SIMULATED', frame.id, frame.version, 'm', 'm',
      gnss ? null : horizontal.value, gnss ? null : vertical.value, 'm', S.HORIZONTAL, S.VERTICAL,
      gnss ? 'GNSS' : cover.method, gnss ? gnssRef : cover.evidenceRef, cover.observedAt].map(csvField).join(',');
  });
  return [header, ...rows].join('\n') + '\n';
}

async function main() {
  await fs.mkdir(output, { recursive: true });
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'subterra-task11-'));
  const requests = [], pageErrors = [];
  let serverClosedToClients = false, context;
  const server = http.createServer(async (req, res) => {
    if (serverClosedToClients) { req.socket.destroy(); return; }
    const url = new URL(req.url, 'http://localhost');
    if (!url.pathname.startsWith(mount)) { res.writeHead(404).end(); return; }
    const file = path.resolve(root, url.pathname.slice(mount.length) || 'index.html');
    if (!file.startsWith(root + path.sep)) { res.writeHead(404).end(); return; }
    try {
      const bytes = await fs.readFile(file);
      res.writeHead(200, { 'Content-Type': types[path.extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' });
      res.end(bytes);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const url = 'http://127.0.0.1:' + server.address().port + mount;
  const launch = { executablePath: process.env.SUBTERRA_CHROMIUM_PATH, args: ['--no-sandbox'], acceptDownloads: true };
  const monitor = page => {
    page.on('pageerror', error => pageErrors.push(error.message));
    page.on('request', request => requests.push(request.url()));
    page.on('dialog', dialog => dialog.accept());
  };
  const capture = async (page, locator, name) => {
    await locator.evaluate(el => el.scrollIntoView({ block: 'start' }));
    await page.screenshot({ path: path.join(output, name), animations: 'disabled' });
  };
  try {
    context = await chromium.launchPersistentContext(profile, { ...launch, viewport: { width: 1440, height: 1024 } });
    let page = context.pages()[0];
    monitor(page);
    await page.goto(url);
    await page.getByText('Offline workspace ready', { exact: true }).waitFor();
    assert.ok(await page.evaluate(() => navigator.serviceWorker.controller));
    const shell = await page.evaluate(async () => {
      const entries = [];
      for (const name of await caches.keys()) {
        const cache = await caches.open(name);
        entries.push({ name, urls: (await cache.keys()).map(req => req.url) });
      }
      const required = [...Array.from(document.querySelectorAll('script[src]'), el => el.src),
        document.querySelector('link[rel=stylesheet]').href, new URL('index.html', location.href).href,
        ...['data/field-catalog-v2.json?v=2.0', 'data/demo/Ridgeway_Gravity_15.json?v=1',
          'data/demo/NCSF_87_MH_Pipe56_Four_Rounds.json?v=2.1'].map(file=>new URL(file,location.href).href)];
      return { entries, required };
    });
    assert.equal(shell.entries.length, 1);
    assert.deepEqual(shell.entries[0].urls.sort(), shell.required.sort());
    const browserVersion = await page.evaluate(() => navigator.userAgent);
    const browserBuild = context.browser()?.version() ?? browserVersion;
    console.log('PASS AT-11-01 — current release shell served under a subpath caches all ' + shell.required.length + ' required assets');

    await button(page, 'Start Real Project').click();
    await fill(form(page, 'create'), { name: 'SUBTERRA TASK 11 synthetic demonstration', crs: frame.horizontalCrs,
      frameId: frame.id, frameVersion: frame.version, horizontalDatum: frame.horizontalDatum,
      verticalKind: frame.verticalKind, verticalDatum: frame.verticalReference, northReference: frame.northReference,
      surveyControlId: frame.surveyControlId });
    await button(page, 'Create Field Survey Project').click();
    assert.deepEqual((await project(page)).survey.frames[0], { ...frame, registry: 'subterra-metric-crs/1' });
    const stationCsv = coverCsv();
    await page.locator('#importStation').setInputFiles({ name: 'synthetic-cover-transfer.csv', mimeType: 'text/csv',
      buffer: Buffer.from(stationCsv) });
    await page.getByText(/5 survey observations imported/).waitFor();
    const gnss = (await project(page)).manholes.find(m => m.id === 'E').cover;
    assert.equal(gnss.sourceClass, 'SIMULATED');
    assert.equal(gnss.method, 'GNSS');
    assert.equal(gnss.evidenceRef, gnssRef);
    assert.equal(gnss.observedAt, date);
    assert.equal(gnss.normalized.x, 500080);
    assert.equal(gnss.calculationStatus, 'METRIC_COMPATIBLE');
    assert.deepEqual(gnss.uncertainty, { horizontal: null, vertical: null, covariance: null, groupId: null });
    assert.equal((await project(page)).manholes[0].cover.uncertainty.horizontal.value, .03);
    await fs.writeFile(path.join(output, 'synthetic-cover-transfer.csv'), stationCsv);
    await button(page, 'Confirm All Visible Manholes Surveyed').click();
    await button(page, '2 · Field Verification').click();
    for (const { id, openings: [opening] } of scenario.manholes) {
      const data = { manholeId: id, id: opening.id, role: opening.role, diameterMm: '250', material: 'PVC',
        sourceClass: 'SIMULATED', evidenceRef: 'TASK 08 synthetic opening inventory' };
      await fill(form(page, 'opening'), data);
      await button(page, 'Register Visible Opening').click();
      await page.locator('.opening-group').filter({ has: page.getByText(id, { exact: true }) })
        .getByRole('button', { name: 'Mark All Visible Openings Recorded', exact: true }).click();
    }
    for (const item of scenario.points.filter(row => ['A', 'B', 'C', 'D'].includes(row.assetId))) {
      const { x, y, z } = item.raw;
      await fill(form(page, 'point'), { kind: item.kind, manholeId: item.assetId,
        openingRef: item.openingId ? JSON.stringify([item.assetId, item.openingId]) : '',
        method: item.method, x: String(x), y: String(y), z: String(z),
        sourceFrameChoice: JSON.stringify(item.sourceFrame), observedAt: item.observedAt,
        sourceClass: item.sourceClass, sigmaXY: String(item.uncertainty.horizontal.value),
        sigmaZ: String(item.uncertainty.vertical.value), evidenceRef: item.evidenceRef });
      await button(page, 'Record XYZ Observation').click();
      await page.getByText('XYZ measurement recorded with method and precision.', { exact: true }).waitFor();
    }
    const surveyed = await project(page);
    assert.equal(surveyed.manholes.filter(m => m.inventoryComplete).length, 5);
    assert.equal(surveyed.points.length, 7);
    console.log('PASS AT-11-02 — new metric project accepted five synthetic covers and openings, with GNSS source, frame, time and unknown uncertainty retained through CSV');

    await button(page, '5 · Network').click();
    await page.getByText('Project engineering declarations', { exact: true }).click();
    await form(page, 'engineering-declaration').locator('[name=declaration]').fill(JSON.stringify(declaration(surveyed), null, 2));
    await button(page, 'Record engineering declaration').click();
    const inference = page.locator('[data-engineering-panel]');
    await inference.locator('[data-engineering-state]').getByText('unresolved', { exact: true }).waitFor();
    await inference.getByText(/Next measurement ·.*invert/i).waitFor();
    await capture(page, inference, '01-unresolved-and-follow-up.png');
    const start = await project(page);
    await fs.writeFile(path.join(output, 'synthetic-demo-start.json'), JSON.stringify(start, null, 2) + '\n');

    serverClosedToClients = true;
    await context.setOffline(true);
    await page.reload();
    assert.equal(await page.evaluate(() => navigator.onLine), false);
    await assert.rejects(page.evaluate(input => fetch(input), url + 'network-check'), /Failed to fetch/);
    await button(page, '5 · Network').click();
    await button(page, 'Open recommended capture').click();
    const followUp = form(page, 'checklist-capture');
    await fill(followUp, { x: '500060', y: '4000000', z: '97.1', sourceClass: 'SIMULATED',
      sourceFrameChoice: JSON.stringify(gnss.sourceFrame), method: 'TOTAL_STATION',
      evidenceRef: 'TASK 08 synthetic follow-up invert', observedAt: date, sigmaXY: '0.03', sigmaZ: '0.02' });
    await followUp.getByRole('button', { name: 'Record Checklist XYZ', exact: true }).click();
    await page.getByText('Observation captured. Document its independent bound if available.', { exact: true }).waitFor();
    const invert = (await project(page)).points.find(p => p.assetId === 'B' && p.pointDefinition === 'PIPE_INVERT');
    assert.equal(invert.normalized.z, 97.1);
    await page.getByText('Document an observation bound', { exact: true }).click();
    const bound = form(page, 'engineering-bound');
    await fill(bound, { observationId: invert.observationId, XLow: '500060', XHigh: '500060',
      YLow: '4000000', YHigh: '4000000', ZLow: '97.1', ZHigh: '97.1',
      author: 'Analytical fixture steward', reference: 'TASK 08 synthetic exact bound, independent of reported sigma' });
    await button(page, 'Record bounded domain').click();
    await inference.locator('[data-engineering-state]').getByText('inferred unique within model', { exact: true }).waitFor();
    await inference.getByText('Model assumptions, alternatives and verification', { exact: true }).click();
    await inference.getByText('Conditional connection · C / P', { exact: true }).waitFor();
    await inference.getByText(/Physical verification.*unresolved|Physical verification.*unverified/i).waitFor();
    await inference.getByText(/model exclusions/).waitFor();
    await capture(page, inference, '02-conditional-and-exclusions.png');
    await button(page, 'Freeze engineering assessment').click();
    const frozenProject = await project(page);
    const [archive] = frozenProject.engineeringAssessments;
    assert.ok(archive.inputHash && archive.resultHash);
    await button(page, 'Replay ' + archive.id).click();
    await inference.getByText('Frozen assessment ' + archive.id, { exact: true }).waitFor();
    assert.deepEqual((await project(page)).engineeringAssessments[0], archive);
    console.log('PASS AT-11-03 — offline follow-up changed unresolved to unique within declared model, with exclusions and physical verification separated, then replayed the archive');

    await button(page, '6 · Geometry & Depth').click();
    const candidate = JSON.stringify(['PORT_HYPOTHESIS', JSON.stringify(['PORT', 'A', 'P']), JSON.stringify(['PORT', 'C', 'P'])]);
    const groundIds = frozenProject.points.filter(p => p.pointDefinition === 'GROUND_SURFACE_POINT').map(p => p.observationId);
    await fill(form(page, 'geometry'), { candidateId: candidate, reference: 'INTERNAL_INVERT', scenario: 'straight',
      surfaceMode: 'LINEAR_PROFILE', surfaceDoc: 'TASK 08 synthetic surface sample interpolation', sampleIds: JSON.stringify(groundIds) });
    await button(page, 'Calculate Geometry').click();
    await page.locator('[data-geometry=profile]').waitFor();
    await button(page, '7 · Deliverables').click();
    const downloads = {};
    for (const [label, extension] of [['Export JSON', '.json'], ['Download Versioned Backup', '_backup.json'],
      ['Assets CSV', '_assets.csv'], ['Openings CSV', '_openings.csv'], ['Observations CSV', '_observations.csv'],
      ['Connections CSV', '_connections.csv'], ['GeoJSON', '.geojson'], ['KML', '.kml'],
      ['Plan and 3D DXF', '_plan.dxf'], ['Profile DXF', '_profile.dxf']]) {
      const event = page.waitForEvent('download');
      await button(page, label).click();
      const item = await event;
      const bytes = await fs.readFile(await item.path());
      assert.ok(item.suggestedFilename().endsWith(extension) && bytes.length > 20);
      await fs.writeFile(path.join(output, item.suggestedFilename()), bytes);
      downloads[extension] = bytes;
    }
    assert.deepEqual(JSON.parse(downloads['.json']), frozenProject);
    const backup = JSON.parse(downloads['_backup.json']);
    assert.deepEqual(backup.project, frozenProject);
    assert.equal(backup.projectSha256.length, 64);
    assert.match(downloads['_observations.csv'].toString(), /GNSS.*synthetic GNSS transfer/);
    assert.match(downloads['_connections.csv'].toString(), /CONDITIONAL_INFERENCES/);
    assert.equal(JSON.parse(downloads['.geojson']).type, 'FeatureCollection');
    assert.match(downloads['.kml'].toString(), /<kml\b/);
    await page.evaluate(() => { window.print = () => { document.body.dataset.printInvoked = 'true'; }; });
    await button(page, 'Print Plan and Profile').click();
    assert.equal(await page.locator('body').getAttribute('data-print-invoked'), 'true');
    await page.emulateMedia({ media: 'print' });
    const print = page.locator('#engineering-print');
    await print.waitFor();
    assert.match(await print.innerText(), /Observed points · calculated levels and surface · dashed conditional geometry · unresolved gaps/);
    assert.ok(await print.locator('.geo-hypothesis.geo-invert').count() > 0);
    const pdf = await page.pdf({ path: path.join(output, 'engineering-plan-profile.pdf'), preferCSSPageSize: true, printBackground: true });
    assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
    await page.screenshot({ path: path.join(output, '03-print-preview.png'), animations: 'disabled' });
    console.log('PASS AT-11-04 — ten offline downloads and Chromium plan/profile PDF generated; native and backup JSON retained the GNSS record and archive');

    const saved = await snapshotBytes(page);
    await context.close();
    context = await chromium.launchPersistentContext(profile, { ...devices['Pixel 7'], ...launch });
    await context.setOffline(true);
    page = context.pages()[0];
    monitor(page);
    await page.goto(url);
    assert.equal(await page.evaluate(() => navigator.onLine), false);
    await page.getByRole('heading', { name: frozenProject.name, exact: true }).waitFor();
    assert.equal(await snapshotBytes(page), saved);
    async function restore(bytes) {
      await page.locator('#importProject').setInputFiles({ name: 'synthetic-versioned-backup.json',
        mimeType: 'application/json', buffer: bytes });
    }
    await restore(Buffer.from(JSON.stringify({ ...backup, projectSha256: 'invalid' })));
    await page.locator('#notification').getByText(/integrity/i).waitFor();
    assert.equal(await snapshotBytes(page), saved);
    await restore(downloads['_backup.json']);
    await page.getByText('SUBTERRA v2 project imported', { exact: true }).waitFor();
    assert.deepEqual((await project(page)).engineeringAssessments[0], archive);
    assert.deepEqual((await project(page)).manholes.find(m => m.id === 'E').cover, gnss);
    for (const tab of ['5 · Network', '3 · Field Survey Checklist', '7 · Deliverables']) {
      await button(page, tab).click();
      const { viewport, pageWidth } = await page.evaluate(() =>
        ({ viewport: innerWidth, pageWidth: document.documentElement.scrollWidth }));
      assert.ok(pageWidth <= viewport + 1, tab + ' spills horizontally: ' + pageWidth + ' px within ' + viewport + ' px');
    }
    await capture(page, page.locator('[data-deliverables]'), '04-mobile-offline-deliverables.png');
    assert.ok(requests.every(request => !/HOLDOUT|validation-reference/.test(request)));
    assert.deepEqual(pageErrors, []);
    const evidence = { browserBuild, mobileEmulation: 'Pixel 7', viewport: page.viewportSize(), browserOffline: true,
      deniedServerRequests: true, shellCache: shell.entries[0].name, shellAssets: shell.required.length,
      observations: frozenProject.points.length + frozenProject.manholes.length, coverCount: 5, openingCount: 5, gnssSourceClass: gnss.sourceClass,
      gnssMethod: gnss.method, gnssUncertainty: gnss.uncertainty, archiveId: archive.id, archiveInputHash: archive.inputHash,
      archiveResultHash: archive.resultHash, downloads: Object.keys(downloads).length, pdfBytes: pdf.length,
      invalidBackupRejected: true, verifiedBackupRestored: true, historicalReferenceRequests: 0, pageErrors };
    await fs.writeFile(path.join(output, 'release-demo-evidence.json'), JSON.stringify(evidence, null, 2) + '\n');
    console.log('PASS AT-11-05 — Chromium restarted offline in 412 px touch emulation, rejected a modified backup and restored the valid backup');
  } finally {
    if (context) await context.close();
    await new Promise(resolve => server.close(resolve));
    await fs.rm(profile, { recursive: true, force: true });
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
