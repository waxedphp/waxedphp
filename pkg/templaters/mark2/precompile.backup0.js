global.window = {};
const Mark = require('./mark2.js');
const fs = require('fs');
const path = require('path');

const srcDir = 'templates';
const outDir = 'public/js/tpl';
fs.mkdirSync(outDir, { recursive: true });

for (const file of fs.readdirSync(srcDir)) {
  if (!file.endsWith('.html')) continue;
  const name = path.basename(file, '.html');
  const tpl = fs.readFileSync(path.join(srcDir, file), 'utf8');
  const js =
    'window.MarkTemplates = window.MarkTemplates || {};\n' +
    'MarkTemplates[' + JSON.stringify(name) + '] = function () {' + Mark.compile(tpl) + '};\n';
  fs.writeFileSync(path.join(outDir, name + '.js'), js);
  console.log('compiled', name);
}
