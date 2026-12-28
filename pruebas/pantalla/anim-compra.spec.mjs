import { test, expect } from '@playwright/test';

const URL_ABIERTO = '/?ahora=2026-12-29T23:00Z';
const COPIAS = '.vuelo, .vuelo-corona, .vuelo-ficha';

async function abrir(page, pedido) {
  if (pedido) {
    await page.addInitScript((p) => localStorage.setItem('fuego-pedido', JSON.stringify(p)), pedido);
    await page.route('**/datos/carta.json', async (ruta) => {
      const carta = await (await ruta.fetch()).json();
      carta.ajustes.whatsapp = '59170000000';
      await ruta.fulfill({ contentType: 'application/json', body: JSON.stringify(carta) });
    });
  }
  // Las pinturas todavía se están generando: todas salen de una que existe.
  await page.route('**/img/pintura/*.webp', (ruta) => ruta.fulfill({ path: 'img/pintura/beso-360.webp' }));
  await page.goto(URL_ABIERTO);
  await page.locator('html.lista').waitFor();
}

const pedidoCon = (cantidad) => ({
  lineas: Array.from({ length: cantidad }, (_, i) => ({
    clave: `samo|${i}`, productoId: 'samo', varianteId: 'simple', opciones: {}, nota: `n${i}`, cantidad: 1,
  })),
  entrega: 'delivery', pago: 'efectivo', nombre: 'Ana', direccion: 'Calle 1',
});

const unidades = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('fuego-pedido'))
  .lineas.reduce((n, l) => n + l.cantidad, 0));

// Clicks seguidos desde la página: Playwright esperaría a que cada botón se quede quieto.
const tocar = (page, selector, veces = 1) => page.evaluate(([s, n]) => {
  for (let i = 0; i < n; i++) document.querySelector(s).click();
}, [selector, veces]);

// El vuelo sale de algo que se ve: el botón tiene que estar en pantalla y la pintura cargada.
async function aLaVista(page, selector) {
  await page.locator(selector).first().evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await page.waitForFunction((s) => {
    const foto = document.querySelector(s).closest('[data-producto-id]')?.querySelector('[data-producto-foto] img');
    return !foto || (foto.complete && foto.naturalWidth > 0);
  }, selector);
}

// Evento del contrato, con el botón de la fila como origen.
const enLaFicha = async (page, id) => {
  await page.evaluate((productoId) => {
    const origen = document.querySelector(`[data-abrir-ficha="${productoId}"]`);
    origen.focus({ preventScroll: true });
    document.dispatchEvent(new CustomEvent('ficha:abrir', { detail: { productoId, origen } }));
  }, id);
  await expect(page.locator('#ficha')).toBeVisible();
};

test('seis toques: contador exacto y ninguna copia queda', async ({ page }) => {
  await abrir(page);
  await aLaVista(page, '[data-agregar="samo"]');
  await tocar(page, '[data-agregar="samo"]', 6);
  await expect(page.locator('[data-contador]')).toHaveText('6');
  expect(await unidades(page)).toBe(6);
  await expect(page.locator('.vuelo-corona')).toHaveCount(1);
  await expect(page.locator(COPIAS)).toHaveCount(0, { timeout: 2000 });
});

