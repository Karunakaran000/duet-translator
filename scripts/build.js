'use strict';

// Runs on Vercel before deploy (and optionally locally). It checks that every file the site
// needs is present, so a bad upload fails loudly here instead of showing a 404 to visitors.

const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const pub = path.join(root, 'public');
const required = ['index.html', '404.html', 'app.js', 'styles.css', 'sw.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png'];

const missing = required.filter((f) => !fs.existsSync(path.join(pub, f)));
if (missing.length) {
  console.error(`\nBuild failed: these files are missing from public/: ${missing.join(', ')}`);
  console.error('Check that the project root (the folder with package.json and vercel.json) is what you deployed.\n');
  process.exit(1);
}

const { version } = require('../package.json');
fs.writeFileSync(path.join(pub, 'version.json'), JSON.stringify({ version, builtAt: new Date().toISOString() }) + '\n');
console.log(`Build OK: duet ${version}, ${required.length} required files present in public/`);
