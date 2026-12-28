import { test, expect } from '@playwright/test';

const NUMERO = '59170000000';

function lineaDrop(cantidad = 1, extra = {}) {
  return { clave: 'drop|||', productoId: 'drop', opciones: {}, nota: '', cantidad, ...extra };
}

function pedidoCon(lineas, extra = {}) {
  return {
    lineas,
    entrega: 'delivery',
    pago: 'efectivo',
    nombre: '',
    direccion: '',
    ...extra,
  };
}

async function abrirPagina(page, { lineas = [], whatsapp, datos = {}, url = '/', guardar = false } = {}) {
  if (whatsapp !== undefined) {
    await page.route('**/datos/carta.json', async (route) => {
      const respuesta = await route.fetch();
      const carta = await respuesta.json();
      carta.ajustes.whatsapp = whatsapp;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(carta),
      });
    });
  }
  await page.goto(url);
  await page.evaluate(({ lineasGuardadas, datosGuardados, forzar }) => {
    localStorage.clear();
    if (lineasGuardadas.length > 0 || forzar) {
      localStorage.setItem('fuego-pedido', JSON.stringify({
        lineas: lineasGuardadas,
        entrega: 'delivery',
        pago: 'efectivo',
        nombre: '',
        direccion: '',
        ...datosGuardados,
      }));
    }
  }, { lineasGuardadas: lineas, datosGuardados: datos, forzar: guardar });
  await page.reload();
  await page.waitForSelector('[data-barra-pedido]', { state: 'attached' });
}

async function abrirPanel(page) {
  await page.locator('[data-barra-pedido]').click();
  await expect(page.locator('#pedido')).toBeVisible();
}

async function esperarHistorialLimpio(page) {
  await page.waitForFunction(() => !(history.state && history.state.panelPedido));
}