test('WhatsApp está listo antes de que termine el vuelo', async ({ page }) => {
  await abrir(page, pedidoCon(1));
  await aLaVista(page, '[data-agregar="samo"]');
  const antes = await page.evaluate(() => {
    document.querySelector('[data-agregar="samo"]').click();
    document.querySelector('[data-barra-pedido]').click();
    return {
      href: document.querySelector('a[data-pedido-enviar]').getAttribute('href'),
      volando: document.querySelectorAll('.vuelo').length,
    };
  });
  expect(antes.href).toMatch(/^https:\/\/wa\.me\//);
  expect(antes.volando).toBe(1);
  await page.locator('[data-pedido-cerrar]').click();
  await expect(page.locator(COPIAS)).toHaveCount(0, { timeout: 2000 });
});

test('la foto viaja a la ficha y cerrar a mitad no deja nada', async ({ page }) => {
  await abrir(page);
  const boton = page.locator('.fila__media[data-abrir-ficha="samo"]');
  await aLaVista(page, '.fila__media[data-abrir-ficha="samo"]');
  for (const cerrar of ['Escape', 'cruz', 'atras']) {
    await boton.focus();
    const copia = await page.evaluate(() => {
      const origen = document.querySelector('.fila__media[data-abrir-ficha="samo"]');
      document.dispatchEvent(new CustomEvent('ficha:abrir', { detail: { productoId: 'samo', origen } }));
      const c = document.querySelector('.vuelo-ficha');
      return c && { oculta: c.getAttribute('aria-hidden'), toques: getComputedStyle(c).pointerEvents };
    });
    expect(copia).toEqual({ oculta: 'true', toques: 'none' });
    if (cerrar === 'Escape') await page.keyboard.press('Escape');
    else if (cerrar === 'cruz') await tocar(page, '.ficha__cerrar');
    else await page.goBack();
    await expect(page.locator('#ficha')).toBeHidden();
    await expect(page.locator(COPIAS)).toHaveCount(0);
    await expect(boton).toBeFocused();
    await page.waitForFunction(() => !history.state?.ficha);
  }
});

test('precio rápido: queda el último total y diez toques no dejan restos', async ({ page }) => {
  await abrir(page);
  await enLaFicha(page, 'samo');
  const total = page.locator('[data-precio-ficha]');
  const unidad = Number((await total.textContent()).replace(/\D/g, ''));
  await tocar(page, '[aria-label="Sumar cantidad"]', 10);
  expect(await total.textContent()).toBe(`Bs ${unidad * 11}`);
  await expect(page.locator('.precio-ventana')).toHaveCount(1);
  await expect.poll(() => page.locator('.precio-cifras').getAttribute('style')).toBeFalsy();
  await expect(total).toHaveText(`Bs ${unidad * 11}`);
});

test('la tercera salsa sacude, explica y no bloquea', async ({ page }) => {
  await abrir(page);
  await enLaFicha(page, 'confesion');
  const salsas = page.locator('[data-salsas]');
  for (const s of ['Emmy', 'Fuego']) await salsas.locator('label', { hasText: s }).click();
  const tercera = salsas.locator('label', { hasText: 'Mayochimi' });
  await tercera.scrollIntoViewIfNeeded();
  for (let i = 0; i < 3; i++) await tercera.click({ force: true });
  await expect(salsas.locator('input:checked')).toHaveCount(2);
  await expect(salsas.locator('.ficha__tope')).toBeVisible();
  await expect.poll(() => salsas.evaluate((el) => el.style.transform)).toBe('');
  await expect(salsas.locator('.ficha__tope')).toHaveCSS('opacity', '1');
  await salsas.locator('label', { hasText: 'Fuego' }).click();
  await expect(salsas.locator('input:checked')).toHaveCount(1);
});

test('el ticket se imprime en 500 ms como máximo y el enlace sigue a mano', async ({ page }) => {
  await abrir(page, pedidoCon(20));
  const inicio = await page.evaluate(async () => {
    document.querySelector('[data-barra-pedido]').click();
    await Promise.resolve();
    return {
      dura: window.gsap.getById('compra-ticket')?.totalDuration(),
      href: document.querySelector('a[data-pedido-enviar]').getAttribute('href'),
    };
  });
  expect(inicio.dura).toBeGreaterThan(0.4);
  expect(inicio.dura).toBeLessThanOrEqual(0.5001);
  expect(inicio.href).toMatch(/^https:\/\/wa\.me\//);
  await page.locator('a[data-pedido-enviar]').click({ trial: true });
  const recortadas = () => page.locator('[data-linea-pedido] > *')
    .evaluateAll((els) => els.filter((el) => el.style.clipPath).length);
  await expect.poll(recortadas).toBe(0);
  await tocar(page, '[data-linea-pedido] [data-mas]', 10);
  expect(await recortadas()).toBe(0);
  expect(await unidades(page)).toBe(30);
});

for (const caso of ['sin GSAP', 'con movimiento reducido']) {
  test(`${caso} se compra igual y sin copias`, async ({ page }) => {
    if (caso === 'sin GSAP') await page.route('**/vendor/gsap.min.js', (ruta) => ruta.abort());
    else await page.emulateMedia({ reducedMotion: 'reduce' });
    await abrir(page);
    await tocar(page, '[data-agregar="samo"]');
    await expect(page.locator('[data-contador]')).toHaveText('1');
    await enLaFicha(page, 'samo');
    await expect(page.locator(COPIAS)).toHaveCount(0);
  });
}

test('limpiar en pleno vuelo no deja copias', async ({ page }) => {
  await abrir(page);
  await aLaVista(page, '[data-agregar="samo"]');
  const restos = await page.evaluate(async (copias) => {
    const motor = await import('/js/anim/motor.js');
    document.querySelector('[data-agregar="samo"]').click();
    const antes = document.querySelectorAll(copias).length;
    motor.detener();
    return [antes > 0, document.querySelectorAll(copias).length];
  }, COPIAS);
  expect(restos).toEqual([true, 0]);
});

test('la copia vuela fija sobre la página, no dentro del flujo', async ({ page }) => {
  await abrir(page);
  await aLaVista(page, '[data-agregar="samo"]');
  const estilo = await page.evaluate(() => {
    document.querySelector('[data-agregar="samo"]').click();
    const c = getComputedStyle(document.querySelector('.vuelo'));
    return [c.position, c.pointerEvents];
  });
  expect(estilo).toEqual(['fixed', 'none']);
});
