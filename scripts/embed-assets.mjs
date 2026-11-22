// Embute os arquivos de dist/ dentro do Worker (worker/assets.gen.js).
// Assim o deploy é um único script, sem etapa separada de upload de assets.
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, extname } from 'node:path';

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.json': 'application/json',
};
const root = 'dist';
const files = {};
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else {
      const ext = extname(p);
      const bin = ext === '.png';
      files['/' + relative(root, p).split('\\').join('/')] = {
        type: TYPES[ext] || 'application/octet-stream',
        body: bin ? readFileSync(p).toString('base64') : readFileSync(p, 'utf8'),
        b64: bin,
      };
    }
  }
};
walk(root);
writeFileSync('worker/assets.gen.js', '// Gerado por scripts/embed-assets.mjs. Não edite.\nexport default ' + JSON.stringify(files) + ';\n');
console.log(`Embutidos ${Object.keys(files).length} arquivos.`);
