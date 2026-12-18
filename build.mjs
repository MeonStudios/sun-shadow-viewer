import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'fs';
const r = await build({ entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'iife', write: false, loader: { '.obj': 'text' } });
const js = r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const html = readFileSync('src/index.html', 'utf8').replace('/*APP*/', () => js);
mkdirSync('docs', { recursive: true });
writeFileSync('docs/index.html', html);
copyFileSync('src/sample-house.obj', 'docs/sample-house.obj');
console.log('built', (html.length / 1024).toFixed(0), 'KB');
