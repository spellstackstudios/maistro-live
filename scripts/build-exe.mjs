// Builds dist/Maistro.exe, dist/latest.json and dist/MaistroUnrealPlugin.zip:  npm ci && npm run build
// The exe is the Node you run this with, plus launcher.js and the app files inside it (Node "single executable application").
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { rcedit } from 'rcedit';
import postject from 'postject';
import { buildWindow } from './build-window.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const ASSETS = ['index.html', 'maistro-setup.mjs', 'manifest.json', 'icon.png', 'icon-192.png', 'icon-512.png'];
const rootRev = () => JSON.parse(fs.readFileSync(path.join(ROOT, 'version.json'), 'utf8')).rev;

// Node's own signature stops matching once the file changes, and a broken signature looks worse to Windows than none.
function stripSignature(file) {
  const b = fs.readFileSync(file), pe = b.readUInt32LE(0x3c), dir = pe + 24 + 112 + 4 * 8; // PE32+ security directory
  const at = b.readUInt32LE(dir), size = b.readUInt32LE(dir + 4);
  if (!at) return;
  if (at + size !== b.length) throw new Error('unexpected signature position');
  b.writeBigUInt64LE(0n, dir);
  fs.writeFileSync(file, b.subarray(0, at));
}

// Windows opens a black console for a console program. This number says it is a window program instead.
function noConsole(file) {
  const b = fs.readFileSync(file);
  b.writeUInt16LE(2, b.readUInt32LE(0x3c) + 24 + 68);
  fs.writeFileSync(file, b);
}

function pngToIco(png) {
  const h = Buffer.alloc(22), w = png.readUInt32BE(16), t = png.readUInt32BE(20);
  h.writeUInt16LE(1, 2); h.writeUInt16LE(1, 4); h[6] = w; h[7] = t; h.writeUInt16LE(1, 10); h.writeUInt16LE(32, 12);
  h.writeUInt32LE(png.length, 14); h.writeUInt32LE(22, 18);
  return Buffer.concat([h, png]);
}

export async function build(out, rev = rootRev()) {
  const tmp = path.join(out, 'tmp'), exe = path.join(out, 'Maistro.exe');
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(tmp, { recursive: true });

  const version = path.join(tmp, 'version.json'), blob = path.join(tmp, 'app.blob'), config = path.join(tmp, 'sea.json'), ico = path.join(tmp, 'icon.ico');
  fs.writeFileSync(version, JSON.stringify({ rev }));
  fs.writeFileSync(ico, pngToIco(fs.readFileSync(path.join(ROOT, 'icon-192.png'))));
  const win = await buildWindow(path.join(tmp, 'window'), ico);
  fs.writeFileSync(config, JSON.stringify({
    main: path.join(ROOT, 'launcher.js'), output: blob, disableExperimentalSEAWarning: true,
    assets: { 'version.json': version, ...Object.fromEntries(ASSETS.map(f => [f, path.join(ROOT, f)])), ...win }
  }));
  execFileSync(process.execPath, ['--experimental-sea-config', config], { stdio: 'inherit' });

  fs.copyFileSync(process.execPath, exe);
  stripSignature(exe);
  noConsole(exe);
  const n = rev.split('.').map(Number).join('.');
  await rcedit(exe, {
    icon: ico, 'file-version': n, 'product-version': n,
    'version-string': { ProductName: 'Maistro', FileDescription: 'Maistro', CompanyName: 'Spell Stack Studios', InternalName: 'Maistro', OriginalFilename: 'Maistro.exe', LegalCopyright: 'Contains Node.js (nodejs.org)' }
  });
  await postject.inject(exe, 'NODE_SEA_BLOB', fs.readFileSync(blob), { sentinelFuse: 'NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2' });
  fs.rmSync(tmp, { recursive: true, force: true });

  const got = execFileSync(exe, ['--version'], { encoding: 'utf8' }).trim();
  if (got !== rev) throw new Error(`built exe reports ${got}, expected ${rev}`);
  const data = fs.readFileSync(exe);
  fs.writeFileSync(path.join(out, 'latest.json'), JSON.stringify({ rev, size: data.length, sha256: crypto.createHash('sha256').update(data).digest('hex') }) + '\n');
  console.log(`Built ${exe} ${rev} (${(data.length / 1048576).toFixed(0)} MB)`);
  return exe;
}

// Only for people who want to add the Unreal plugin by hand. Maistro.exe already contains it and adds it for you.
export function zipPlugin(out) {
  const zip = path.join(out, 'MaistroUnrealPlugin.zip');
  execFileSync(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe'), ['-a', '-c', '-f', zip, '--exclude', '__pycache__', '-C', path.join(ROOT, 'unreal-plugin'), 'Maistro']);
  console.log('Built ' + zip);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) { const out = path.join(ROOT, 'dist'); await build(out); zipPlugin(out); }
