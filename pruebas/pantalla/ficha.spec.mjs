import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.locator('#ficha[data-lista]').waitFor({ state: 'attached' });
});

// Botón propio: las pruebas de la ficha no dependen del menú.
async function abrir(page, id) {
  await page.evaluate((productoId) => {
    let boton = document.getElementById(`prueba-${productoId}`);
    if (!boton) {
      boton = document.createElement('button');
      boton.id = `prueba-${productoId}`;
      boton.textContent = `Abrir ${productoId}`;
      boton.style.cssText = 'position:fixed;top:0;left:0;z-index:99';
      boton.onclick = () => document.dispatchEvent(new CustomEvent('ficha:abrir', { detail: { productoId, origen: boton } }));
      document.body.append(boton);
    }
  }, id);
  await page.locator(`#prueba-${id}`).click();
  await expect(page.locator('#ficha')).toBeVisible();
}

const ficha = (page) => page.locator('#ficha');
const total = (page) => page.locator('[data-precio-ficha]');
const agregar = (page) => page.locator('.ficha__agregar');
const opcion = (page, nombre) => ficha(page).locator('label.ficha__opcion', { hasText: nombre });
const lineas = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('fuego-pedido'))?.lineas ?? []);

test('foto visible en el último extra y total de 65 a 97', async ({ page }) => {
  await abrir(page, 'confesion');
  await expect(total(page)).toHaveText('Bs 65');
  await page.getByRole('button', { name: 'Sumar Tocino' }).click();
  await opcion(page, "OVR'S Yellow Sub").click();
  await expect(total(page)).toHaveText('Bs 97');
  await page.getByRole('button', { name: 'Sumar Queso' }).scrollIntoViewIfNeeded();
  await expect(ficha(page).locator('[data-producto-foto]')).toBeInViewport({ ratio: 1 });
  await expect(agregar(page)).toBeInViewport({ ratio: 1 });
});

test('con dos salsas las demás se desactivan y se explica', async ({ page }) => {
  await abrir(page, 'confesion');
  const salsas = ficha(page).locator('[data-salsas]');
  await expect(salsas.locator('legend')).toHaveText('Salsas (0 de 2)');
  await opcion(page, 'Emmy').click();
  await opcion(page, 'Fuego').click();
  await expect(salsas.locator('legend')).toHaveText('Salsas (2 de 2)');
  await expect(salsas.getByRole('checkbox', { name: 'Mayochimi' })).toBeDisabled();
  await expect(salsas).toContainText('Máximo 2 salsas. Sacá una para cambiar.');
  await opcion(page, 'Fuego').click();
  await expect(salsas.getByRole('checkbox', { name: 'Mayochimi' })).toBeEnabled();
});

test('el drop no tiene máximo de salsas', async ({ page }) => {
  await abrir(page, 'drop');
  for (const s of ['Emmy', 'Fuego', 'Mayochimi']) await opcion(page, s).click();
  await expect(ficha(page).locator('input[type="checkbox"]:checked')).toHaveCount(3);
});

for (const [id, mensaje] of [['tenders', 'Elegí una salsa'], ['gaseosas', 'Elegí un sabor'], ['agua', 'Elegí con gas o sin gas']]) {
  test(`${id} sin elegir no agrega y lo explica`, async ({ page }) => {
    await abrir(page, id);
    await agregar(page).click();
    await expect(ficha(page)).toBeVisible();
    await expect(ficha(page).getByRole('alert')).toHaveText(mensaje);
    await expect(ficha(page).getByRole('alert')).toBeInViewport();
    expect(await lineas(page)).toHaveLength(0);
  });
}

test('cierra con ✕, Escape, fondo y atrás, y devuelve el foco', async ({ page }) => {
  const url = page.url();
  const cierres = [
    () => page.getByRole('button', { name: 'Cerrar' }).click(),
    () => page.keyboard.press('Escape'),
    () => page.mouse.click(8, 8),
    () => page.goBack(),
  ];
  for (const cerrar of cierres) {
    await abrir(page, 'confesion');
    await cerrar();
    await expect(ficha(page)).toBeHidden();
    await expect(page.locator('#prueba-confesion')).toBeFocused();
    await expect.poll(() => page.evaluate(() => Boolean(history.state?.ficha))).toBe(false);
    expect(page.url()).toBe(url);
  }
  // Cuatro aperturas no dejan entradas apiladas: hay una sola por delante.
  expect(await page.evaluate(() => history.length)).toBeLessThanOrEqual(3);
});

