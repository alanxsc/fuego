// Capturas de toda la web para revisar a ojo. Uso: PUERTO=4173 node herramientas/capturas.mjs <carpeta>
import { chromium } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { spawn } from 'node:child_process';

const carpeta = process.argv[2] ?? 'resultados/capturas';
const puerto = process.env.PUERTO ?? '4199';
const base = `http://localhost:${puerto}`;
await mkdir(carpeta, { recursive: true });

const servidor = spawn(process.execPath, ['herramientas/servir.mjs'], { env: { ...process.env, PUERTO: puerto } });
await new Promise((listo) => setTimeout(listo, 700));
const navegador = await chromium.launch({ channel: process.env.CANAL ?? 'chrome' });

const PEDIDO = {
  lineas: [
    { clave: 'a', productoId: 'drop', nombre: 'Xmas-Confesión', opciones: {}, nota: '', cantidad: 1 },
    { clave: 'b', productoId: 'confesion', nombre: 'Confesión', opciones: { 'extra-tocino': 1, 'papas-yellow-sub': 1, 'salsa-emmy': 1 }, nota: 'sin cebolla', cantidad: 2 },
  ], entrega: 'delivery', pago: 'qr', nombre: '', direccion: '',
};

async function pantalla(nombre, viewport, movil) {
  const contexto = await navegador.newContext({ viewport, isMobile: movil, hasTouch: movil, reducedMotion: process.env.MOVIMIENTO ? 'no-preference' : 'reduce' });
  const pagina = await contexto.newPage();
  const errores = [];
  pagina.on('console', (m) => m.type() === 'error' && errores.push(m.text()));
  pagina.on('pageerror', (e) => errores.push(e.message));
  await pagina.goto(`${base}/?ahora=2026-12-29T23:00Z`, { waitUntil: 'networkidle' });
  await pagina.waitForSelector('[data-producto-id]', { timeout: 5000 }).catch(() => errores.push('no hay productos'));
  await pagina.evaluate(() => document.fonts.ready);
  // Recorrer para que carguen las imágenes diferidas.
  const alto = await pagina.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < alto; y += viewport.height) { await pagina.evaluate((v) => scrollTo(0, v), y); await pagina.waitForTimeout(90); }
  await pagina.evaluate(() => scrollTo(0, 0));
  await pagina.waitForTimeout(200);
  await pagina.screenshot({ path: `${carpeta}/${nombre}-inicio.png` });
  for (const id of ['menu', 'la-sala', 'archivo', 'pie']) {
    const zona = pagina.locator(`#${id}`);
    if (await zona.count() && await zona.isVisible()) await zona.screenshot({ path: `${carpeta}/${nombre}-${id}.png` }).catch((e) => errores.push(`${id}: ${e.message}`));
  }
  await pagina.evaluate((p) => localStorage.setItem('fuego-pedido', JSON.stringify(p)), PEDIDO);
  await pagina.reload({ waitUntil: 'networkidle' });
  await pagina.evaluate(() => document.dispatchEvent(new CustomEvent('ficha:abrir', { detail: { productoId: 'confesion', origen: document.body } })));
  await pagina.waitForTimeout(500);
  await pagina.screenshot({ path: `${carpeta}/${nombre}-ficha.png` });
  await pagina.keyboard.press('Escape');
  await pagina.waitForTimeout(400);
  await pagina.evaluate(() => document.dispatchEvent(new CustomEvent('pedido:abrir', { detail: {} })));
  await pagina.waitForTimeout(500);
  await pagina.screenshot({ path: `${carpeta}/${nombre}-pedido.png` });
  console.log(nombre, 'alto', alto, 'menú', await pagina.evaluate(() => document.querySelector('#menu').offsetHeight), errores.length ? errores : 'sin errores');
  await contexto.close();
}

try {
  await Promise.all([
    pantalla('390', { width: 390, height: 660 }, true),
    pantalla('1440', { width: 1440, height: 900 }, false),
  ]);
} finally {
  await navegador.close();
  servidor.kill();
}
