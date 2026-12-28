import { test, expect, devices } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const ABIERTO = '/?ahora=2026-12-29T23:00Z';
const CERRADO = '/?ahora=2026-12-28T16:00Z';
const carta = JSON.parse(await readFile(new URL('../../datos/carta.json', import.meta.url), 'utf8'));

async function abrir(page, url = ABIERTO, drop = {}) {
  await page.route('**/datos/carta.json', (ruta) => ruta.fulfill({ json: { ...carta, drop: { ...carta.drop, ...drop } } }));
  await page.addInitScript(() => {
    window.eventos = [];
    for (const nombre of ['producto:agregado', 'ficha:abrir']) {
      document.addEventListener(nombre, (e) => window.eventos.push([nombre, e.detail.productoId]));
    }
  });
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
}

const caja = (page, selector) => page.locator(selector).boundingBox();
const eventos = (page) => page.evaluate(() => window.eventos);
const celular = (page) => page.viewportSize().width < 900;

test('portada y franja caben en la primera pantalla', async ({ page }) => {
  await abrir(page);
  const barra = await caja(page, '#barra');
  const portada = await caja(page, '#portada');
  const franja = await caja(page, '#franja');
  const boton = await caja(page, '[data-pedir-drop]');
  if (celular(page)) {
    expect(barra.height + portada.height + franja.height).toBeLessThanOrEqual(640);
    expect(boton.y + boton.height).toBeLessThanOrEqual(660);
  } else {
    expect(barra.height + portada.height).toBeLessThanOrEqual(900);
    expect(boton.y + boton.height).toBeLessThanOrEqual(900);
  }
});

test('FUEGO ocupa el ancho y la burger lo tapa 40% como mucho', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await abrir(page);
  const fuego = await caja(page, '[data-portada-fuego]');
  const burger = await caja(page, '[data-portada-burger]');
  const [minimo, maximo] = celular(page) ? [340, 358] : [1240, 1280];
  expect(fuego.width).toBeGreaterThanOrEqual(minimo);
  expect(fuego.width).toBeLessThanOrEqual(maximo);
  expect(fuego.y + fuego.height - burger.y).toBeLessThanOrEqual(fuego.height * 0.4);
  await expect(page.locator('h1')).toHaveAttribute('aria-label', 'FUEGO');
});

test('personajes y flechas no tapan la burger ni el botón', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await abrir(page);
  const zonas = [await caja(page, '[data-portada-burger]'), await caja(page, '[data-pedir-drop]')];
  await expect(page.locator('#portada [data-personaje]:visible')).toHaveCount(celular(page) ? 2 : 4);
  // El globo de quien habla esconde la nota que quedaría debajo.
  expect(await page.locator('[data-flecha]:visible').count()).toBeGreaterThanOrEqual(celular(page) ? 1 : 2);
  const pisa = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
  for (const hueco of await page.locator('#portada [data-personaje]:visible').all()) {
    const c = await hueco.boundingBox();
    for (const zona of zonas) expect(pisa(c, zona)).toBe(false);
  }
  for (const flecha of await page.locator('[data-flecha]:visible').all()) {
    const c = await flecha.boundingBox();
    expect(c.x).toBeGreaterThanOrEqual(0);
    expect(c.x + c.width).toBeLessThanOrEqual(page.viewportSize().width);
    expect(pisa(c, zonas[1])).toBe(false);
  }
});

test('pedir drop agrega y actualiza el contador', async ({ page }) => {
  await abrir(page);
  await page.locator('[data-pedir-drop]').click();
  expect(await eventos(page)).toContainEqual(['producto:agregado', 'drop']);
  await expect(page.locator('[data-contador]')).toHaveText('1');
  await page.reload({ waitUntil: 'networkidle' });
  await expect(page.locator('[data-contador]')).toHaveText('1');
});

test('cerrado cambia el botón', async ({ page }) => {
  await abrir(page, CERRADO);
  await expect(page.locator('[data-pedir-drop]')).toHaveText('Ver el menú');
  await expect(page.locator('[data-personalizar-drop]')).toBeHidden();
  await expect(page.locator('[data-estado-local]')).toContainText('Cerrado');
  await page.locator('[data-pedir-drop]').click();
  expect(await eventos(page)).toEqual([]);
});

