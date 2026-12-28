// Genera los íconos y la imagen que se ve al compartir el enlace: node herramientas/compartir.mjs
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';

const puerto = process.env.PUERTO ?? '4193';
const servidor = spawn(process.execPath, ['herramientas/servir.mjs'], { env: { ...process.env, PUERTO: puerto } });
await new Promise((listo) => setTimeout(listo, 600));
const personajes = JSON.parse(await readFile('datos/personajes.json', 'utf8'));
const navegador = await chromium.launch({ channel: process.env.CANAL ?? 'chrome' });
const base = `http://localhost:${puerto}/`;

const animal = (nombre, x) => {
  const { archivos, cuadros, ancho, alto } = personajes[nombre].portada;
  return `<i style="left:${x}px;width:${(230 * ancho) / alto}px;background:url(img/personajes/${archivos['240']}) 0 0/${cuadros * 100}% 100%"></i>`;
};
const cartel = `<base href="${base}"><link rel="stylesheet" href="css/base.css"><style>
  body{width:1200px;height:630px;overflow:hidden;position:relative;background:#0A0808 url(img/arte/pared.webp) center/cover}
  h1{position:absolute;left:0;right:0;top:18px;text-align:center;font-size:440px;line-height:1;color:#F7F7EB;
    text-shadow:0 0 14px rgb(255 160 90/.9),0 0 44px rgb(255 90 30/.75),0 0 110px rgb(200 50 10/.6)}
  img{position:absolute;left:425px;top:248px;width:350px;height:350px;max-width:none}
  i{position:absolute;bottom:26px;height:230px;display:block}
</style><h1>FUEGO</h1><img src="img/pintura/drop-720.webp">
${animal('perezoso', 24)}${animal('peta', 226)}${animal('titi', 790)}${animal('jucumari', 978)}`;
const icono = (lado) => `<base href="${base}"><style>body{margin:0;background:#0A0808}
  b{position:absolute;inset:${lado * 0.1}px;background:#F3B529;-webkit-mask:url(img/arte/corona.webp) center/contain no-repeat}</style><b></b>`;

for (const [html, width, height, path, extra] of [
  [cartel, 1200, 630, 'img/compartir.jpg', { type: 'jpeg', quality: 84 }],
  [icono(64), 64, 64, 'img/icono-64.png', {}],
  [icono(180), 180, 180, 'img/icono-180.png', {}],
]) {
  const pagina = await navegador.newPage({ viewport: { width, height } });
  await pagina.goto(`${base}404.html`);
  await pagina.setContent(html, { waitUntil: 'networkidle' });
  await pagina.evaluate(() => document.fonts.ready);
  await pagina.screenshot({ path, ...extra });
  await pagina.close();
}
await navegador.close();
servidor.kill();
