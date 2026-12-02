// Adds a version to the in-app changelog (src/changelog.json), newest first; the same version again replaces its entry.
// Usage: node scripts/changelog.cjs <version> "First change | Second change | ..."
const fs = require('fs');
const path = require('path');

const [version, notesArg = ''] = process.argv.slice(2);
if (!version) throw new Error('Usage: node scripts/changelog.cjs <version> "a | b"');
const file = path.join(__dirname, '..', 'src', 'changelog.json');
let log = [];
try {
  log = JSON.parse(fs.readFileSync(file, 'utf8'));
} catch {}
const notes = notesArg.split(/\s*\|\s*/).map((n) => n.trim()).filter(Boolean);
const d = new Date();
const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
log = [{ version, date, notes }, ...log.filter((e) => e && e.version && e.version !== version)];
fs.writeFileSync(file, JSON.stringify(log, null, 2) + '\n');
console.log(`Changelog: ${version}, ${notes.length} line(s)`);