test('drop con variantes abre la ficha', async ({ page }) => {
  await abrir(page, ABIERTO, { variantes: [{ id: 'simple', nombre: 'Simple', precio: 65 }] });
  await page.locator('[data-pedir-drop]').click();
  expect(await eventos(page)).toEqual([['ficha:abrir', 'drop']]);
});

test('un nombre largo no saca el botón de la pantalla', async ({ page }) => {
  await abrir(page, ABIERTO, { nombre: 'DOBLE QUESO CON CEBOLLA CARAMELIZADA' });
  const titulo = await caja(page, '.portada__nombre');
  const boton = await caja(page, '[data-pedir-drop]');
  expect(titulo.height).toBeLessThanOrEqual(celular(page) ? 48 : 72);
  expect(boton.y + boton.height).toBeLessThanOrEqual(page.viewportSize().height);
});

test('a 360 no hay desborde', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await abrir(page);
  const sobra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(sobra).toBeLessThanOrEqual(0);
});

for (const colgado of ['vendor/gsap.min.js', 'js/anim/motor.js', 'js/anim/compra.js', 'js/personajes.js']) {
  test(`con ${colgado} colgado la página se arma igual`, async ({ page }) => {
    await page.route(`**/${colgado}`, () => {});
    await page.goto(ABIERTO, { waitUntil: 'commit' });
    await expect(page.locator('[data-agregar]').first()).toBeAttached({ timeout: 10_000 });
    await expect(page.locator('[data-portada-burger]')).toHaveCSS('opacity', '1', { timeout: 12_000 });
    await page.locator('[data-pedir-drop]').click();
    await expect(page.locator('[data-contador]')).toHaveText('1');
  });
}

test('con el motor a tiempo la burger no se pinta quieta antes de la entrada', async ({ page }) => {
  await page.route('**/vendor/gsap.min.js', async (ruta) => {
    await new Promise((seguir) => setTimeout(seguir, 900));
    await ruta.continue();
  });
  await page.addInitScript(() => {
    window.vistas = [];
    const mirar = () => {
      const burger = document.querySelector('[data-portada-burger]');
      if (burger && !document.documentElement.classList.contains('anima')) window.vistas.push(getComputedStyle(burger).opacity);
      requestAnimationFrame(mirar);
    };
    requestAnimationFrame(mirar);
  });
  await page.goto(ABIERTO, { waitUntil: 'networkidle' });
  await expect(page.locator('html')).toHaveClass(/anima/);
  const vistas = await page.evaluate(() => window.vistas);
  expect(vistas.length).toBeGreaterThan(0);
  expect(vistas.filter((o) => o !== '0')).toEqual([]);
});

test('sin carta avisa, ofrece reintentar y esconde lo que no anda', async ({ page }) => {
  await page.route('**/datos/carta.json', (ruta) => ruta.fulfill({ status: 500 }));
  await page.goto('/');
  await expect(page.getByText('No pudimos cargar la carta.')).toBeVisible();
  await expect(page.getByText('Tercer Anillo Interno')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Instagram @tedamosfuego' })).toBeVisible();
  for (const selector of ['[data-pedir-drop]', '[data-personalizar-drop]', '[data-pedido-abrir]']) {
    await expect(page.locator(selector)).toBeHidden();
  }
  await page.unroute('**/datos/carta.json');
  await page.getByRole('button', { name: 'Reintentar' }).click();
  await expect(page.locator('[data-pedir-drop]')).toBeVisible();
});

for (const [ancho, alto] of [[1366, 650], [1440, 789], [1280, 800], [1024, 768]]) {
  test(`a ${ancho}×${alto} el botón queda sobre el pliegue`, async ({ page }) => {
    test.skip(celular(page), 'solo escritorio');
    await page.setViewportSize({ width: ancho, height: alto });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await abrir(page);
    const boton = await caja(page, '[data-pedir-drop]');
    expect(boton.y + boton.height).toBeLessThanOrEqual(alto);
  });
}

test('los personajes no pisan la burger de 1024 a 1440', async ({ page }) => {
  test.skip(celular(page), 'solo escritorio');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await abrir(page);
  for (const [width, height] of [[1024, 768], [1280, 900], [1280, 800], [1440, 900]]) {
    await page.setViewportSize({ width, height });
    const burger = await caja(page, '[data-portada-burger]');
    for (const hueco of await page.locator('#portada [data-personaje]:visible').all()) {
      const c = await hueco.boundingBox();
      const solape = Math.min(c.x + c.width, burger.x + burger.width) - Math.max(c.x, burger.x);
      expect(solape, `${width}×${height}`).toBeLessThanOrEqual(0);
    }
  }
});

test('con la letra al 200 % el botón no pisa la franja', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await abrir(page);
  await page.addStyleTag({ content: 'html { font-size: 200%; }' });
  const boton = await caja(page, '[data-pedir-drop]');
  const franja = await caja(page, '#franja');
  expect(boton.y + boton.height).toBeLessThanOrEqual(franja.y);
});

