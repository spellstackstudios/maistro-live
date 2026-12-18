#!/usr/bin/env node
// Simple Maistro launcher. Double-click the .exe or run with node.
const { spawn, exec } = require('child_process');
const fs = require('fs');
const path = require('path');
const http = require('http');

const dir = path.dirname(process.execPath || __dirname);
process.chdir(dir);

console.log('Maistro Portable Launcher');
console.log('Working in:', process.cwd());

function openBrowser(url) {
  const start = process.platform === 'win32' ? 'start' : process.platform === 'darwin' ? 'open' : 'xdg-open';
  exec(`${start} ${url}`);
}

function startBridge() {
  const bridgeDir = path.join(dir, 'maistro-bridge');
  if (!fs.existsSync(bridgeDir)) {
    console.log('First run: setting up bridge...');
    const setup = spawn('node', ['maistro-setup.mjs', '--out', 'maistro-bridge'], { stdio: 'inherit' });
    setup.on('close', () => {
      if (fs.existsSync('index.html') && !fs.existsSync(path.join(bridgeDir, 'maistro.html'))) {
        fs.copyFileSync('index.html', path.join(bridgeDir, 'maistro.html'));
      }
      runBridge();
    });
  } else {
    if (fs.existsSync('index.html') && !fs.existsSync(path.join(bridgeDir, 'maistro.html'))) {
      fs.copyFileSync('index.html', path.join(bridgeDir, 'maistro.html'));
    }
    runBridge();
  }
}

function runBridge() {
  console.log('Starting bridge on http://127.0.0.1:8787');
  console.log('Leave this window open. Close it to stop Maistro.');
  setTimeout(() => openBrowser('http://127.0.0.1:8787'), 1500);
  const br = spawn('node', ['maistro-bridge/maistro-bridge.mjs'], { stdio: 'inherit' });
  br.on('close', () => process.exit(0));
}

startBridge();
