/* Build the conversion page's local engine snapshot and enforce the project file limit. */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { gzipSync, gunzipSync } = require('node:zlib');

const root = path.resolve(__dirname, '..');
const maxFiles = 19;
const check = process.argv.includes('--check');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');

function countFiles(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).reduce((total, entry) => {
    if (directory === root && entry.name === '.git') return total;
    return total + (entry.isDirectory() ? countFiles(path.join(directory, entry.name)) : 1);
  }, 0);
}

const fileCount = countFiles(root);
if (fileCount > maxFiles) {
  throw new Error(`Spartan Drill has ${fileCount} files. The maximum is ${maxFiles}.`);
}

const loader = read('js/mods.js');
const start = loader.indexOf('const engineScripts=');
const end = loader.indexOf('const engineDependencies=', start);
if (start < 0 || end < 0) throw new Error('Could not find the engine source list in js/mods.js.');
const { engineFiles, engineSourceGroups, splitEngineSources, splitEngineStyle } = vm.runInNewContext(
  loader.slice(start, end) + '\n({engineFiles,engineSourceGroups,splitEngineSources,splitEngineStyle});'
);

const groupedSources = Object.assign(
  splitEngineStyle(read('style.css')),
  ...Object.keys(engineSourceGroups).map(name => splitEngineSources(read(name)))
);
for (const name of [...Object.values(engineSourceGroups).flat(), ...engineFiles.filter(name => name.endsWith('.webp'))]) {
  if (!Object.hasOwn(groupedSources, name)) throw new Error('Missing embedded engine source ' + name);
}
const files = Object.fromEntries(engineFiles.map(name => [name, groupedSources[name] ?? read(name)]));
const source = JSON.stringify(files);
const output = 'conversion.html';
const page = read(output);
const snapshotTag = /(<script type="text\/plain" id="sd-engine-source">\n)[A-Za-z0-9+/=]*\n?(<\/script>)/;
const tag = page.match(snapshotTag);
if (!tag) throw new Error('Could not find the engine snapshot in ' + output + '.');
if (check) {
  const stored = tag[0].split('\n')[1];
  if (!stored || gunzipSync(Buffer.from(stored, 'base64')).toString('utf8') !== source) {
    throw new Error('The engine snapshot is out of date. Run node tools/build-engine-source.cjs.');
  }
} else {
  const snapshot = gzipSync(source, { level: 9 }).toString('base64');
  const updated = page.replace(snapshotTag, (_, open, close) => open + snapshot + '\n' + close);
  fs.writeFileSync(path.join(root, output), updated);
}
console.log(`${fileCount}/${maxFiles} project files. Engine snapshot ${check ? 'verified' : 'updated'}.`);