test('Inicio lleva al tope, también con la barra fija', async ({ page }) => {
  await abrir(page);
  await expect(page.locator('[data-inicio]')).toHaveAttribute('href', '#barra');
  await page.evaluate(() => window.scrollTo(0, 2000));
  await page.waitForTimeout(200);
  await page.evaluate(() => window.scrollTo(0, 1500));
  await page.locator('[data-inicio]').dispatchEvent('click');
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
});

test('la foto del drop se baja una sola vez', async ({ page, browser, baseURL }) => {
  // Con pantalla de teléfono de verdad: el celular de la config declara una de 1920 y confunde a la precarga.
  const contexto = await browser.newContext({ ...(celular(page) ? devices['Pixel 7'] : page.viewportSize() && { viewport: page.viewportSize() }), baseURL });
  const otra = await contexto.newPage();
  const pedidas = [];
  otra.on('request', (r) => { if (r.url().includes('img/pintura/drop-')) pedidas.push(r.url()); });
  await otra.goto(ABIERTO, { waitUntil: 'networkidle' });
  expect(pedidas).toHaveLength(1);
  await contexto.close();
});

test('con movimiento reducido "Ver el menú" salta sin deslizar', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await abrir(page, CERRADO);
  const distancia = await page.evaluate(() => {
    document.querySelector('[data-pedir-drop]').click();
    return Math.abs(document.getElementById('menu').getBoundingClientRect().top);
  });
  // Redondeo.
  expect(distancia).toBeLessThanOrEqual(2);
});

test('activar movimiento reducido en vivo no corre el halo', async ({ page }) => {
  await abrir(page);
  await page.waitForTimeout(2500);
  const centro = () => page.evaluate(() => {
    const halo = document.querySelector('[data-halo]').getBoundingClientRect();
    const burger = document.querySelector('[data-portada-burger]').getBoundingClientRect();
    return [halo.x + halo.width / 2 - burger.x - burger.width / 2, halo.y + halo.height / 2 - burger.y - burger.height / 2].map((v) => Math.round(v) || 0);
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(page.locator('html')).not.toHaveClass(/anima/);
  expect(await centro()).toEqual([0, 0]);
});

test('con el texto al 200 % el nombre del drop no se parte ni pisa la navegación', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.goto('/');
  await page.waitForSelector('html.lista');
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
  await page.evaluate(() => window.dispatchEvent(new Event('resize')));
  const cajas = await page.evaluate(() => {
    const nombre = document.querySelector('.portada__nombre');
    const nav = document.querySelector('[data-nav-principal]').getBoundingClientRect();
    const edicion = document.querySelector('.portada__edicion').getBoundingClientRect();
    return { renglones: Math.round(nombre.offsetHeight / parseFloat(getComputedStyle(nombre).lineHeight)),
      derecha: Math.max(nombre.getBoundingClientRect().right, edicion.right), nav: nav.left };
  });
  expect(cajas.renglones).toBe(1);
  expect(cajas.derecha).toBeLessThanOrEqual(cajas.nav);
});
