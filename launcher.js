#!/usr/bin/env node
const { spawn, exec } = require('child_process');
const fs = require('fs');
const path = require('path');
const https = require('https');
const http = require('http');

const dir = path.dirname(process.execPath || __dirname);
process.chdir(dir);

console.log('Maistro Portable');
console.log('Folder:', process.cwd());

function openBrowser(url) {
  const cmd = process.platform === 'win32' ? `start "" "${url}"` : process.platform === 'darwin' ? `open "${url}"` : `xdg-open "${url}"`;
  exec(cmd);
}

function fetchText(url) {
  return new Promise((resolve, reject) => {
    const lib = url.startsWith('https') ? https : http;
    lib.get(url, res => {
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => resolve(data));
    }).on('error', reject);
  });
}

async function checkUpdate() {
  try {
    console.log('Checking for updates...');
    const remote = await fetchText('https://raw.githubusercontent.com/spellstackstudios/maistro-live/main/version.json');
    const remoteRev = JSON.parse(remote).rev;
    let localRev = 'unknown';
    try { localRev = JSON.parse(fs.readFileSync('version.json', 'utf8')).rev; } catch {}
    if (remoteRev !== localRev) {
      console.log(`Update available: ${localRev} -> ${remoteRev}`);
      // Simple update: re-download key files
      const files = ['index.html', 'maistro-setup.mjs', 'version.json', 'START-MAISTRO.bat'];
      for (const f of files) {
        try {
          const content = await fetchText(`https://raw.githubusercontent.com/spellstackstudios/maistro-live/main/${f}`);
          fs.writeFileSync(f, content);
          console.log('Updated', f);
        } catch (e) { console.log('Could not update', f); }
      }
      console.log('Update complete. Restarting launcher...');
      // Relaunch self
      spawn(process.execPath, process.argv.slice(1), { detached: true, stdio: 'ignore' }).unref();
      process.exit(0);
    } else {
      console.log('Up to date:', remoteRev);
    }
  } catch (e) {
    console.log('Update check failed (offline?). Continuing...');
  }
}

function startBridge() {
  const bridgeDir = path.join(dir, 'maistro-bridge');
  if (!fs.existsSync(bridgeDir)) {
    console.log('First run: setting up...');
    const setup = spawn('node', ['maistro-setup.mjs', '--out', 'maistro-bridge'], { stdio: 'inherit' });
    setup.on('close', () => {
      if (fs.existsSync('index.html')) {
        fs.copyFileSync('index.html', path.join(bridgeDir, 'maistro.html'));
      }
      run();
    });
  } else {
    if (fs.existsSync('index.html') && !fs.existsSync(path.join(bridgeDir, 'maistro.html'))) {
      fs.copyFileSync('index.html', path.join(bridgeDir, 'maistro.html'));
    }
    run();
  }
}

function run() {
  console.log('Starting bridge...');
  setTimeout(() => openBrowser('http://127.0.0.1:8787'), 1200);
  const br = spawn('node', ['maistro-bridge/maistro-bridge.mjs'], { stdio: 'inherit' });
  br.on('close', () => process.exit(0));
}

(async () => {
  await checkUpdate();
  startBridge();
})();
