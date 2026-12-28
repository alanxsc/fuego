import { test, expect } from '@playwright/test';

async function abrir(page, anima = true) {
  await page.goto('/');
  await expect(page.locator('[data-producto-id]')).toHaveCount(21);
  await page.evaluate(() => document.fonts.ready);
  await page.locator('html.lista').waitFor();
  if (anima) await expect(page.locator('html')).toHaveClass(/anima/);
}

const faltanOpacidad = () => {
  const nodos = [
    ...document.querySelectorAll('#menu [data-producto-id]'),
    ...document.querySelectorAll('#menu [data-producto-foto]'),
  ];
  return nodos.filter((n) => getComputedStyle(n).opacity !== '1').length;
};

test('recorrido completo deja 21 productos visibles', async ({ page }) => {
  await abrir(page);
  const { arriba, abajo } = await page.locator('#menu').evaluate((n) => {
    const caja = n.getBoundingClientRect();
    return { arriba: caja.top + window.scrollY, abajo: caja.bottom + window.scrollY };
  });
  const maximo = await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
  for (let y = arriba; y <= Math.min(abajo, maximo); y += 260) {
    await page.evaluate((v) => window.scrollTo(0, v), y);
    await page.waitForTimeout(80);
  }
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect.poll(() => page.evaluate(faltanOpacidad), { timeout: 3000 }).toBe(0);
  await expect(page.locator('[data-producto-id]')).toHaveCount(21);
});

test('salto directo a Bebidas muestra productos y mueve marcador', async ({ page }) => {
  await abrir(page);
  await page.click('[data-cat="bebidas"]');
  await expect.poll(() => page.evaluate(faltanOpacidad), { timeout: 3000 }).toBe(0);
  await expect.poll(() => page.evaluate(() => {
    const indicador = document.querySelector('[data-cat-indicador]').getBoundingClientRect();
    const cat = document.querySelector('[data-cat="bebidas"]').getBoundingClientRect();
    return Math.max(Math.abs(indicador.left - cat.left), Math.abs(indicador.right - cat.right));
  }), { timeout: 2000 }).toBeLessThan(2.5);
});

test('volver arriba no repite la entrada', async ({ page }) => {
  await abrir(page);
  await page.click('[data-cat="bebidas"]');
  await page.waitForTimeout(450);
  await page.evaluate(() => document.getElementById('menu').scrollIntoView());
  await page.waitForTimeout(600);
  const estado = await page.evaluate(() => {
    const entradas = [...document.querySelectorAll('[data-producto-entrada]')];
    const ocultos = entradas.filter((nodo) => {
      const foto = nodo.querySelector('[data-producto-foto]');
      const mancha = nodo.querySelector('[data-mancha]');
      return Number(getComputedStyle(nodo).opacity) < 1
        || (foto && Number(getComputedStyle(foto).opacity) < 1)
        || (mancha && Number(getComputedStyle(mancha).opacity) < 1);
    }).length;
    const marcados = entradas.filter((nodo) => nodo.dataset.animado === '1').length;
    return { ocultos, marcados, total: entradas.length };
  });
  expect(estado.ocultos).toBe(0);
  expect(estado.marcados).toBe(estado.total);
});

test('animacion no bloquea boton agregar', async ({ page }, testInfo) => {
  await abrir(page);
  // El refresco inicial muestra completo lo que ya está a la vista: se espera a que pase.
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(500);
  await page.evaluate(() => {
    window.__agregados = [];
    document.addEventListener('producto:agregado', (e) => window.__agregados.push(e.detail));
    // Congela el reloj de GSAP apenas arranca la entrada: queda a medias siempre, sin depender del ritmo.
    new MutationObserver((_, ojo) => { ojo.disconnect(); window.gsap.globalTimeline.pause(); })
      .observe(document.querySelector('[data-producto-id="samo"]'), { attributeFilter: ['data-animado'] });
    document.getElementById('sala-burgers').scrollIntoView();
  });
  await expect(page.locator('[data-producto-id="samo"]')).toHaveAttribute('data-animado', '1', { timeout: 1500 });
  await expect.poll(() => page.evaluate(() =>
    Number(getComputedStyle(document.querySelector('[data-producto-id="samo"] [data-producto-foto]')).opacity)),
  { timeout: 1500 }).toBeLessThan(1);
  await page.evaluate(() => {
    document.querySelector('[data-agregar="samo"]').scrollIntoView({ block: 'center' });
  });
  await expect.poll(() => page.evaluate(() => {
    const r = document.querySelector('[data-agregar="samo"]').getBoundingClientRect();
    return r.top >= 0 && r.bottom <= innerHeight;
  }), { timeout: 1000 }).toBe(true);
  const caja = await page.locator('[data-agregar="samo"]').boundingBox();
  const centro = { x: caja.x + caja.width / 2, y: caja.y + caja.height / 2 };
  const inicio = Date.now();
  if (testInfo.project.use?.hasTouch) await page.touchscreen.tap(centro.x, centro.y);
  else await page.mouse.click(centro.x, centro.y);
  await expect.poll(() => page.evaluate(() => window.__agregados.length), { timeout: 800 })
    .toBeGreaterThan(0);
  expect(Date.now() - inicio).toBeLessThan(800);
});

