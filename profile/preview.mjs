// Writes profile/preview.html: the README at GitHub's width, with a light/dark switch.
import { readFile, writeFile } from 'node:fs/promises';
const root = new URL('../', import.meta.url);
let md = await readFile(new URL('README.md', root), 'utf8');
const uri = async (p) => `data:image/svg+xml;base64,${(await readFile(new URL(p, root))).toString('base64')}`;
const store = { light: [], dark: [] };
for (const m of [...md.matchAll(/<picture><source [^>]*srcset="([^"]+)"><img src="([^"]+)"([^>]*)><\/picture>/g)]) {
  const i = store.dark.push(await uri(m[1])) - 1;
  store.light.push(await uri(m[2]));
  md = md.replace(m[0], `<img data-i="${i}"${m[3]}>`);
}
md = md.replaceAll('<a ', '<a target="_blank" rel="noopener" ').replace('<div align="center">', '<main>').replace(/<\/div>\s*$/, '</main>');
await writeFile(new URL('profile/preview.html', root), `<!DOCTYPE html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Profile README preview</title>
<style>body{margin:0;font:16px/1.5 system-ui,sans-serif;background:#fff;color:#1f2328}body.dark{background:#0d1117;color:#f0f6fc}main{max-width:846px;margin:0 auto;padding:16px 16px 40px;text-align:center}img{max-width:100%;vertical-align:baseline}header{position:sticky;top:0;text-align:center;padding:10px;background:inherit;z-index:1}button{font:inherit;padding:6px 16px;border-radius:6px;border:1px solid #8b949e;background:transparent;color:inherit;cursor:pointer}</style>
<body class="dark"><header><button type="button">Switch to light</button></header>${md}
<script>const S=${JSON.stringify(store)},b=document.querySelector('button');function set(t){document.body.className=t;document.querySelectorAll('img[data-i]').forEach(i=>i.src=S[t][i.dataset.i]);b.textContent='Switch to '+(t==='dark'?'light':'dark')}b.onclick=()=>set(document.body.className==='dark'?'light':'dark');set('dark')</script></body></html>`);
console.log('Wrote profile/preview.html');
