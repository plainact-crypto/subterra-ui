'use strict';

const {createHash} = require('node:crypto');
const {execFileSync} = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const root = path.resolve(__dirname, '..');

// Resolve pinned source in the parent. Assessment workers only receive isolated source files.
function withPinnedEngine(revision, records, use) {
  if (!/^[a-f0-9]{40}$/.test(revision)) throw Error('Expected an exact engine commit');
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'subterra-pinned-'));
  try {
    const sources = [];
    const files = records.map(record => {
      if (!/^[a-zA-Z0-9-]+\.js$/.test(record.path)) throw Error('Invalid engine source path');
      const bytes = execFileSync('git', ['show', revision + ':' + record.path], {cwd: root});
      const sha256 = createHash('sha256').update(bytes).digest('hex');
      if (record.sha256 && sha256 !== record.sha256) throw Error('SHA-256 mismatch: ' + record.path);
      sources.push({path: record.path, sha256});
      const file = path.join(directory, record.path);
      fs.writeFileSync(file, bytes);
      return file;
    });
    return use(files, sources);
  } finally {
    fs.rmSync(directory, {recursive: true, force: true});
  }
}
module.exports = {withPinnedEngine};