test('el fondo no se desplaza con la ficha abierta', async ({ page }) => {
  await abrir(page, 'confesion');
  await expect(page.locator('html')).toHaveCSS('overflow', 'hidden');
  await page.keyboard.press('Escape');
  await expect(page.locator('html')).not.toHaveCSS('overflow', 'hidden');
});

test('Samo doble vale 50 y la línea guarda las opciones', async ({ page }) => {
  await abrir(page, 'samo');
  await expect(total(page)).toHaveText('Bs 43');
  await opcion(page, 'Doble').click();
  await expect(total(page)).toHaveText('Bs 50');
  await opcion(page, "OVR'S Yellow Sub").click();
  await opcion(page, 'Emmy').click();
  await page.getByRole('button', { name: 'Sumar Tocino' }).click();
  await page.getByRole('button', { name: 'Sumar Tocino' }).click();
  await ficha(page).getByLabel('Nota').fill('sin pepinillo');
  await page.getByRole('button', { name: 'Sumar cantidad' }).click();
  await expect(total(page)).toHaveText('Bs 184');
  await agregar(page).click();
  await expect(ficha(page)).toBeHidden();
  expect(await lineas(page)).toMatchObject([{
    productoId: 'samo',
    varianteId: 'doble',
    opciones: { 'papas-yellow-sub': 1, 'salsa-emmy': 1, 'extra-tocino': 2 },
    nota: 'sin pepinillo',
    cantidad: 2,
  }]);
});

test('un producto agotado lo dice y no deja agregar', async ({ page }) => {
  await page.route('**/datos/carta.json', async (ruta) => {
    const carta = await (await ruta.fetch()).json();
    carta.productos.find((p) => p.id === 'emmy').agotado = true;
    await ruta.fulfill({ json: carta });
  });
  await page.reload();
  await page.locator('#ficha[data-lista]').waitFor({ state: 'attached' });
  await abrir(page, 'emmy');
  await expect(ficha(page)).toContainText('Esta voló. Mirá las otras.');
  await expect(agregar(page)).toBeDisabled();
});

test('sin desborde a 360', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  for (const id of ['drop', 'confesion', 'samo', 'gaseosas', 'chkn-honey-mustard']) {
    await abrir(page, id);
    const sobra = await page.evaluate(() => Math.max(...['.ficha', '.ficha__cuerpo', '.ficha__pie']
      .map((s) => document.querySelector(s)).map((e) => e.scrollWidth - e.clientWidth)));
    expect(sobra, id).toBeLessThanOrEqual(0);
    await page.keyboard.press('Escape');
    await expect(ficha(page)).toBeHidden();
    await expect.poll(() => page.evaluate(() => Boolean(history.state?.ficha))).toBe(false);
  }
});

test('capturas', async ({ page }, info) => {
  for (const id of ['confesion', 'samo', 'gaseosas', 'drop', 'tenders']) {
    await abrir(page, id);
    await page.evaluate(() => document.querySelectorAll('[id^="prueba-"]').forEach((b) => { b.style.opacity = 0; }));
    await page.evaluate(() => document.fonts.ready);
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: `resultados/t6/${info.project.name}-${id}-arriba.png` });
    await ficha(page).locator('.ficha__cuerpo').evaluate((e) => { e.scrollTop = e.scrollHeight; });
    await page.waitForTimeout(300);
    await page.screenshot({ path: `resultados/t6/${info.project.name}-${id}-final.png` });
    if (id === 'tenders') {
      await agregar(page).click();
      await page.screenshot({ path: `resultados/t6/${info.project.name}-${id}-falta.png` });
    }
    await page.keyboard.press('Escape');
    await expect.poll(() => page.evaluate(() => Boolean(history.state?.ficha))).toBe(false);
  }
});