test('desde el drop se llega al enlace con entrega, pago y datos', async ({ page }) => {
  await abrirPagina(page, { lineas: [lineaDrop()], whatsapp: NUMERO });

  await expect(page.locator('[data-barra-pedido]')).toHaveText('Ver pedido · 1 · Bs 65');
  await abrirPanel(page);

  await page.locator('label.pedido-opcion').filter({ hasText: 'Recojo' }).click();
  await page.locator('label.pedido-opcion').filter({ hasText: 'QR contra entrega' }).click();
  await page.getByLabel('Tu nombre').fill('Ana');
  await page.getByLabel('Dirección de entrega').waitFor({ state: 'hidden' });

  const enlace = page.locator('[data-pedido-enviar]');
  await expect(enlace).toHaveText('Enviar por WhatsApp');
  await expect(enlace).toHaveAttribute('href', /^https:\/\/wa\.me\//);
  await expect(enlace).not.toHaveAttribute('aria-disabled', 'true');
  const href = decodeURIComponent(await enlace.getAttribute('href'));
  expect(href).toContain('Recojo en el local');
  expect(href).toContain('Entrega');
  expect(href).toContain('QR contra entrega');
  expect(href).toContain('Nombre: Ana');
  expect(href).not.toContain('(sin delivery)');
});

test('Enviar por WhatsApp es un enlace real a wa.me', async ({ page }) => {
  await abrirPagina(page, { lineas: [lineaDrop()], whatsapp: NUMERO });
  await abrirPanel(page);
  await page.getByLabel('Tu nombre').fill('Ana');
  await page.getByLabel('Dirección de entrega').fill('Tercer Anillo, casa 12');

  const enlace = page.locator('[data-pedido-enviar]');
  expect(await enlace.evaluate((nodo) => nodo.tagName)).toBe('A');
  await expect(enlace).toHaveAttribute('target', '_blank');
  await expect(enlace).toHaveAttribute('rel', /noopener/);
  await expect(enlace).toHaveAttribute('href', /^https:\/\/wa\.me\//);
  await expect(enlace).toHaveAttribute('href', /wa\.me\/59170000000\?text=/);
});

test('Delivery sin dirección mantiene el envío deshabilitado y explica', async ({ page }) => {
  await abrirPagina(page, { lineas: [lineaDrop()], whatsapp: NUMERO });
  await abrirPanel(page);
  await page.getByLabel('Tu nombre').fill('Ana');

  const enlace = page.locator('[data-pedido-enviar]');
  const falta = page.locator('[data-falta]');
  await expect(falta).toHaveText('Falta tu dirección');
  await expect(falta).toBeVisible();
  await expect(enlace).not.toHaveAttribute('href', /.*/);
  await expect(enlace).toHaveAttribute('aria-disabled', 'true');
  await expect(page.locator('[data-aviso-delivery]')).toHaveText('La tarifa de delivery se paga en efectivo al repartidor.');

  await page.locator('label.pedido-opcion').filter({ hasText: 'Recojo' }).click();
  await expect(page.getByLabel('Dirección de entrega')).toBeHidden();
  await expect(page.locator('[data-aviso-delivery]')).toBeHidden();
  await expect(falta).toBeHidden();
  await expect(enlace).toHaveAttribute('href', /^https:\/\/wa\.me\//);

  await page.locator('label.pedido-opcion').filter({ hasText: 'Delivery' }).click();
  await expect(falta).toHaveText('Falta tu dirección');
  await expect(enlace).toHaveAttribute('aria-disabled', 'true');
});

test('falta el nombre cuando no hay dirección de por medio', async ({ page }) => {
  await abrirPagina(page, { lineas: [lineaDrop()], whatsapp: NUMERO });
  await abrirPanel(page);
  await page.locator('label.pedido-opcion').filter({ hasText: 'En el local' }).click();

  const falta = page.locator('[data-falta]');
  const enlace = page.locator('[data-pedido-enviar]');
  await expect(falta).toHaveText('Falta tu nombre');
  await expect(enlace).not.toHaveAttribute('href', /.*/);
  await expect(enlace).toHaveAttribute('aria-disabled', 'true');

  const campo = page.getByLabel('Tu nombre');
  await campo.click();
  await campo.pressSequentially('Ana', { delay: 20 });
  await expect(campo).toHaveValue('Ana');
  await expect(campo).toBeFocused();
  await expect(falta).toBeHidden();
  await expect(enlace).toHaveAttribute('href', /^https:\/\/wa\.me\//);
});

test('sin número muestra "Falta el número de prueba"', async ({ page }) => {
  await abrirPagina(page, { lineas: [lineaDrop()] });
  await abrirPanel(page);
  await page.getByLabel('Tu nombre').fill('Ana');
  await page.getByLabel('Dirección de entrega').fill('Tercer Anillo, casa 12');

  const enlace = page.locator('[data-pedido-enviar]');
  await expect(page.locator('[data-falta]')).toHaveText('Falta el número de prueba');
  await expect(enlace).not.toHaveAttribute('href', /.*/);
  await expect(enlace).toHaveAttribute('aria-disabled', 'true');
});

test('el href contiene el total del pedido', async ({ page }) => {
  await abrirPagina(page, { lineas: [lineaDrop(2)], whatsapp: NUMERO });
  await abrirPanel(page);

  await expect(page.locator('[data-pedido-total]')).toHaveText('Bs 130');
  await page.getByLabel('Tu nombre').fill('Ana');
  await page.getByLabel('Dirección de entrega').fill('Tercer Anillo, casa 12');

  const enlace = page.locator('[data-pedido-enviar]');
  const href = decodeURIComponent(await enlace.getAttribute('href'));
  expect(href).toContain('TOTAL: Bs 130 (sin delivery)');
});

test('el pedido vacío muestra su texto y "Ver el menú"', async ({ page }) => {
  await abrirPagina(page);
  await expect(page.locator('[data-barra-pedido]')).toBeHidden();

  await page.locator('[data-pedido-abrir]').click();
  const dialogo = page.locator('#pedido');
  await expect(dialogo).toBeVisible();
  await expect(dialogo).toContainText('Todavía no elegiste nada. Yo tampoco puedo decidirme.');
  await expect(dialogo.locator('[data-pedido-pie]')).toBeHidden();

  await dialogo.getByRole('button', { name: 'Ver el menú' }).click();
  await expect(dialogo).toBeHidden();
  await esperarHistorialLimpio(page);
});

test('tras recargar el pedido sigue y "Borrar mis datos" limpia todo', async ({ page }) => {
  await abrirPagina(page, { lineas: [lineaDrop()] });
  await expect(page.locator('[data-barra-pedido]')).toBeVisible();

  await page.evaluate(() => {
    window.__cambios = [];
    document.addEventListener('pedido:cambio', (evento) => {
      window.__cambios.push(evento.detail.pedido);
    });
  });

  await abrirPanel(page);
  await page.locator('[data-pedido-lineas] [data-mas]').click();
  await expect(page.locator('[data-pedido-total]')).toHaveText('Bs 130');
  await page.getByLabel('Tu nombre').fill('Ana');
  await expect(page.locator('[data-pedido-form]')).toBeVisible();
  await expect(page.getByLabel('Tu nombre')).toBeFocused();

  const cambios = await page.evaluate(() => window.__cambios.length);
  expect(cambios).toBeGreaterThanOrEqual(2);
  const guardado = await page.evaluate(() => JSON.parse(localStorage.getItem('fuego-pedido')));
  expect(guardado.nombre).toBe('Ana');
  expect(guardado.lineas[0].cantidad).toBe(2);

  await page.locator('[data-pedido-cerrar]').click();
  await expect(page.locator('#pedido')).toBeHidden();
  await esperarHistorialLimpio(page);

  await page.reload();
  await page.waitForSelector('[data-barra-pedido]', { state: 'attached' });
  const barra = page.locator('[data-barra-pedido]');
  await expect(barra).toBeVisible();
  await expect(barra).toHaveText('Ver pedido · 2 · Bs 130');

  await barra.click();
  await page.locator('[data-borrar-datos]').click();
  await expect(page.locator('#pedido')).toContainText('Todavía no elegiste nada. Yo tampoco puedo decidirme.');
  await expect(barra).toBeHidden();
  expect(await page.evaluate(() => localStorage.getItem('fuego-pedido'))).toBeNull();

  await page.reload();
  await page.waitForSelector('[data-barra-pedido]', { state: 'attached' });
  await expect(page.locator('[data-barra-pedido]')).toBeHidden();
  await page.locator('[data-pedido-abrir]').click();
  await expect(page.locator('#pedido')).toContainText('Todavía no elegiste nada. Yo tampoco puedo decidirme.');
});

test('cierra con ✕, Escape, fondo y botón atrás, y devuelve el foco', async ({ page }) => {
  await abrirPagina(page, { lineas: [lineaDrop()], whatsapp: NUMERO });
  const dialogo = page.locator('#pedido');
  const abridor = page.locator('[data-pedido-abrir]');

  await abridor.focus();
  await abridor.click();
  await expect(dialogo).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialogo).toBeHidden();
  await esperarHistorialLimpio(page);
  await expect(abridor).toBeFocused();

  await abridor.click();
  await expect(dialogo).toBeVisible();
  await page.locator('[data-pedido-cerrar]').click();
  await expect(dialogo).toBeHidden();
  await esperarHistorialLimpio(page);
  await expect(abridor).toBeFocused();

  await abridor.click();
  await expect(dialogo).toBeVisible();
  await page.goBack();
  await expect(dialogo).toBeHidden();
  await expect(abridor).toBeFocused();

  if (page.viewportSize().width >= 900) {
    await abridor.click();
    await expect(dialogo).toBeVisible();
    await page.mouse.click(20, 450);
    await expect(dialogo).toBeHidden();
    await esperarHistorialLimpio(page);
    await expect(abridor).toBeFocused();
  }
});

test('a 360 px no hay desborde horizontal con el panel abierto', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 660 });
  const lineas = [
    lineaDrop(2, {
      opciones: { 'papas-yellow-sub': 1, 'extra-tocino': 2, 'salsa-emmy': 1, 'salsa-fuego': 1 },
      nota: 'Sin cebolla, por favor. Con bastante salsa aparte.',
    }),
    {
      clave: 'confesion-ovrs|||',
      productoId: 'confesion-ovrs',
      opciones: {},
      nota: '',
      cantidad: 1,
    },
    {
      clave: 'chkn-honey-mustard|||',
      productoId: 'chkn-honey-mustard',
      opciones: {},
      nota: 'Para llevar bien caliente',
      cantidad: 1,
    },
  ];
  await abrirPagina(page, { lineas, whatsapp: NUMERO });
  await abrirPanel(page);
  await page.getByLabel('Tu nombre').fill('Ana María de los Ángeles');
  await page.getByLabel('Dirección de entrega').fill('Tercer Anillo Interno, Edificio Macororó Once, planta baja, frente al Oncológico');

  const medidas = await page.evaluate(() => {
    const raiz = document.documentElement;
    const dialogo = document.getElementById('pedido');
    const cuerpo = dialogo.querySelector('[data-pedido-cuerpo]');
    return {
      documento: raiz.scrollWidth - raiz.clientWidth,
      dialogo: dialogo.scrollWidth - dialogo.clientWidth,
      cuerpo: cuerpo.scrollWidth - cuerpo.clientWidth,
      barra: document.querySelector('[data-barra-pedido]').getBoundingClientRect().right,
      ancho: window.innerWidth,
    };
  });
  expect(medidas.documento).toBeLessThanOrEqual(0);
  expect(medidas.dialogo).toBeLessThanOrEqual(0);
  expect(medidas.cuerpo).toBeLessThanOrEqual(0);
  expect(medidas.barra).toBeLessThanOrEqual(medidas.ancho);
});

