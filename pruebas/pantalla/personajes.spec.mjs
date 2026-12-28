import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const ABIERTO = '/?ahora=2026-12-29T23:00Z';
const CERRADO = '/?ahora=2026-12-28T16:00Z';
const personajesReal = JSON.parse(await readFile(new URL('../../datos/personajes.json', import.meta.url), 'utf8'));

const cuatroAnimales = {
  perezoso: personajesReal.perezoso,
  jucumari: personajesReal.perezoso,
  titi: personajesReal.perezoso,
  peta: personajesReal.perezoso,
};

const seSuperponen = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
const esCelular = (page) => page.viewportSize().width < 900;

test('si solo existe el perezoso, se monta y los que faltan quedan ocultos', async ({ page }) => {
  await page.route('**/datos/personajes.json', (ruta) => ruta.fulfill({ json: { perezoso: personajesReal.perezoso } }));
  await page.goto(ABIERTO, { waitUntil: 'networkidle' });
  await expect(page.locator('#portada [data-personaje="perezoso"]')).toBeVisible();
  await expect(page.locator('#portada [data-personaje="perezoso"] .sprite__tira')).toHaveCount(1);
  for (const animal of ['jucumari', 'titi', 'peta']) {
    await expect(page.locator(`#portada [data-personaje="${animal}"]`)).toBeHidden();
  }
});

test('con los 4 animales: 2 visibles en celular y 4 en escritorio, sin tapar burger ni botón', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('**/datos/personajes.json', (ruta) => ruta.fulfill({ json: cuatroAnimales }));
  await page.goto(ABIERTO, { waitUntil: 'networkidle' });

  const visibles = page.locator('#portada [data-personaje]:visible');
  await expect(visibles).toHaveCount(esCelular(page) ? 2 : 4);

  const burger = await page.locator('[data-portada-burger]').boundingBox();
  const boton = await page.locator('[data-pedir-drop]').boundingBox();
  for (const hueco of await visibles.all()) {
    const caja = await hueco.boundingBox();
    expect(seSuperponen(caja, burger)).toBe(false);
    expect(seSuperponen(caja, boton)).toBe(false);
  }
});

test('el globo queda dentro de la pantalla a 360, 390 y 1440 y no se superpone con la burger', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('**/datos/personajes.json', (ruta) => ruta.fulfill({ json: cuatroAnimales }));
  if (esCelular(page)) {
    for (const ancho of [360, 390]) {
      await page.setViewportSize({ width: ancho, height: 660 });
      await page.goto(ABIERTO, { waitUntil: 'networkidle' });
      const globo = await page.locator('#portada [data-globo]').boundingBox();
      const burger = await page.locator('[data-portada-burger]').boundingBox();
      expect(globo).not.toBeNull();
      expect(globo.x).toBeGreaterThanOrEqual(0);
      expect(globo.x + globo.width).toBeLessThanOrEqual(ancho);
      expect(seSuperponen(globo, burger)).toBe(false);
    }
  } else {
    await page.goto(ABIERTO, { waitUntil: 'networkidle' });
    const globo = await page.locator('#portada [data-globo]').boundingBox();
    const burger = await page.locator('[data-portada-burger]').boundingBox();
    expect(globo).not.toBeNull();
    expect(globo.x).toBeGreaterThanOrEqual(0);
    expect(globo.x + globo.width).toBeLessThanOrEqual(1440);
    expect(seSuperponen(globo, burger)).toBe(false);
  }
});

test('el globo nunca tapa una nota visible y siempre queda alguna nota a la vista', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('**/datos/personajes.json', (ruta) => ruta.fulfill({ json: cuatroAnimales }));
  await page.goto(ABIERTO, { waitUntil: 'networkidle' });
  const globo = await page.locator('#portada [data-globo]').boundingBox();
  const notas = await page.locator('#portada [data-flecha]:visible').all();
  expect(notas.length).toBeGreaterThan(0);
  for (const nota of notas) expect(seSuperponen(await nota.boundingBox(), globo)).toBe(false);
});

test('las frases son las de cerrado con ?ahora=2026-12-28T16:00Z', async ({ page }) => {
  await page.route('**/datos/personajes.json', (ruta) => ruta.fulfill({ json: cuatroAnimales }));
  await page.goto(CERRADO, { waitUntil: 'networkidle' });
  await expect(page.locator('#portada [data-globo]')).toBeVisible();
  const texto = await page.locator('#portada [data-globo]').textContent();
  expect(['¿Ya abren?', 'Guardame el lugar.', 'Faltan horas. HORAS.', 'Por una vez llegué temprano.']).toContain(texto);
});

test('bloqueando img/personajes/ la portada mide el mismo alto', async ({ page }) => {
  await page.goto(ABIERTO, { waitUntil: 'networkidle' });
  const altoNormal = (await page.locator('#portada').boundingBox()).height;

  await page.route('**/img/personajes/**', (ruta) => ruta.abort());
  await page.goto(ABIERTO, { waitUntil: 'networkidle' });
  const altoBloqueado = (await page.locator('#portada').boundingBox()).height;

  expect(altoBloqueado).toBe(altoNormal);
});

test('ningún animal se aplasta en portada, menú ni sala', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(ABIERTO, { waitUntil: 'networkidle' });
  const deformados = () => page.evaluate(() => [...document.querySelectorAll('[data-personaje] .sprite')]
    .filter((s) => s.offsetWidth > 0)
    .map((s) => ({
      animal: s.parentElement.dataset.personaje,
      // offset*: el tamaño sin contar giros de las animaciones.
      error: Math.abs(s.offsetWidth / s.offsetHeight / Number(s.style.getPropertyValue('--r')) - 1),
    }))
    .filter((s) => s.error > 0.02));
  expect(await page.locator('[data-personaje] .sprite').count()).toBeGreaterThanOrEqual(8);
  expect(await deformados()).toEqual([]);
});

for (const ancho of [360, 375]) {
  test(`a ${ancho} el globo no parte palabras`, async ({ page }) => {
    test.skip(!esCelular(page), 'solo celular');
    await page.setViewportSize({ width: ancho, height: 660 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.route('**/datos/personajes.json', (ruta) => ruta.fulfill({ json: { jucumari: personajesReal.jucumari } }));
    await page.goto(CERRADO, { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    const globo = page.locator('#portada [data-globo]');
    await expect(globo).toHaveText('Guardame el lugar.');
    await expect.poll(() => globo.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
    await expect(globo).toHaveCSS('overflow-wrap', 'normal');
    expect(parseFloat(await globo.evaluate((el) => getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(15);
  });
}
