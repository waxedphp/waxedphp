#!/usr/bin/env node
/*
 * Compiles Mark templates (*.html) into separate .js files for lazy loading.
 *
 * Usage:
 *   node build-templates.js [--minify] <templates-dir>
 *   TEMPLATES_DIR=<templates-dir> MINIFY=1 node build-templates.js
 *
 * Output goes to <templates-dir>/assets/js/<name>.js
 *
 * The path may be relative (to the current directory), absolute, start with ~,
 * contain $VAR or ${VAR}, or be (or contain) symbolic links.
 *
 * Options:
 *   --minify, -m   or MINIFY=1   minify the output with terser
 *                                (install: npm install --save-dev terser)
 *   MARK_LIB=<path to mark2.js>  default: mark2.js next to this script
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

const USAGE = 'Usage: node build-templates.js [--minify] <templates-dir>\n' +
              '   or: TEMPLATES_DIR=<templates-dir> MINIFY=1 node build-templates.js';

let minify = /^(1|true|yes|on)$/i.test(process.env.MINIFY || '');
const positional = [];
for (const arg of process.argv.slice(2)) {
  if (arg === '--minify' || arg === '-m') minify = true;
  else if (arg === '--no-minify') minify = false;
  else if (arg === '--help' || arg === '-h') { console.log(USAGE); process.exit(0); }
  else if (arg.startsWith('-') && arg !== '-') fail('unknown option: ' + arg + '\n' + USAGE);
  else positional.push(arg);
}
if (positional.length > 1) fail('only one templates directory can be given.\n' + USAGE);

const rawSrc = positional[0] || process.env.TEMPLATES_DIR;
if (!rawSrc) fail('no templates directory given.\n' + USAGE);

// Load terser only when needed: from the current project, or next to this script.
let terser = null;
if (minify) {
  let terserPath;
  try {
    terserPath = require.resolve('terser', { paths: [process.cwd(), __dirname] });
  } catch (e) {
    fail('--minify needs terser. Install it with:\n  npm install --save-dev terser');
  }
  terser = require(terserPath);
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
console.log('Minify:    ' + (minify ? 'yes' : 'no'));

async function minifyJs(code, name) {
  const result = await terser.minify(code, {
    compress: { passes: 2 },
    mangle: true,                       // shortens local names only
    format: { comments: false, ascii_only: true },
  });
  if (!result || typeof result.code != 'string') throw new Error('terser returned no code for ' + name);
  return result.code + '\n';
}

async function main() {
let count = 0, errors = 0, before = 0, after = 0;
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
    let js =
      'window.MarkTemplates = window.MarkTemplates || {};\n' +
      'window.MarkTemplates[' + JSON.stringify(name) + '] = function () {' + Mark.compile(tpl) + '};\n';
    const size = Buffer.byteLength(js);
    if (minify) js = await minifyJs(js, name);
    fs.writeFileSync(path.join(outDir, name + '.js'), js);
    before += size;
    after += Buffer.byteLength(js);
    console.log('compiled ' + name + (minify ? ' (' + size + ' -> ' + Buffer.byteLength(js) + ' bytes)' : ''));
    count++;
  } catch (e) {
    console.error('FAILED ' + entry.name + ': ' + (e && e.message ? e.message : e));
    errors++;
  }
}

console.log(count + ' template(s) compiled' + (errors ? ', ' + errors + ' failed' : '') + '.');
if (minify && before) console.log('Total: ' + before + ' -> ' + after + ' bytes (' + Math.round(100 - after * 100 / before) + '% smaller)');
if (count === 0 && errors === 0) console.warn('No .html files found in ' + srcDir);
return errors ? 1 : 0;
}

main().then(code => process.exit(code), e => fail(e && e.stack ? e.stack : String(e)));
