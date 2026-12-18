// Compiles window/MaistroWindow.cs with the C# compiler that is part of Windows. Microsoft's WebView2 files come from nuget.org, one fixed version.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), WIN = process.env.SystemRoot || 'C:\\Windows';
const VERSION = '1.0.4402.50', SHA256 = 'ce932a5fc2e49a050839434eec3d31f8ff0b7cb8e2ffcc79cb541b256f4b1f2b';
const DLLS = { 'Microsoft.Web.WebView2.Core.dll': 'lib/net462/', 'Microsoft.Web.WebView2.WinForms.dll': 'lib/net462/', 'WebView2Loader.dll': 'runtimes/win-x64/native/' };
const FILES = ['MaistroWindow.exe', ...Object.keys(DLLS), 'WebView2-LICENSE.txt']; // the same list is in launcher.js

async function webview2() {
  const dir = path.join(ROOT, 'node_modules', '.cache', 'webview2-' + VERSION), zip = path.join(dir, 'package.zip');
  if (fs.existsSync(path.join(dir, 'ok'))) return dir;
  const r = await fetch(`https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/${VERSION}/microsoft.web.webview2.${VERSION}.nupkg`);
  if (!r.ok) throw new Error('nuget.org answered HTTP ' + r.status);
  const b = Buffer.from(await r.arrayBuffer());
  if (crypto.createHash('sha256').update(b).digest('hex') !== SHA256) throw new Error('the WebView2 package is not the expected one');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(zip, b);
  execFileSync(path.join(WIN, 'System32', 'tar.exe'), ['-xf', zip, '-C', dir, 'LICENSE.txt', ...Object.entries(DLLS).map(([f, d]) => d + f)]);
  fs.writeFileSync(path.join(dir, 'ok'), '');
  return dir;
}

// Returns { name: path } of the files that go inside Maistro.exe.
export async function buildWindow(out, ico) {
  const w = await webview2();
  fs.mkdirSync(out, { recursive: true });
  for (const [f, d] of Object.entries(DLLS)) fs.copyFileSync(path.join(w, d, f), path.join(out, f));
  fs.copyFileSync(path.join(w, 'LICENSE.txt'), path.join(out, 'WebView2-LICENSE.txt'));
  execFileSync(path.join(WIN, 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe'), [
    '/nologo', '/target:winexe', '/platform:x64', '/optimize+', '/codepage:65001', '/out:MaistroWindow.exe', '/win32icon:' + ico,
    '/win32manifest:' + path.join(ROOT, 'window', 'app.manifest'), '/resource:' + path.join(ROOT, 'icon-192.png') + ',logo',
    '/r:Microsoft.Web.WebView2.Core.dll', '/r:Microsoft.Web.WebView2.WinForms.dll', path.join(ROOT, 'window', 'MaistroWindow.cs')
  ], { cwd: out, stdio: 'inherit' });
  return Object.fromEntries(FILES.map(f => [f, path.join(out, f)]));
}
