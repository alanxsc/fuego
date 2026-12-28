import { test, expect } from '@playwright/test';

const URL_ABIERTO = '/?ahora=2026-12-29T23:00Z';

const abrir = async (page, opciones) => {
  await page.goto(URL_ABIERTO, opciones);
  await page.locator('html.lista').waitFor();
};

test('sin GSAP la portada se ve y se puede pedir', async ({ page }) => {
  await page.route('**/vendor/gsap.min.js', (ruta) => ruta.abort());
  await abrir(page);
  await expect(page.locator('html')).not.toHaveClass(/anima/);
  for (const selector of ['[data-neon-letra="4"]', '[data-portada-burger]', '[data-sticker-drop]']) {
    await expect(page.locator(selector)).toHaveCSS('opacity', '1');
  }
  await page.locator('[data-pedir-drop]').click();
  await expect(page.locator('[data-contador]')).toHaveText('1');
});

test('con movimiento reducido no hay actividad', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await abrir(page);
  await page.waitForTimeout(300);
  await expect(page.locator('html')).not.toHaveClass(/anima/);
  const activas = await page.evaluate(() => document.querySelector('#portada').getAnimations({ subtree: true })
    .filter((a) => a.playState === 'running').length);
  expect(activas).toBe(0);
  await expect(page.locator('[data-brasas] canvas')).toHaveCount(0);
  await expect(page.locator('[data-portada-burger]')).toHaveCSS('opacity', '1');
});

test('un toque temprano suma una sola vez y no espera', async ({ page }) => {
  await abrir(page);
  await page.waitForTimeout(50);
  await page.locator('[data-pedir-drop]').click({ timeout: 1000 });
  await expect(page.locator('[data-contador]')).toHaveText('1');
});

test('los ciclos se pausan fuera de pantalla y con la pestaña oculta', async ({ page }) => {
  await abrir(page);
  const estado = () => page.evaluate(() => [
    document.querySelector('[data-brasas]').dataset.corriendo,
    document.querySelector('[data-halo]').getAnimations()[0]?.playState,
  ]);
  await expect.poll(estado).toEqual(['si', 'running']);
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await expect.poll(estado).toEqual(['no', 'paused']);
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect.poll(estado).toEqual(['si', 'running']);
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect.poll(estado).toEqual(['no', 'paused']);
});

test('limpiar no deja triggers, ciclos ni estilos', async ({ page }) => {
  await abrir(page);
  await page.waitForTimeout(2500);
  const resto = await page.evaluate(async () => {
    (await import('/js/anim/motor.js')).detener();
    return {
      triggers: window.ScrollTrigger.getAll().filter((t) => String(t.vars.id).startsWith('portada')).length,
      // Los personajes tienen su propio módulo y su propia limpieza.
      ciclos: [...document.querySelectorAll('[data-halo], [data-hervir="flecha"], .barra__corona')]
        .flatMap((el) => el.getAnimations()).length,
      lienzos: document.querySelectorAll('[data-brasas] canvas').length,
      transformadas: [...document.querySelectorAll('[data-neon-letra], [data-portada-burger], [data-portada-fuego]')]
        .filter((el) => el.style.transform).length,
    };
  });
  expect(resto).toEqual({ triggers: 0, ciclos: 0, lienzos: 0, transformadas: 0 });
});

test('a los 2,5 s todo está encendido y en su lugar', async ({ page }) => {
  await abrir(page);
  await page.waitForTimeout(2500);
  const piezas = await page.evaluate(() => [...document.querySelectorAll(
    '[data-neon-letra], [data-portada-burger], [data-sticker-drop], [data-flecha-trazo]',
  )].filter((el) => el.offsetParent).map((el) => ({
    opacidad: getComputedStyle(el).opacity,
    // El sticker conserva su inclinación de diseño, que viene del CSS.
    movida: [el.style.transform.replace(el.matches('[data-sticker-drop]') ? 'rotate(-3deg)' : '', ''), el.style.translate, el.style.clipPath]
      .filter((v) => v && v !== 'none').join(' '),
  })));
  expect(piezas.length).toBeGreaterThanOrEqual(9);
  for (const pieza of piezas) expect(pieza).toEqual({ opacidad: '1', movida: '' });
});

test('cargar no hace saltar el contenido', async ({ page }) => {
  await page.addInitScript(() => {
    window.cls = 0;
    new PerformanceObserver((lista) => {
      for (const e of lista.getEntries()) if (!e.hadRecentInput) window.cls += e.value;
    }).observe({ type: 'layout-shift', buffered: true });
  });
  await abrir(page, { waitUntil: 'load' });
  await page.waitForTimeout(2500);
  expect(await page.evaluate(() => window.cls)).toBeLessThan(0.05);
});

test('al bajar las letras se separan y al subir vuelven', async ({ page }) => {
  await abrir(page);
  await page.waitForTimeout(1500);
  const boton = () => page.locator('[data-pedir-drop]').evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
  const corrida = () => page.locator('[data-neon-letra="0"]').evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).m41);
  const antes = await boton();
  await page.evaluate(() => window.scrollTo(0, 500));
  await expect.poll(corrida).toBeLessThan(-30);
  expect(await boton()).toBeCloseTo(antes, 0);
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect.poll(corrida).toBeCloseTo(0, 0);
});
