/* The offline cache installs all or nothing: one repeated or missing file and the app never works offline. */
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..', '..');
const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
const list = new Function('return [' + sw.split('const SHELL_ASSETS = [')[1].split('\n];')[0] + ']')();
assert.ok(/addAll\(\[\.\.\.new Set\(SHELL_ASSETS\)\]/.test(sw), 'the install must remove repeats');
const missing = list.filter((u) => !fs.existsSync(path.join(root, u)));
assert.deepStrictEqual(missing, [], 'precached files that do not exist');
console.log('PASS service worker precache list');
