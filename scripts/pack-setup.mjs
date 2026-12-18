// Packs bridge/, unity/ and unreal-plugin/ into maistro-setup.mjs:  npm run pack
// With --check it only tells you whether maistro-setup.mjs is up to date.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), at = (...p) => path.join(ROOT, ...p);
const text = f => fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const rev = JSON.parse(text(at('version.json'))).rev, F = {};
const put = (name, file) => { F[name] = /\.png$/.test(file) ? { b64: fs.readFileSync(file).toString('base64') } : text(file); };
const walk = d => fs.readdirSync(at(d), { withFileTypes: true }).sort((a, b) => a.name < b.name ? -1 : 1).forEach(e => { if (e.name === '__pycache__') return; const p = d + '/' + e.name; e.isDirectory() ? walk(p) : put(p, at(p)); });
for (const f of fs.readdirSync(at('bridge')).filter(f => /\.[cm]js$/.test(f)).sort()) put(f, at('bridge/' + f)); put('README.txt', at('bridge/README.txt')); put('MaistroUnityBridge.cs', at('unity/MaistroUnityBridge.cs')); walk('unreal-plugin');
const u = 'unreal-plugin/Maistro/Maistro.uplugin'; F[u] = F[u].replace(/"VersionName": "[^"]*"/, '"VersionName": "' + rev + '"'); // the plugin always has the app's version
const made = text(at('scripts/setup-template.mjs')).replace('{/*FILES*/}', () => JSON.stringify(F)), same = fs.existsSync(at('maistro-setup.mjs')) && text(at('maistro-setup.mjs')) === made && text(at(u)) === F[u];
if (process.argv.includes('--check')) { console.log(same ? 'PASS maistro-setup.mjs is up to date' : 'FAIL maistro-setup.mjs is out of date. Run: npm run pack'); process.exit(same ? 0 : 1); }
fs.writeFileSync(at(u), F[u]); fs.writeFileSync(at('maistro-setup.mjs'), made); console.log('Packed ' + Object.keys(F).length + ' files into maistro-setup.mjs (' + Math.round(made.length / 1024) + ' KB)');
