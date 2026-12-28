import { test, expect } from '@playwright/test';

const PAGINAS = ['/', '/muestrario.html'];

for (const ancho of [360, 390, 1440]) {
  test(`sin desborde horizontal a ${ancho}`, async ({ page }) => {
    await page.setViewportSize({ width: ancho, height: ancho < 900 ? 660 : 900 });
    for (const pagina of PAGINAS) {
      await page.goto(pagina, { waitUntil: 'networkidle' });
      await page.evaluate(() => document.fonts.ready);
      const sobra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(sobra, pagina).toBeLessThanOrEqual(0);
    }
  });
}

test('la propuesta no se indexa y tiene un h1 FUEGO', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex,nofollow');
  await expect(page.locator('h1')).toHaveText('FUEGO');
});

test('medidas de las piezas base', async ({ page }) => {
  await page.goto('/muestrario.html');
  await expect(page.locator('.boton--papel').first()).toHaveCSS('border-top-width', '2px');
  await expect(page.locator('.boton').first()).toHaveCSS('height', '56px');
  await expect(page.locator('.mas').first()).toHaveCSS('width', '44px');
  await expect(page.locator('.mas').first()).toHaveCSS('height', '44px');
  await expect(page.locator('.zigzag').first()).toHaveCSS('height', '10px');
});

test('el respaldo de imagen entra en 112 px', async ({ page }) => {
  await page.goto('/muestrario.html', { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  const respaldos = page.locator('.imagen--sin-foto .imagen__respaldo');
  await expect(respaldos.first()).toBeVisible();
  const sobran = await respaldos.evaluateAll((els) => els.filter((e) => e.scrollWidth > e.clientWidth || e.scrollHeight > e.clientHeight).length);
  expect(sobran).toBe(0);
});

test('cargan las tres letras', async ({ page }) => {
  await page.goto('/muestrario.html', { waitUntil: 'networkidle' });
  const cargadas = await page.evaluate(async () => {
    await document.fonts.ready;
    return [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replaceAll('"', ''));
  });
  expect(cargadas).toEqual(expect.arrayContaining(['Anton', 'Archivo', 'Covered By Your Grace']));
});

for (const ruta of ['/menu/burgers', '/no/existe/tampoco/']) {
  test(`el 404 en ${ruta} carga con estilos y vuelve a la portada`, async ({ page }) => {
    await page.goto(ruta);
    await expect(page.locator('.boton')).toHaveCSS('height', '56px');
    await page.locator('[data-volver]').click();
    await expect(page.locator('h1')).toHaveText('FUEGO');
  });
}

test('el 404 funciona con el sitio en una subcarpeta', async ({ page, baseURL }) => {
  // Publicado en /fuego/: todo lo de afuera de esa carpeta no existe.
  await page.route('**/*', async (ruta) => {
    const { pathname } = new URL(ruta.request().url());
    const dentro = pathname.startsWith('/fuego/');
    const respuesta = await ruta.fetch({ url: `${baseURL}${dentro ? pathname.slice(6) : '/no-existe'}` });
    await ruta.fulfill({ response: respuesta });
  });
  await page.goto('/fuego/menu/burgers');
  await expect(page.locator('.boton')).toHaveCSS('height', '56px');
  await expect(page.locator('[data-volver]')).toHaveAttribute('href', '/fuego/');
});
