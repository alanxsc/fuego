import { test, expect } from '@playwright/test';

test.describe('T8 · La sala, archivo, pie, momentos vacíos y 404', () => {
  test('la sala muestra dirección completa y enlace sin iframe', async ({ page }) => {
    await page.goto('/');
    const sala = page.locator('#la-sala');
    await expect(sala).toContainText('Una sola sala');
    await expect(sala).toContainText('TERCER ANILLO INTERNO');
    await expect(sala).toContainText('EDIFICIO MACORORÓ ONCE');
    await expect(sala).toContainText('PLANTA BAJA');
    await expect(sala).toContainText('FRENTE AL ONCOLÓGICO');
    await expect(sala.locator('iframe')).toHaveCount(0);
    await expect(page.locator('[data-whatsapp-sala]')).toHaveCount(0);
    await expect(page.locator('[data-whatsapp-pie]')).toHaveCount(0);

    const comoLlegar = sala.locator('[data-como-llegar]');
    await expect(comoLlegar).toHaveText('Cómo llegar');
    await expect(comoLlegar).toHaveAttribute('href', /google\.com\/maps/);
  });

  test('archivo muestra 058 y 059 con sellos correctos', async ({ page }) => {
    await page.goto('/');
    const sello058 = page.locator('[data-drop-numero="058"] [data-sello-archivo]');
    const sello059 = page.locator('[data-drop-numero="059"] [data-sello-archivo]');
    await expect(sello058).toHaveText('Terminó');
    await expect(sello059).toHaveText('En sala');
  });

  test('crédito de personajes condicional', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('[data-credito-personajes]')).toHaveCount(0);

    await page.route('**/datos/carta.json', async (route) => {
      const response = await route.fetch();
      const json = await response.json();
      json.ajustes.creditoPersonajes = 'Ilustraciones por Estudio Prueba';
      await route.fulfill({ json });
    });

    await page.goto('/');
    const credito = page.locator('[data-credito-personajes]');
    await expect(credito).toBeVisible();
    await expect(credito).toContainText('Estudio Prueba');
  });

  test('pie cierra con TE DAMOS FUEGO sin desbordar a 360 px y privacidad en details', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 660 });
    await page.goto('/');

    const cierre = page.locator('[data-pie-neon]');
    await expect(cierre).toHaveText('TE DAMOS FUEGO');

    const desborde = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(desborde).toBe(false);

    for (const ancho of [390, 1440]) {
      await page.setViewportSize({ width: ancho, height: ancho === 390 ? 660 : 900 });
      const proporcion = await page.evaluate(() => {
        const pie = document.getElementById('pie');
        const texto = pie.querySelector('[data-pie-neon]');
        const cs = getComputedStyle(pie);
        const util = pie.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
        // El bloque siempre mide el contenedor; lo que importa es el ancho de las letras.
        const letras = document.createRange();
        letras.selectNodeContents(texto);
        return letras.getBoundingClientRect().width / util;
      });
      expect(proporcion).toBeGreaterThanOrEqual(0.92);
      expect(proporcion).toBeLessThanOrEqual(1);
    }

    const privacidad = page.locator('.pie__privacidad');
    await expect(privacidad.locator('summary')).toHaveText('Privacidad');
    await expect(privacidad).toContainText('Tu pedido y tus datos quedan solo en tu teléfono. Los borrás desde el pedido.');
  });

  test('la sala: los 4 animales entran enteros en grilla pareja a 320, 360 y 390 px', async ({ page }) => {
    for (const ancho of [320, 360, 390]) {
      await page.setViewportSize({ width: ancho, height: 660 });
      await page.goto('/');
      await page.waitForSelector('html.lista');
      const medio = await page.evaluate(() => {
        const cajas = [...document.querySelectorAll('[data-personajes-sala] [data-personaje]')].map((el) => {
          const r = el.getBoundingClientRect();
          return { izquierda: r.left, derecha: r.right, ancho: r.width, abajo: r.bottom };
        });
        const sala = document.getElementById('la-sala');
        return { cajas, desborda: sala.scrollWidth > sala.clientWidth + 1 };
      });
      expect(medio.cajas).toHaveLength(4);
      expect(medio.desborda).toBe(false);
      const [primero] = medio.cajas;
      for (const caja of medio.cajas) {
        expect(caja.izquierda).toBeGreaterThanOrEqual(15); // margen de 16 px, ±1
        expect(caja.derecha).toBeLessThanOrEqual(ancho - 15);
        expect(Math.abs(caja.ancho - primero.ancho)).toBeLessThanOrEqual(1); // columnas parejas
        expect(Math.abs(caja.abajo - primero.abajo)).toBeLessThanOrEqual(1); // misma línea de apoyo
      }
    }
  });

  test('la sala: el óvalo rodea PLANTA BAJA con aire, dentro de pantalla y sin cruzar letras', async ({ page }) => {
    // Movimiento reducido: se mide el estado natural, igual al que deja la animación de entrada.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    for (const ancho of [390, 1440]) {
      await page.setViewportSize({ width: ancho, height: ancho < 900 ? 660 : 900 });
      await page.goto('/');
      await page.waitForSelector('html.lista');
      await page.evaluate(() => document.fonts.ready);
      const medio = await page.evaluate(() => {
        const bloque = document.querySelector('.sala-local__direccion-gigante');
        const planta = document.querySelector('.sala-local__renglon--planta');
        const aro = planta.querySelector('.sala-local__garabato--circulo');
        const cs = getComputedStyle(bloque);
        const caja = (r) => ({ izquierda: r.left, derecha: r.right, arriba: r.top, abajo: r.bottom });
        // Cajas de tinta por carácter (las cajas de fuente de Anton son más altas que
        // el interlineado y las tildes asoman de su línea: hace falta esta precisión).
        const tintas = (el) => {
          const estilo = getComputedStyle(el);
          const ctx = document.createElement('canvas').getContext('2d');
          ctx.font = `${estilo.fontSize} ${estilo.fontFamily}`;
          const m0 = ctx.measureText(el.textContent);
          const semileading = (parseFloat(estilo.lineHeight) - (m0.fontBoundingBoxAscent + m0.fontBoundingBoxDescent)) / 2;
          const r = el.getBoundingClientRect();
          const lineaBase = r.top + semileading + m0.fontBoundingBoxAscent;
          const cajas = [];
          let x = r.left;
          for (const car of el.textContent) {
            const m = ctx.measureText(car);
            if (car.trim()) {
              cajas.push({
                izquierda: x,
                derecha: x + m.width,
                arriba: lineaBase - m.actualBoundingBoxAscent,
                abajo: lineaBase + m.actualBoundingBoxDescent,
              });
            }
            x += m.width;
          }
          return cajas;
        };
        const rAro = caja(aro.getBoundingClientRect());
        const rPlanta = caja(planta.getBoundingClientRect());
        const seToca = (a, b) => a.izquierda < b.derecha && b.izquierda < a.derecha && a.arriba < b.abajo && b.arriba < a.abajo;
        const otras = [...bloque.querySelectorAll('.sala-local__renglon:not(.sala-local__renglon--planta)')].flatMap(tintas);
        const tintasPlanta = tintas(planta);
        return {
          interlineado: parseFloat(cs.lineHeight) / parseFloat(cs.fontSize),
          letra: parseFloat(cs.fontSize),
          aire: {
            izquierda: rPlanta.izquierda - rAro.izquierda,
            derecha: rAro.derecha - rPlanta.derecha,
            arriba: rPlanta.arriba - rAro.arriba,
            abajo: rAro.abajo - rPlanta.abajo,
          },
          aro: rAro,
          cruzaOtras: otras.some((tinta) => seToca(rAro, tinta)),
          // El trazo (borde de 3 px) no puede morder la propia frase.
          cortaPropia: tintasPlanta.some((tinta) => !(tinta.izquierda >= rAro.izquierda + 3 && tinta.derecha <= rAro.derecha - 3
            && tinta.arriba >= rAro.arriba + 3 && tinta.abajo <= rAro.abajo - 3)),
          anchoPantalla: window.innerWidth,
        };
      });
      expect(medio.interlineado).toBeCloseTo(1.15, 2);
      expect(medio.aire.izquierda).toBeGreaterThanOrEqual(7);
      expect(medio.aire.izquierda).toBeLessThanOrEqual(medio.letra * 0.35);
      expect(medio.aire.derecha).toBeGreaterThanOrEqual(7);
      expect(medio.aire.derecha).toBeLessThanOrEqual(medio.letra * 0.35);
      expect(medio.aire.arriba).toBeGreaterThanOrEqual(2);
      expect(medio.aire.arriba).toBeLessThanOrEqual(9);
      expect(medio.aire.abajo).toBeGreaterThanOrEqual(2);
      expect(medio.aire.abajo).toBeLessThanOrEqual(9);
      expect(medio.aro.izquierda).toBeGreaterThanOrEqual(0);
      expect(medio.aro.derecha).toBeLessThanOrEqual(medio.anchoPantalla);
      expect(medio.cruzaOtras).toBe(false);
      expect(medio.cortaPropia).toBe(false);
    }
  });

  test('pie: la dirección enlaza al mapa junto a Instagram, horario y Privacidad', async ({ page }) => {
    await page.goto('/');
    const carta = await (await page.request.get('/datos/carta.json')).json();
    const pie = page.locator('#pie');
    const direccion = pie.locator('.pie__meta a.pie__direccion');
    await expect(direccion).toHaveCount(1);
    await expect(direccion).toHaveText(carta.ajustes.direccion);
    await expect(direccion).toHaveAttribute('href', carta.ajustes.mapa);
    await expect(pie.locator('.pie__meta')).toContainText('Instagram');
    await expect(pie.locator('.pie__meta')).toContainText(carta.ajustes.horarioTexto);
    await expect(pie.locator('.pie__meta')).toContainText('Privacidad');
  });

  test('archivo en escritorio: las 3 tarjetas llenan el ancho útil y la 060 está terminada', async ({ page }) => {
    for (const ancho of [1440, 1920]) {
      await page.setViewportSize({ width: ancho, height: 900 });
      await page.goto('/');
      await page.waitForSelector('html.lista');
      const medio = await page.evaluate(() => {
        const pista = document.querySelector('[data-archivo-pista]');
        const cs = getComputedStyle(pista);
        const pr = pista.getBoundingClientRect();
        const utiles = {
          izquierda: pr.left + parseFloat(cs.paddingLeft),
          derecha: pr.right - parseFloat(cs.paddingRight),
        };
        const cards = [...pista.querySelectorAll('[data-archivo-card]')].map((el) => {
          const r = el.getBoundingClientRect();
          return { izquierda: r.left, derecha: r.right, ancho: r.width };
        });
        return { utiles, cards, anchoUtil: utiles.derecha - utiles.izquierda };
      });
      expect(medio.cards).toHaveLength(3);
      const [a, b, c] = medio.cards;
      expect(Math.abs(a.ancho - b.ancho)).toBeLessThanOrEqual(1);
      expect(Math.abs(b.ancho - c.ancho)).toBeLessThanOrEqual(1);
      expect(Math.abs(b.izquierda - a.derecha - 24)).toBeLessThanOrEqual(1);
      expect(Math.abs(c.izquierda - b.derecha - 24)).toBeLessThanOrEqual(1);
      // Sin vacío a la derecha: las tarjetas cubren el ancho útil, tope 1280 px.
      expect(Math.abs(a.izquierda - medio.utiles.izquierda)).toBeLessThanOrEqual(1);
      expect(Math.abs(c.derecha - medio.utiles.derecha)).toBeLessThanOrEqual(1);
      expect(medio.anchoUtil).toBeLessThanOrEqual(1281);
    }
    const proxima = page.locator('[data-drop-numero="060"]');
    await expect(proxima).toContainText('Próximo drop');
    expect(await proxima.evaluate((el) => getComputedStyle(el).borderTopStyle)).toBe('solid');
    const fuente = await proxima.locator('.archivo__num-gigante--proxima').evaluate((el) => getComputedStyle(el).fontFamily);
    expect(fuente).toContain('Covered By Your Grace');
  });

  test('la sala a 1024 px: los personajes no se salen de su columna', async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 800 });
    await page.goto('/');
    await page.waitForSelector('html.lista');
    const medio = await page.evaluate(() => {
      const datos = document.querySelector('.sala-local__datos').getBoundingClientRect();
      const cajas = [...document.querySelectorAll('[data-personajes-sala] [data-personaje]')].map((el) => {
        const r = el.getBoundingClientRect();
        return { izquierda: r.left, derecha: r.right, ancho: r.width };
      });
      const sala = document.getElementById('la-sala');
      return {
        datos: { izquierda: datos.left, derecha: datos.right },
        cajas,
        desborda: sala.scrollWidth > sala.clientWidth + 1,
      };
    });
    expect(medio.cajas).toHaveLength(4);
    expect(medio.desborda).toBe(false);
    const [primero] = medio.cajas;
    for (const caja of medio.cajas) {
      expect(caja.izquierda).toBeGreaterThanOrEqual(medio.datos.izquierda - 1);
      expect(caja.derecha).toBeLessThanOrEqual(medio.datos.derecha + 1);
      expect(Math.abs(caja.ancho - primero.ancho)).toBeLessThanOrEqual(1);
    }
  });

  test('la sala: el pin es una marca roja del alto de la letra junto a PLANTA BAJA, sin tapar letras ni óvalo', async ({ page }) => {
    // Movimiento reducido: se mide el estado natural, igual al que deja la animación de entrada.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    for (const ancho of [390, 1440]) {
      await page.setViewportSize({ width: ancho, height: ancho < 900 ? 660 : 900 });
      await page.goto('/');
      await page.waitForSelector('html.lista');
      const medio = await page.evaluate(() => {
        const pin = document.querySelector('[data-sala-pin]');
        const cuadro = document.querySelector('[data-sala-cuadro]');
        const caja = (r) => ({ izquierda: r.left, derecha: r.right, arriba: r.top, abajo: r.bottom });
        const pinCaja = caja(pin.getBoundingClientRect());
        const aroCaja = caja(document.querySelector('.sala-local__garabato--circulo').getBoundingClientRect());
        const renglones = [...document.querySelectorAll('.sala-local__renglon')].map((el) => caja(el.getBoundingClientRect()));
        const seToca = (a, b) => a.izquierda < b.derecha && b.izquierda < a.derecha && a.arriba < b.abajo && b.arriba < a.abajo;
        return {
          ancho: pinCaja.derecha - pinCaja.izquierda,
          rojo: getComputedStyle(pin, '::before').backgroundColor,
          tocaLetras: renglones.some((r) => seToca(pinCaja, r)),
          tocaAro: seToca(pinCaja, aroCaja),
          distancia: pinCaja.izquierda - aroCaja.derecha,
          dentro: cuadro.contains(pin) && pinCaja.derecha <= window.innerWidth,
        };
      });
      expect(medio.ancho).toBeGreaterThanOrEqual(20);
      expect(medio.ancho).toBeLessThanOrEqual(52);
      expect(medio.rojo).toBe('rgb(171, 14, 16)');
      expect(medio.tocaLetras).toBe(false);
      expect(medio.tocaAro).toBe(false);
      expect(medio.distancia).toBeLessThanOrEqual(16);
      expect(medio.dentro).toBe(true);
    }
  });

  test('404 y momentos vacíos', async ({ page }) => {
    await page.goto('/404.html');
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
    await expect(page.locator('[data-vacio="error"]')).toContainText('Por acá no hay nada para comer.');
    await expect(page.locator('a.boton')).toHaveAttribute('href', './');
  });
});