// Hora de Santa Cruz. Con el local cerrado el pie suma una línea que lo dice.
const MARTES_20 = new Date('2026-12-29T20:00:00-04:00');
const LUNES_12 = new Date('2026-12-28T12:00:00-04:00');

test('a 390 × 660 con el local cerrado el pie suma solo una línea', async ({ page }) => {
  await page.clock.setFixedTime(LUNES_12);
  await page.setViewportSize({ width: 390, height: 660 });
  await abrirPagina(page, { lineas: [lineaDrop()], whatsapp: NUMERO });
  await abrirPanel(page);
  const alto = await page.locator('[data-pedido-pie]').evaluate((pie) => pie.getBoundingClientRect().height);
  expect(alto).toBeGreaterThan(128);
  expect(alto).toBeLessThanOrEqual(150);
});

test('a 390 × 660 el pie fijo mide 128 px o menos y solo tiene total, falta y botón', async ({ page }) => {
  await page.clock.setFixedTime(MARTES_20);
  await page.setViewportSize({ width: 390, height: 660 });
  await abrirPagina(page, { lineas: [lineaDrop()], whatsapp: NUMERO });
  await abrirPanel(page);

  const alto = await page.locator('[data-pedido-pie]').evaluate((pie) => pie.getBoundingClientRect().height);
  expect(alto).toBeLessThanOrEqual(128);
  await expect(page.locator('[data-pedido-pie] [data-pedido-total]')).toBeVisible();
  await expect(page.locator('[data-pedido-pie] [data-falta]')).toBeVisible();
  await expect(page.locator('[data-pedido-pie] [data-pedido-enviar]')).toBeVisible();
  await expect(page.locator('[data-pedido-pie] [data-aviso-delivery]')).toHaveCount(0);
  await expect(page.locator('[data-pedido-pie] [data-borrar-datos]')).toHaveCount(0);
  await expect(page.locator('[data-pedido-cuerpo] [data-aviso-delivery]')).toBeVisible();
  await expect(page.locator('[data-pedido-cuerpo] [data-borrar-datos]')).toBeVisible();
});

