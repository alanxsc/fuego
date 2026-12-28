import { test, expect } from '@playwright/test';

const IR_AL_FONDO = () => window.scrollTo(0, document.documentElement.scrollHeight);

// Las imágenes lazy crecen la página al cargarse y las fuentes la reacomodan: se espera a que
// todo esté estable antes de interactuar, si no los clics caen sobre coordenadas viejas.
// html.lista se pone cuando todos los módulos terminaron de armar la página: sin esa espera,
// en WebKit se medía sobre el body todavía oculto.
async function abrir(page) {
  await page.goto('/');
  await page.waitForSelector('html.lista');
  await page.evaluate(() => {
    for (const img of document.images) img.loading = 'eager';
  });
  await page.waitForFunction(() => [...document.images].every((img) => img.complete), null, { timeout: 15000 });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForLoadState('networkidle');
}

test.describe('T12 · Animaciones del cierre (A24, A25, A26, A27)', () => {
  test('TE DAMOS FUEGO arranca a 0.16 y se enciende con el scroll', async ({ page }) => {
    await abrir(page);
    const letras = page.locator('[data-pie-letra]');
    const total = await letras.count();
    expect(total).toBeGreaterThan(0);
    // Sin scroll: todas apagadas, ninguna queda encendida de entrada.
    for (let i = 0; i < total; i++) {
      await expect(letras.nth(i)).toHaveCSS('opacity', '0.16');
    }
    await page.evaluate(IR_AL_FONDO);
    await page.waitForLoadState('networkidle');
    await page.evaluate(IR_AL_FONDO);
    for (let i = 0; i < total; i++) {
      await expect(letras.nth(i)).toHaveCSS('opacity', '1');
    }
  });

  test('TE DAMOS FUEGO queda encendido al final', async ({ page }) => {
    await abrir(page);
    await page.evaluate(IR_AL_FONDO);
    await page.waitForLoadState('networkidle');
    await page.evaluate(IR_AL_FONDO);

    await expect(page.locator('[data-pie-neon]')).toHaveCSS('opacity', '1');
    const letras = page.locator('[data-pie-letra]');
    const total = await letras.count();
    expect(total).toBeGreaterThan(0);
    for (let i = 0; i < total; i++) {
      await expect(letras.nth(i)).toHaveCSS('opacity', '1');
    }
  });

  test('secreto de Jean Rex devuelve la luz en 2s y no bloquea toques', async ({ page }) => {
    await abrir(page);
    // Se va al fondo uno mismo: si Playwright scrollea para el clic, el hit-test posterior
    // puede quedar obsoleto y el toque aterriza en la letra del neón en vez del enlace.
    await page.evaluate(IR_AL_FONDO);
    await page.waitForTimeout(400);
    await page.locator('[data-rex-luz]').click();

    const apagon = page.locator('[data-apagon]');
    await expect(apagon).toHaveCount(1);
    await expect(apagon).toHaveCSS('pointer-events', 'none');

    // Durante el apagón un enlace visible del pie se ejecuta.
    const privacidad = page.locator('.pie__privacidad');
    await privacidad.locator('summary').click();
    await expect(privacidad).toHaveAttribute('open', '');

    await page.waitForTimeout(2200);
    await expect(apagon).toHaveCount(0);
  });

  test('segundo toque en Jean Rex cancela apagon', async ({ page }) => {
    await abrir(page);
    await page.evaluate(IR_AL_FONDO);
    await page.waitForTimeout(400);
    const rex = page.locator('[data-rex-luz]');
    await rex.click();
    await page.waitForTimeout(300);
    await rex.click();

    await expect(page.locator('[data-apagon]')).toHaveCount(0, { timeout: 250 });
    expect(await page.locator('[data-apagon]').count()).toBe(0);
  });

  test('la sala y archivo terminan visibles y clicables', async ({ page }) => {
    await abrir(page);
    await page.evaluate(() => document.getElementById('la-sala').scrollIntoView());
    await page.evaluate(() => document.getElementById('archivo').scrollIntoView());

    await expect(page.locator('[data-sala-cuadro]')).toHaveCSS('opacity', '1');
    await expect(page.locator('[data-sala-pin]')).toHaveCSS('opacity', '1');
    for (const sello of await page.locator('[data-sello-archivo]').all()) {
      await expect(sello).toHaveCSS('opacity', '1');
    }

    // El enlace nunca se oculta ni se mueve: un clic de prueba pasa sin espera ni bloqueos.
    await page.locator('[data-como-llegar]').click({ trial: true });
  });

  test('movimiento reducido mantiene cierre estable', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await abrir(page);

    await expect(page.locator('[data-pie-neon]')).toHaveCSS('opacity', '1');
    await expect(page.locator('[data-sala-cuadro]')).toHaveCSS('opacity', '1');

    // El toque aplica el fundido breve y limpia el overlay en <= 350 ms.
    await page.evaluate(() => {
      window.apagonVio = false;
      new MutationObserver(() => {
        if (document.querySelector('[data-apagon]')) window.apagonVio = true;
      }).observe(document.body, { childList: true, subtree: true });
    });
    await page.evaluate(IR_AL_FONDO);
    await page.waitForTimeout(400);
    await page.locator('[data-rex-luz]').click();
    await page.waitForFunction(
      () => window.apagonVio === true && !document.querySelector('[data-apagon]'),
      null,
      { timeout: 350, polling: 16 },
    );
  });
});