test('movimiento reducido sin desplazamiento', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await abrir(page, false);
  await expect(page.locator('html')).not.toHaveClass(/anima/);
  const fotos = await page.locator('#menu [data-producto-foto]').evaluateAll((nodos) =>
    nodos.map((n) => {
      const estilo = getComputedStyle(n);
      return { opacity: estilo.opacity, transform: estilo.transform };
    }));
  expect(fotos.length).toBeGreaterThan(0);
  for (const foto of fotos) expect(foto).toEqual({ opacity: '1', transform: 'none' });
});

test('el genérico se tacha y recién entonces aparece el nombre', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 660 });
  await abrir(page);
  const estado = () => page.evaluate(() => {
    const card = document.querySelector('[data-producto-id="crwns"]');
    const p = card.querySelector('.tarjeta-ovrs__generico');
    const s = p.querySelector('s');
    const trazo = p.querySelector('.tarjeta-ovrs__tachado');
    const nombre = card.querySelector('.tarjeta-ovrs__nombre');
    return {
      visto: p.dataset.genericoVisto ?? null,
      clip: getComputedStyle(trazo).clipPath,
      opacidad: getComputedStyle(nombre).opacity,
      texto: p.textContent,
      s: s.textContent,
      ariaHidden: s.getAttribute('aria-hidden'),
    };
  });

  const antes = await estado();
  expect(antes.visto).toBeNull();
  expect(antes.clip).toContain('100%');
  expect(Number(antes.opacidad)).toBeLessThan(0.05);

  await page.evaluate(() => {
    document.querySelector('[data-producto-id="crwns"] .tarjeta-ovrs__generico')
      .scrollIntoView({ block: 'center' });
  });
  await expect.poll(async () => (await estado()).visto, { timeout: 3000 }).toBe('1');
  await expect.poll(async () => (await estado()).opacidad, { timeout: 1500 }).toBe('1');
  const despues = await estado();
  expect(despues.clip).toBe('none');
  expect(despues.texto).toBe('No es Onion rings: es');
  expect(despues.s).toBe('Onion rings');
  expect(despues.ariaHidden).toBeNull();

  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(200);
  await page.evaluate(() => {
    document.querySelector('[data-producto-id="crwns"] .tarjeta-ovrs__generico')
      .scrollIntoView({ block: 'center' });
  });
  await page.waitForTimeout(150);
  const repetido = await estado();
  expect(repetido.visto).toBe('1');
  expect(repetido.opacidad).toBe('1');
  expect(repetido.clip).toBe('none');
});

test('globo por debajo de 1200: dentro de la foto, letra 16 y sin tapar textos', async ({ page }) => {
  for (const [width, height] of [[360, 660], [1024, 768]]) {
    await page.setViewportSize({ width, height });
    await abrir(page);
    const fila = page.locator('[data-producto-id="disfraz"]');
    await fila.evaluate((n) => n.scrollIntoView({ block: 'center' }));
    const globo = fila.locator('[data-globo-fila]');
    await expect(globo).toBeVisible({ timeout: 2000 });
    const datos = await fila.evaluate((n) => {
      const g = n.querySelector('[data-globo-fila]');
      const cg = g.getBoundingClientRect();
      const m = n.querySelector('.fila__media').getBoundingClientRect();
      const cs = getComputedStyle(g);
      const cruza = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1
        && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
      const textos = ['.fila__nombre', '.fila__precio', '.fila__ingredientes', '.mas']
        .map((sel) => n.querySelector(sel).getBoundingClientRect());
      return {
        box: { left: cg.left, right: cg.right, top: cg.top, bottom: cg.bottom, width: cg.width },
        media: { left: m.left, right: m.right, top: m.top, bottom: m.bottom },
        fontSize: parseFloat(cs.fontSize),
        solapa: textos.filter((t) => cruza(cg, t)).length,
      };
    });
    expect(datos.fontSize, `letra a ${width}`).toBeGreaterThanOrEqual(16);
    expect(datos.box.width, `ancho a ${width}`).toBeLessThanOrEqual(112.5);
    expect(datos.box.left, `izquierda a ${width}`).toBeGreaterThanOrEqual(datos.media.left - 1);
    expect(datos.box.top, `arriba a ${width}`).toBeGreaterThanOrEqual(datos.media.top - 1);
    expect(datos.box.right, `derecha a ${width}`).toBeLessThanOrEqual(datos.media.right + 1);
    expect(datos.box.bottom, `abajo a ${width}`).toBeLessThanOrEqual(datos.media.bottom + 1);
    expect(datos.solapa, `textos a ${width}`).toBe(0);
  }
});

