#!/usr/bin/env node
/*
 * Compiles Mark templates (*.html) into separate .js files for lazy loading.
 *
 * Usage:
 *   node build-templates.js <templates-dir>
 *   TEMPLATES_DIR=<templates-dir> node build-templates.js
 *
 * Output goes to <templates-dir>/assets/js/<name>.js
 *
 * The path may be relative (to the current directory), absolute, start with ~,
 * contain $VAR or ${VAR}, or be (or contain) symbolic links.
 *
 * Optional: MARK_LIB=<path to mark2.js> (default: mark2.js next to this script)
 */
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');

function fail(msg) {
  console.error('Error: ' + msg);
  process.exit(1);
}

// Expand ~, ~user is not supported; $VAR and ${VAR} from the environment.
function expandPath(p) {
  p = String(p).trim();
  // Strip one pair of surrounding quotes, e.g. from a .env file.
  if (/^(["']).*\1$/.test(p)) p = p.slice(1, -1);

  p = p.replace(/\$\{([A-Za-z_][A-Za-z0-9_]*)\}|\$([A-Za-z_][A-Za-z0-9_]*)/g, (m, a, b) => {
    const name = a || b;
    if (process.env[name] === undefined) fail('environment variable ' + name + ' is not set (in path "' + p + '")');
    return process.env[name];
  });

  if (p === '~') p = os.homedir();
  else if (p.startsWith('~/')) p = path.join(os.homedir(), p.slice(2));
  else if (/^~[^/]/.test(p)) fail('"~user" paths are not supported: ' + p);

  return path.resolve(p);            // relative -> absolute, removes ./ and ../
}

// Resolve symlinks and make sure the path is an existing directory.
function realDir(p, label) {
  let real;
  try {
    real = fs.realpathSync(p);
  } catch (e) {
    if (e.code === 'ENOENT') fail(label + ' does not exist: ' + p);
    fail('cannot access ' + label + ' ' + p + ': ' + e.message);
  }
  if (!fs.statSync(real).isDirectory()) fail(label + ' is not a directory: ' + real);
  return real;
}

// Create the directory (and parents) if needed; fail if something else is in the way.
function ensureDir(p, label) {
  if (fs.existsSync(p)) return realDir(p, label);
  // A dangling symlink: existsSync is false, but lstat finds the link.
  try {
    if (fs.lstatSync(p).isSymbolicLink()) fail(label + ' is a broken symbolic link: ' + p + ' -> ' + fs.readlinkSync(p));
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
  }
  try {
    fs.mkdirSync(p, { recursive: true });
  } catch (e) {
    fail('cannot create ' + label + ' ' + p + ': ' + e.message);
  }
  return realDir(p, label);
}

// --- input --------------------------------------------------------------

const rawSrc = process.argv[2] || process.env.TEMPLATES_DIR;
if (!rawSrc) {
  fail('no templates directory given.\n' +
       'Usage: node build-templates.js <templates-dir>\n' +
       '   or: TEMPLATES_DIR=<templates-dir> node build-templates.js');
}

const srcDir = realDir(expandPath(rawSrc), 'templates directory');
const outDir = ensureDir(path.join(srcDir, 'assets', 'js'), 'output directory');

const libPath = process.env.MARK_LIB
  ? expandPath(process.env.MARK_LIB)
  : path.join(__dirname, 'markup.js');
if (!fs.existsSync(libPath)) fail('Mark library not found: ' + libPath + ' (set MARK_LIB)');

// --- compile ------------------------------------------------------------

global.window = {};                  // the library expects a browser
const Mark = require(libPath);

console.log('Templates: ' + srcDir);
console.log('Output:    ' + outDir);

let count = 0, errors = 0;
for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
  if (!entry.name.endsWith('.html')) continue;

  const file = path.join(srcDir, entry.name);
  // Follow symlinked template files, skip anything that isn't a regular file.
  let st;
  try { st = fs.statSync(file); } catch (e) { console.warn('skip (broken link?): ' + entry.name); continue; }
  if (!st.isFile()) continue;

  const name = path.basename(entry.name, '.html');
  if (!/^[\w-]+$/.test(name)) {
    console.warn('skip (name must be letters, digits, - or _): ' + entry.name);
    continue;
  }

  try {
    const tpl = fs.readFileSync(file, 'utf8');
    const js =
      'window.MarkTemplates = window.MarkTemplates || {};\n' +
      'window.MarkTemplates[' + JSON.stringify(name) + '] = function () {' + Mark.compile(tpl) + '};\n';
    fs.writeFileSync(path.join(outDir, name + '.js'), js);
    console.log('compiled ' + name);
    count++;
  } catch (e) {
    console.error('FAILED ' + entry.name + ': ' + (e && e.message ? e.message : e));
    errors++;
  }
}

console.log(count + ' template(s) compiled' + (errors ? ', ' + errors + ' failed' : '') + '.');
if (count === 0 && errors === 0) console.warn('No .html files found in ' + srcDir);
process.exit(errors ? 1 : 0);