test('en escritorio la barra de pedido queda abajo a la derecha y no tapa Pedir drop', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await abrirPagina(page, { lineas: [lineaDrop()], whatsapp: NUMERO });

  const barra = page.locator('[data-barra-pedido]');
  const boton = page.locator('[data-pedir-drop]');
  await expect(barra).toBeVisible();
  const cajaBarra = await barra.boundingBox();
  const cajaBoton = await boton.boundingBox();
  expect(cajaBarra.width).toBe(320);
  const ancho = page.viewportSize().width;
  const alto = page.viewportSize().height;
  expect(Math.round(ancho - (cajaBarra.x + cajaBarra.width))).toBe(24);
  expect(Math.round(alto - (cajaBarra.y + cajaBarra.height))).toBe(24);
  const seSuperponen = !(
    cajaBarra.x + cajaBarra.width <= cajaBoton.x
    || cajaBoton.x + cajaBoton.width <= cajaBarra.x
    || cajaBarra.y + cajaBarra.height <= cajaBoton.y
    || cajaBoton.y + cajaBoton.height <= cajaBarra.y
  );
  expect(seSuperponen).toBe(false);
});

test('tocar enviar sin nombre lleva el foco al campo de nombre', async ({ page }) => {
  await abrirPagina(page, { lineas: [lineaDrop()], whatsapp: NUMERO });
  await abrirPanel(page);
  await page.locator('label.pedido-opcion').filter({ hasText: 'En el local' }).click();

  const enlace = page.locator('[data-pedido-enviar]');
  await expect(enlace).toHaveAttribute('aria-disabled', 'true');
  await page.waitForTimeout(450);
  await enlace.click({ force: true });
  await expect(page.getByLabel('Tu nombre')).toBeFocused();
});

