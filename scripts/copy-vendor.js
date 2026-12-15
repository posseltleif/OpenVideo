#!/usr/bin/env node
// Copies runtime vendor files (hls.js) into src/vendor so the app works
// without a bundler and stays packageable.
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const vendorDir = path.join(root, 'src', 'vendor');
fs.mkdirSync(vendorDir, { recursive: true });

const hlsSrc = path.join(root, 'node_modules', 'hls.js', 'dist', 'hls.min.js');
if (fs.existsSync(hlsSrc)) {
  fs.copyFileSync(hlsSrc, path.join(vendorDir, 'hls.min.js'));
  console.log('copied hls.min.js -> src/vendor/hls.min.js');
} else {
  console.warn('hls.min.js not found, run npm install first');
}