test('globo móvil: entra tras el animal, se queda 2,6 s, se va y repite al volver', async ({ page }) => {
  test.setTimeout(30000);
  await page.setViewportSize({ width: 390, height: 660 });
  await abrir(page);
  const fila = page.locator('[data-producto-id="disfraz"]');
  const animal = fila.locator('[data-personaje-fila]');
  const globo = fila.locator('[data-globo-fila]');
  const opacidad = (loc) => loc.evaluate((n) => Number(getComputedStyle(n).opacity));

  await fila.evaluate((n) => n.scrollIntoView({ block: 'center' }));
  await expect(globo).toBeVisible({ timeout: 2000 });
  await expect.poll(() => opacidad(animal), { timeout: 1500 }).toBeGreaterThan(0.9);
  await expect.poll(() => opacidad(globo), { timeout: 1500 }).toBeGreaterThan(0.9);

  await page.waitForTimeout(2000);
  expect(await opacidad(globo)).toBeGreaterThan(0.9);
  await expect.poll(() => opacidad(globo), { timeout: 1800 }).toBeLessThan(0.1);
  await page.waitForTimeout(500);
  expect(await opacidad(globo)).toBeLessThan(0.1);

  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(250);
  await fila.evaluate((n) => n.scrollIntoView({ block: 'center' }));
  await expect.poll(() => opacidad(globo), { timeout: 1500 }).toBeGreaterThan(0.9);
});

test('sin animacion, en celular no hay globo', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 390, height: 660 });
  await abrir(page, false);
  await expect(page.locator('html')).not.toHaveClass(/anima/);
  const fila = page.locator('[data-producto-id="samo"]');
  await fila.evaluate((n) => n.scrollIntoView({ block: 'center' }));
  await expect(fila.locator('[data-personaje-fila]')).toBeVisible();
  await page.waitForTimeout(300);
  const display = await fila.locator('[data-globo-fila]').evaluate((n) => getComputedStyle(n).display);
  expect(display).toBe('none');
});

test('al recargar vuelve al mismo scroll y no restaura si hay hash', async ({ page }) => {
  test.setTimeout(30000);
  await page.setViewportSize({ width: 390, height: 900 });
  await abrir(page);
  await page.evaluate(() => {
    const sec = document.querySelector('#sala-ovrs');
    const y = sec.getBoundingClientRect().top + window.scrollY + 180;
    window.scrollTo(0, Math.min(y, document.documentElement.scrollHeight - innerHeight));
  });
  await page.waitForTimeout(300);
  const guardado = await page.evaluate(() => Math.round(window.scrollY));
  expect(guardado).toBeGreaterThan(1000);

  await page.reload();
  await page.locator('html.lista').waitFor();
  await expect(page.locator('[data-producto-id]')).toHaveCount(21);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(400);
  const restaurado = await page.evaluate(() => Math.round(window.scrollY));
  expect(Math.abs(restaurado - guardado)).toBeLessThanOrEqual(5);

  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => window.scrollY)).toBeLessThanOrEqual(1);

  await page.evaluate(() => {
    const sec = document.querySelector('#sala-ovrs');
    window.scrollTo(0, Math.min(
      sec.getBoundingClientRect().top + window.scrollY,
      document.documentElement.scrollHeight - innerHeight,
    ));
  });
  await page.waitForTimeout(250);
  const conAncla = await page.evaluate(() => Math.round(window.scrollY));
  expect(conAncla).toBeGreaterThan(1500);

  await page.goto('/?hash=1#sala-burgers');
  await page.locator('html.lista').waitFor();
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(400);
  const posicion = await page.evaluate(() => ({
    y: Math.round(window.scrollY),
    clave: sessionStorage.getItem(`fuego-scroll:${location.pathname}`),
  }));
  expect(Math.abs(posicion.y - conAncla)).toBeGreaterThan(500);
  expect(posicion.clave).toBeNull();
});

test('una visita nueva en la misma pestaña empieza arriba', async ({ page }) => {
  await page.goto('/');
  await page.waitForSelector('html.lista.anima');
  await page.evaluate(() => window.scrollTo(0, 1800));
  await page.goto('/404.html');
  await page.goto('/');
  await page.waitForSelector('html.lista.anima');
  await page.waitForTimeout(400);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
});

// GSAP lento: la página ya está a la vista y la persona puede estar usándola.
const demorarGsap = (page, ms) => page.route('**/vendor/gsap.min.js', async (ruta) => {
  await new Promise((seguir) => setTimeout(seguir, ms));
  await ruta.continue();
});

test('con GSAP lento la recarga no tira hacia atrás a quien siguió bajando', async ({ page }) => {
  await abrir(page);
  await page.evaluate(() => window.scrollTo(0, 2000));
  await page.waitForTimeout(200);
  await demorarGsap(page, 1500);
  await page.reload();
  await page.waitForSelector('html.lista');
  await page.evaluate(() => window.scrollTo(0, 2600));
  await page.waitForSelector('html.anima');
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => Math.round(window.scrollY))).toBe(2600);
});
