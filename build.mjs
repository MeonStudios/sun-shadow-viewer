import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync } from 'fs';

// Sites = locations coupled to a model. Defined in models/sites.json; any .obj in models/
// that isn't listed there is added automatically, using the first site's location.
function loadSites() {
  const listed = JSON.parse(readFileSync('models/sites.json', 'utf8'));
  const files = readdirSync('models').filter((f) => /\.obj$/i.test(f));
  const base = listed[0] || { lat: 51.9914097, lon: 5.126387, timeZone: 'Europe/Amsterdam' };
  for (const f of files) {
    if (!listed.some((s) => s.model === f)) {
      listed.push({ name: f.replace(/\.obj$/i, '').replace(/[-_]+/g, ' '), model: f, lat: base.lat, lon: base.lon, timeZone: base.timeZone, rotation: 0 });
    }
  }
  return listed.map((s, i) => {
    if (!files.includes(s.model)) throw new Error(`models/sites.json: ${s.model} not found in models/`);
    const obj = readFileSync(`models/${s.model}`, 'utf8');
    // Bundle the material library (colours) when the OBJ references one that exists.
    const lib = obj.match(/^mtllib\s+(.+?)\s*$/m);
    const mtl = lib && existsSync(`models/${lib[1]}`) ? readFileSync(`models/${lib[1]}`, 'utf8') : null;
    return { id: `site${i}`, rotation: 0, ...s, obj, mtl };
  });
}

const sitesPlugin = {
  name: 'sites',
  setup(b) {
    b.onResolve({ filter: /^virtual:sites$/ }, () => ({ path: 'sites', namespace: 'sites' }));
    b.onLoad({ filter: /.*/, namespace: 'sites' }, () => ({ contents: `export const SITES = ${JSON.stringify(loadSites())};`, loader: 'js' }));
  },
};

const r = await build({ entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'iife', write: false, plugins: [sitesPlugin] });
const js = r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const css = readFileSync('src/style.css', 'utf8');
const html = readFileSync('src/index.html', 'utf8').replace('/*CSS*/', () => css).replace('/*APP*/', () => js);
mkdirSync('docs', { recursive: true });
writeFileSync('docs/index.html', html);
console.log('built', (html.length / 1024).toFixed(0), 'KB');