test('enviar marca el pedido, muestra la franja y "Empezar uno nuevo" conserva los datos', async ({ page }) => {
  await abrirPagina(page, {
    lineas: [lineaDrop()],
    whatsapp: NUMERO,
    datos: { nombre: 'Ana', direccion: 'Calle 1' },
  });
  await abrirPanel(page);
  await page.waitForTimeout(450);
  await page.evaluate(() => {
    window.__cambiosEnvio = [];
    document.addEventListener('pedido:cambio', (evento) => {
      window.__cambiosEnvio.push(evento.detail.pedido);
    });
    document.querySelector('[data-pedido-enviar]').addEventListener('click', (evento) => {
      evento.preventDefault();
    });
  });

  const enlace = page.locator('[data-pedido-enviar]');
  await expect(enlace).toHaveAttribute('href', /^https:\/\/wa\.me\//);
  await enlace.click();
  const primero = await page.evaluate(() => JSON.parse(localStorage.getItem('fuego-pedido')).enviadoEn);
  expect(typeof primero).toBe('number');

  const franja = page.locator('[data-pedido-enviado]');
  await expect(franja).toBeVisible();
  await expect(franja).toContainText('Este pedido ya salió para WhatsApp.');
  await expect(franja.getByRole('button', { name: 'Empezar uno nuevo' })).toBeVisible();
  await expect(enlace).toHaveAttribute('href', /^https:\/\/wa\.me\//);
  await expect(enlace).not.toHaveAttribute('aria-disabled', 'true');

  await page.waitForTimeout(10);
  await enlace.click();
  const segundo = await page.evaluate(() => JSON.parse(localStorage.getItem('fuego-pedido')).enviadoEn);
  expect(segundo).toBeGreaterThan(primero);

  await franja.getByRole('button', { name: 'Empezar uno nuevo' }).click();
  await expect(franja).toBeHidden();
  await expect(page.locator('#pedido')).toContainText('Todavía no elegiste nada. Yo tampoco puedo decidirme.');
  const final = await page.evaluate(() => JSON.parse(localStorage.getItem('fuego-pedido')));
  expect(final.lineas).toEqual([]);
  expect(final.enviadoEn).toBeUndefined();
  expect(final.nombre).toBe('Ana');
  expect(final.direccion).toBe('Calle 1');
  const cambio = await page.evaluate(() => window.__cambiosEnvio.at(-1));
  expect(cambio.lineas).toEqual([]);
  expect(cambio.enviadoEn).toBeUndefined();
});

test('"Borrar mis datos" sigue visible con el carrito vacío si hay datos guardados', async ({ page }) => {
  await abrirPagina(page, {
    guardar: true,
    datos: { nombre: 'Ana', direccion: 'Calle 1' },
  });
  await page.locator('[data-pedido-abrir]').click();
  await expect(page.locator('#pedido')).toBeVisible();
  await expect(page.locator('#pedido')).toContainText('Todavía no elegiste nada. Yo tampoco puedo decidirme.');
  await expect(page.locator('[data-borrar-datos]')).toBeVisible();

  await page.locator('[data-borrar-datos]').click();
  await expect(page.locator('[data-borrar-datos]')).toBeHidden();
  expect(await page.evaluate(() => localStorage.getItem('fuego-pedido'))).toBeNull();
});

test('"Ver el menú" deja el menú a la vista y devuelve el foco sin mover el scroll', async ({ page }) => {
  await abrirPagina(page);
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);

  await page.evaluate(() => document.querySelector('[data-pedido-abrir]').click());
  await expect(page.locator('#pedido')).toBeVisible();
  await page.locator('#pedido [data-ver-menu]').click();
  await expect(page.locator('#pedido')).toBeHidden();
  await esperarHistorialLimpio(page);

  await expect.poll(() => page.evaluate(() => Math.abs(
    document.getElementById('menu').getBoundingClientRect().top,
  ))).toBeLessThan(8);
  await expect(page.locator('[data-pedido-abrir]')).toBeFocused();
});

test('al iniciar revisa el pedido, guarda, avisa una vez y la barra no cuenta productos que ya no están', async ({ page }) => {
  await page.addInitScript(() => {
    window.__cambiosInicio = [];
    document.addEventListener('pedido:cambio', (evento) => {
      window.__cambiosInicio.push(evento.detail.pedido);
    });
  });
  const fantasma = {
    clave: 'fantasma|||',
    productoId: 'fantasma',
    opciones: {},
    nota: '',
    cantidad: 3,
  };
  await abrirPagina(page, { lineas: [lineaDrop(), fantasma] });

  await expect(page.locator('[data-barra-pedido]')).toHaveText('Ver pedido · 1 · Bs 65');
  const lineas = await page.evaluate(() => JSON.parse(localStorage.getItem('fuego-pedido')).lineas);
  expect(lineas.map((linea) => linea.productoId)).toEqual(['drop']);
  expect(await page.evaluate(() => window.__cambiosInicio.length)).toBeGreaterThan(0);

  await abrirPanel(page);
  const avisos = page.locator('[data-pedido-avisos]');
  await expect(avisos).toBeVisible();
  await expect(avisos).toContainText('Quitamos un producto que ya no está en la carta.');
  await page.locator('[data-pedido-cerrar]').click();
  await expect(page.locator('#pedido')).toBeHidden();
  await esperarHistorialLimpio(page);

  await abrirPanel(page);
  await expect(page.locator('[data-pedido-avisos]')).toBeHidden();
});

test('el local cerrado se muestra junto al total y no bloquea el envío', async ({ page }) => {
  await abrirPagina(page, {
    lineas: [lineaDrop()],
    whatsapp: NUMERO,
    url: '/?ahora=2026-12-28T23:00Z',
  });
  await abrirPanel(page);
  const esperado = await page.evaluate(async () => {
    const { estadoLocal, ahora } = await import('/js/horario.js');
    const carta = await (await fetch('/datos/carta.json')).json();
    return estadoLocal(ahora(carta.ajustes), carta.ajustes);
  });
  expect(esperado.abierto).toBe(false);

  const estado = page.locator('[data-pedido-pie] [data-pedido-estado]');
  await expect(estado).toBeVisible();
  await expect(estado).toHaveText(esperado.texto);

  await page.getByLabel('Tu nombre').fill('Ana');
  await page.getByLabel('Dirección de entrega').fill('Calle 1');
  const enlace = page.locator('[data-pedido-enviar]');
  await expect(enlace).toHaveAttribute('href', /^https:\/\/wa\.me\//);
  await expect(enlace).not.toHaveAttribute('aria-disabled', 'true');
});

test('dos pestañas comparten el pedido y cada cambio parte de leer()', async ({ page }) => {
  await abrirPagina(page, { lineas: [lineaDrop()], whatsapp: NUMERO });
  const otra = await page.context().newPage();
  await otra.goto('/');
  await otra.waitForSelector('[data-barra-pedido]', { state: 'attached' });
  const barraOtra = otra.locator('[data-barra-pedido]');
  await expect(barraOtra).toHaveText('Ver pedido · 1 · Bs 65');

  await abrirPanel(page);
  await page.locator('[data-pedido-lineas] [data-mas]').click();
  await expect(barraOtra).toHaveText('Ver pedido · 2 · Bs 130');

  await abrirPanel(otra);
  await expect(otra.locator('[data-pedido-total]')).toHaveText('Bs 130');
  await expect(otra.locator('.linea__cantidad')).toHaveText('2');

  await page.getByLabel('Tu nombre').fill('Ana');
  await expect(otra.getByLabel('Tu nombre')).toHaveValue('Ana');

  await otra.locator('[data-pedido-lineas] [data-mas]').click();
  await expect(page.locator('.linea__cantidad')).toHaveText('3');
  await expect(otra.locator('[data-pedido-total]')).toHaveText('Bs 195');

  await otra.getByLabel('Tu nombre').fill('Luis');
  await expect(page.getByLabel('Tu nombre')).toHaveValue('Luis');

  const guardado = await page.evaluate(() => JSON.parse(localStorage.getItem('fuego-pedido')));
  expect(guardado.lineas[0].cantidad).toBe(3);
  expect(guardado.nombre).toBe('Luis');
  await otra.close();
});

test('al quitar una línea el foco va a la vecina o al título, y al cerrar sin barra va a Pedido', async ({ page }) => {
  const samo = {
    clave: 'samo|simple||',
    productoId: 'samo',
    varianteId: 'simple',
    opciones: {},
    nota: '',
    cantidad: 1,
  };
  await abrirPagina(page, { lineas: [lineaDrop(), samo], whatsapp: NUMERO });
  await abrirPanel(page);

  await page.locator('.linea[data-clave="drop|||"] [data-menos]').click();
  await expect(page.locator('.linea[data-clave="drop|||"]')).toHaveCount(0);
  await expect(page.locator('.linea[data-clave="samo|simple||"] [data-menos]')).toBeFocused();

  await page.locator('.linea[data-clave="samo|simple||"] [data-menos]').click();
  await expect(page.locator('[data-pedido-vacio]')).toBeVisible();
  await expect(page.locator('#pedido-titulo')).toBeFocused();

  await page.locator('[data-pedido-cerrar]').click();
  await expect(page.locator('#pedido')).toBeHidden();
  await esperarHistorialLimpio(page);
  await expect(page.locator('[data-pedido-abrir]')).toBeFocused();
});

test('"Enviar" sin href es un enlace accesible y Enter muestra lo que falta', async ({ page }) => {
  await abrirPagina(page, { lineas: [lineaDrop()], whatsapp: NUMERO });
  await abrirPanel(page);
  await page.locator('label.pedido-opcion').filter({ hasText: 'En el local' }).click();

  const enlace = page.locator('[data-pedido-enviar]');
  await expect(enlace).toHaveAttribute('role', 'link');
  await expect(enlace).toHaveAttribute('tabindex', '0');
  await expect(enlace).toHaveAttribute('aria-disabled', 'true');
  await expect(enlace).not.toHaveAttribute('href', /.*/);

  await page.waitForTimeout(450);
  await enlace.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('Tu nombre')).toBeFocused();
  await expect(page.locator('[data-falta]')).toHaveText('Falta tu nombre');

  await page.getByLabel('Tu nombre').fill('Ana');
  await expect(enlace).toHaveAttribute('href', /^https:\/\/wa\.me\//);
  await expect(enlace).not.toHaveAttribute('role', /.*/);
  await expect(enlace).not.toHaveAttribute('tabindex', /.*/);
  await expect(enlace).not.toHaveAttribute('aria-disabled', 'true');
});

test('la barra ignora toques durante 400 ms después de cerrar la ficha', async ({ page }) => {
  await abrirPagina(page, { lineas: [lineaDrop()], whatsapp: NUMERO });
  const abiertoInmediato = await page.evaluate(() => new Promise((resolve) => {
    const origen = document.querySelector('[data-abrir-ficha="confesion"]');
    document.dispatchEvent(new CustomEvent('ficha:abrir', {
      detail: { productoId: 'confesion', origen },
    }));
    const ficha = document.getElementById('ficha');
    const barra = document.querySelector('[data-barra-pedido]');
    ficha.addEventListener('close', () => {
      barra.click();
      resolve(document.getElementById('pedido').open);
    }, { once: true });
    ficha.close();
  }));
  expect(abiertoInmediato).toBe(false);

  await page.waitForTimeout(450);
  await page.locator('[data-barra-pedido]').click();
  await expect(page.locator('#pedido')).toBeVisible();
});

test('"Enviar" ignora toques durante 400 ms después de abrir el panel', async ({ page }) => {
  await abrirPagina(page, {
    lineas: [lineaDrop()],
    whatsapp: NUMERO,
    datos: { nombre: 'Ana', direccion: 'Calle 1' },
  });
  const resultado = await page.evaluate(() => {
    const enlace = document.querySelector('[data-pedido-enviar]');
    enlace.addEventListener('click', (evento) => evento.preventDefault());
    document.querySelector('[data-barra-pedido]').click();
    const href = enlace.getAttribute('href');
    enlace.click();
    return {
      href,
      enviadoEn: JSON.parse(localStorage.getItem('fuego-pedido')).enviadoEn,
      abierto: document.getElementById('pedido').open,
    };
  });
  expect(resultado.abierto).toBe(true);
  expect(resultado.href).toMatch(/^https:\/\/wa\.me\//);
  expect(resultado.enviadoEn).toBeUndefined();

  await page.waitForTimeout(450);
  await page.locator('[data-pedido-enviar]').click();
  expect(await page.evaluate(() => typeof JSON.parse(
    localStorage.getItem('fuego-pedido'),
  ).enviadoEn)).toBe('number');
});

test('en escritorio el panel no se cierra si el toque empezó adentro', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await abrirPagina(page, { lineas: [lineaDrop()], whatsapp: NUMERO });
  await abrirPanel(page);
  const dialogo = page.locator('#pedido');

  await page.mouse.move(1000, 400);
  await page.mouse.down();
  await page.mouse.move(20, 450);
  await page.mouse.up();
  await expect(dialogo).toBeVisible();

  await page.mouse.click(20, 450);
  await expect(dialogo).toBeHidden();
  await esperarHistorialLimpio(page);
});

test('la página de atrás no se desplaza con el panel abierto', async ({ page }) => {
  await abrirPagina(page, { lineas: [lineaDrop()], whatsapp: NUMERO });
  await abrirPanel(page);
  await expect(page.locator('html')).toHaveCSS('overflow', 'hidden');

  await page.locator('[data-pedido-cerrar]').click();
  await expect(page.locator('#pedido')).toBeHidden();
  await esperarHistorialLimpio(page);
  await expect(page.locator('html')).not.toHaveCSS('overflow', 'hidden');
});

for (const numero of ['62085208', '59162085208']) {
  test(`en modo propuesta el número del local ${numero} cuenta como faltante`, async ({ page }) => {
    await abrirPagina(page, {
      lineas: [lineaDrop()],
      whatsapp: numero,
      datos: { nombre: 'Ana', direccion: 'Calle 1' },
    });
    await abrirPanel(page);
    const enlace = page.locator('[data-pedido-enviar]');
    await expect(page.locator('[data-falta]')).toHaveText('Falta el número de prueba');
    await expect(enlace).not.toHaveAttribute('href', /.*/);
    await expect(enlace).toHaveAttribute('aria-disabled', 'true');
  });
}

test('enterkeyhint: Nombre "next" con dirección visible y "done" cuando es el último campo', async ({ page }) => {
  await abrirPagina(page, { lineas: [lineaDrop()], whatsapp: NUMERO });
  await abrirPanel(page);
  const nombre = page.getByLabel('Tu nombre');
  const direccion = page.getByLabel('Dirección de entrega');

  await expect(nombre).toHaveAttribute('enterkeyhint', 'next');
  await expect(direccion).toHaveAttribute('enterkeyhint', 'done');

  await page.locator('label.pedido-opcion').filter({ hasText: 'En el local' }).click();
  await expect(direccion).toBeHidden();
  await expect(nombre).toHaveAttribute('enterkeyhint', 'done');

  await page.locator('label.pedido-opcion').filter({ hasText: 'Recojo' }).click();
  await expect(nombre).toHaveAttribute('enterkeyhint', 'done');

  await page.locator('label.pedido-opcion').filter({ hasText: 'Delivery' }).click();
  await expect(nombre).toHaveAttribute('enterkeyhint', 'next');
  await expect(direccion).toHaveAttribute('enterkeyhint', 'done');
});

test('con pantalla de 480 px de alto la foto de la ficha mide 80 px o menos', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 480 });
  await page.goto('/');
  await page.locator('#ficha[data-lista]').waitFor({ state: 'attached' });
  await page.evaluate(() => {
    document.dispatchEvent(new CustomEvent('ficha:abrir', {
      detail: { productoId: 'confesion' },
    }));
  });
  await expect(page.locator('#ficha')).toBeVisible();
  expect(await page.locator('.ficha__foto').evaluate((foto) => foto.getBoundingClientRect().height))
    .toBeLessThanOrEqual(80);

  await page.setViewportSize({ width: 1440, height: 480 });
  expect(await page.locator('.ficha__foto').evaluate((foto) => foto.getBoundingClientRect().height))
    .toBeLessThanOrEqual(80);
});

test('recargar con el panel abierto no deja un "atrás" que no hace nada', async ({ page }) => {
  await page.goto('/404.html');
  await abrirPagina(page, { lineas: [lineaDrop()] });
  await abrirPanel(page);
  await page.reload();
  await page.waitForSelector('html.lista');
  await expect.poll(() => page.evaluate(() => Boolean(history.state?.panelPedido))).toBe(false);
  await page.goBack();
  await expect(page).toHaveURL(/404/);
});
