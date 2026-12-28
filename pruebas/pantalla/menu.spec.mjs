import { test, expect } from '@playwright/test';

// Instala colectores de eventos en la página antes de interactuar.
async function instalarColector(page) {
  await page.evaluate(() => {
    window.__eventos = [];
    document.addEventListener('producto:agregado', (e) =>
      window.__eventos.push({ tipo: 'producto:agregado', ...e.detail }));
    document.addEventListener('ficha:abrir', (e) =>
      window.__eventos.push({ tipo: 'ficha:abrir', ...e.detail }));
  });
}

async function abrir(page, width = 390, height = 660) {
  await page.setViewportSize({ width, height });
  await page.goto('/');
  await expect(page.locator('[data-producto-id]')).toHaveCount(21);
  await page.evaluate(() => document.fonts.ready);
}

async function bloquearFotos(page) {
  await page.route('**/img/pintura/**', (route) => route.abort());
  await page.route('**/img/personajes/**', (route) => route.abort());
}

async function forzarFotosMenu(page) {
  await page.locator('#menu .imagen img').evaluateAll((imgs) => {
    for (const img of imgs) {
      img.loading = 'eager';
      img.srcset = '';
      img.src = `${img.src}?forzar=1`;
    }
  });
}

async function superposiciones(page, selector) {
  return page.evaluate((selectorBoton) => {
    const texto = [
      '.fila__nombre', '.fila__precio', '.fila__frase', '.fila__ingredientes',
      '.fila__agotado', '.fila__agotado-copia', '.imagen__respaldo',
      '.tarjeta-ovrs__nombre', '.tarjeta-ovrs__precio', '.tarjeta-ovrs__ingredientes',
      '.bebida__nombre', '.bebida__precio',
    ].join(',');
    const intersecta = (a, b) =>
      Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 &&
      Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
    const fallos = [];
    for (const nodo of document.querySelectorAll(selectorBoton)) {
      const estilo = getComputedStyle(nodo);
      if (estilo.display === 'none' || estilo.visibility === 'hidden') continue;
      const fila = nodo.closest('[data-producto-id]');
      if (!fila) continue;
      const caja = nodo.getBoundingClientRect();
      for (const otro of fila.querySelectorAll(texto)) {
        if (nodo.contains(otro)) continue;
        const otroEstilo = getComputedStyle(otro);
        if (otroEstilo.display === 'none' || otroEstilo.visibility === 'hidden') continue;
        const otroCaja = otro.getBoundingClientRect();
        if (!otroCaja.width || !otroCaja.height) continue;
        if (intersecta(caja, otroCaja)) {
          fallos.push({
            nodo: nodo.hasAttribute('data-agregar') ? `agregar:${nodo.dataset.agregar}` : 'globo',
            producto: fila.dataset.productoId,
            texto: otro.className,
          });
        }
      }
    }
    return fallos;
  }, selector);
}

function columnas(page, selector) {
  return page.locator(selector).evaluate((nodo) =>
    getComputedStyle(nodo).gridTemplateColumns.split(' ').filter(Boolean).length);
}

test('21 productos en 4 salas', async ({ page }) => {
  await abrir(page);
  await expect(page.locator('section[data-sala]')).toHaveCount(4);
  const orden = await page.locator('section[data-sala]').evaluateAll((nodos) =>
    nodos.map((n) => n.dataset.sala));
  expect(orden).toEqual(['burgers', 'chkn', 'ovrs', 'bebidas']);
  await expect(page.locator('[data-producto-id]')).toHaveCount(21);
});

test('alto total <= 3950 en 390', async ({ page }) => {
  await abrir(page, 390, 660);
  const alto = await page.locator('#menu').evaluate((n) => n.getBoundingClientRect().height);
  expect(alto).toBeLessThanOrEqual(3950);
  const frases = await page.locator('#sala-burgers .fila__frase').first().evaluate((n) => {
    const e = getComputedStyle(n);
    return { fontSize: e.fontSize, lineHeight: e.lineHeight };
  });
  expect(frases.fontSize).toBe('20px');
  expect(parseFloat(frases.lineHeight) / parseFloat(frases.fontSize)).toBeCloseTo(1.15, 2);
});

test('Confesión es el primero y la destacada mide 220 en celular', async ({ page }) => {
  await abrir(page, 390, 660);
  const ids = await page.locator('#sala-burgers [data-producto-id]').evaluateAll((nodos) =>
    nodos.map((n) => n.dataset.productoId));
  expect(ids[0]).toBe('confesion');
  const medidas = await page.locator('#sala-burgers .fila--destacada').evaluate((n) => {
    const media = n.querySelector('.fila__media').getBoundingClientRect();
    const corona = n.querySelector('.fila__corona').getBoundingClientRect();
    const boton = n.querySelector('[data-agregar]');
    const cajaBoton = boton.getBoundingClientRect();
    return {
      media: [media.width, media.height],
      corona: [corona.width, corona.height],
      boton: boton.textContent,
      clases: boton.className,
      anchoBoton: cajaBoton.width,
      altoBoton: cajaBoton.height,
      fondoBoton: getComputedStyle(boton).backgroundColor,
      colorBoton: getComputedStyle(boton).color,
      etiqueta: boton.getAttribute('aria-label'),
      nombre: getComputedStyle(n.querySelector('.fila__nombre')).fontSize,
      precio: getComputedStyle(n.querySelector('.fila__precio')).fontSize,
    };
  });
  expect(medidas.media).toEqual([220, 220]);
  expect(medidas.corona).toEqual([48, 48]);
  expect(medidas.boton).toBe('Agregar · Bs 65');
  expect(medidas.clases).toContain('boton--papel');
  expect(medidas.anchoBoton).toBeGreaterThan(300);
  expect(medidas.altoBoton).toBeGreaterThanOrEqual(56);
  expect(medidas.fondoBoton).toBe('rgb(243, 181, 41)');
  expect(medidas.colorBoton).toBe('rgb(10, 8, 8)');
  expect(medidas.etiqueta).toBe('Agregar · Bs 65, Confesión');
  expect(medidas.nombre).toBe('40px');
  expect(medidas.precio).toBe('32px');
});

test('el aria-label de la destacada no se pisa al repintar cantidades', async ({ page }) => {
  await abrir(page, 390, 660);
  await page.evaluate(() => document.dispatchEvent(new Event('pedido:cambio')));
  await expect(page.locator('.fila--destacada [data-agregar]'))
    .toHaveAttribute('aria-label', 'Agregar · Bs 65, Confesión');
  const areas = await page.evaluate(() => {
    const alturas = ['.fila__nombre', '.tarjeta-ovrs__nombre', '.bebida__nombre'].map((sel) => {
      const el = document.querySelector(sel);
      const antes = getComputedStyle(el, '::before');
      return { sel, content: antes.content, height: parseFloat(antes.height), position: getComputedStyle(el).position };
    });
    return alturas;
  });
  for (const area of areas) {
    expect(area.content, area.sel).not.toBe('none');
    expect(area.height, area.sel).toBeGreaterThanOrEqual(44);
    expect(area.position, area.sel).toBe('relative');
  }
});

test('mas en Samo agrega simple', async ({ page }) => {
  await abrir(page);
  await instalarColector(page);
  await page.click('[data-agregar="samo"]');
  const eventos = await page.evaluate(() => window.__eventos);
  const agregado = eventos.find((e) => e.tipo === 'producto:agregado');
  expect(agregado).toBeTruthy();
  expect(agregado.productoId).toBe('samo');
  const linea = await page.evaluate(() => {
    const p = JSON.parse(localStorage.getItem('fuego-pedido'));
    return p.lineas.find((l) => l.productoId === 'samo');
  });
  expect(linea.varianteId).toBe('simple');
  expect(linea.cantidad).toBe(1);
});

test('mas en productos obligatorios abre ficha', async ({ page }) => {
  await abrir(page);
  await instalarColector(page);
  for (const id of ['gaseosas', 'agua', 'tenders', 'chkn-ovrs']) {
    await page.evaluate(() => { window.__eventos = []; });
    await page.click(`[data-agregar="${id}"]`);
    const eventos = await page.evaluate(() => window.__eventos);
    const ficha = eventos.find((e) => e.tipo === 'ficha:abrir');
    expect(ficha, id).toBeTruthy();
    expect(ficha.productoId).toBe(id);
    const agregado = eventos.find((e) => e.tipo === 'producto:agregado');
    expect(agregado, id).toBeFalsy();
    await page.evaluate(() => {
      const dialog = document.querySelector('#ficha');
      if (dialog?.open) dialog.close();
    });
  }
});

test('navegar categoria deja titulo visible', async ({ page }) => {
  await abrir(page);
  await page.click('[data-cat="bebidas"]');
  await page.waitForTimeout(150);
  const tituloTop = await page.locator('#sala-bebidas [data-sala-titulo]').evaluate((n) => n.getBoundingClientRect().top);
  const catsBottom = await page.locator('.menu__cats').evaluate((n) => n.getBoundingClientRect().bottom);
  expect(tituloTop).toBeGreaterThanOrEqual(catsBottom);
});

test('sin fotos se leen nombre y precio', async ({ page }) => {
  await bloquearFotos(page);
  await abrir(page);
  await forzarFotosMenu(page);
  await page.waitForFunction(() => document.querySelectorAll('#menu .imagen--sin-foto').length === 19);
  const items = page.locator('[data-producto-id]');
  for (let i = 0; i < 21; i++) {
    const item = items.nth(i);
    const nombre = item.locator('.fila__nombre, .tarjeta-ovrs__nombre, .bebida__nombre').first();
    const precio = item.locator('.fila__precio, .tarjeta-ovrs__precio, .bebida__precio').first();
    await expect(nombre).toBeVisible();
    await expect(precio).toBeVisible();
    const caja = await nombre.boundingBox();
    expect(caja.height).toBeGreaterThan(0);
  }
});

test('el respaldo sin foto tiene texto papel visible', async ({ page }) => {
  await bloquearFotos(page);
  await abrir(page);
  await forzarFotosMenu(page);
  await page.waitForFunction(() => document.querySelectorAll('#menu .imagen--sin-foto').length === 19);
  const estilos = await page.locator('#menu .imagen--sin-foto .imagen__respaldo').evaluateAll((nodos) =>
    nodos.map((n) => {
      const estilo = getComputedStyle(n);
      const caja = n.getBoundingClientRect();
      return { color: estilo.color, opacity: estilo.opacity, zIndex: estilo.zIndex, ancho: caja.width, alto: caja.height };
    }));
  expect(estilos).toHaveLength(19);
  for (const estilo of estilos) {
    expect(estilo.color).toBe('rgb(247, 247, 235)');
    expect(estilo.opacity).toBe('1');
    expect(Number(estilo.zIndex)).toBeGreaterThanOrEqual(1);
    expect(estilo.ancho).toBeGreaterThan(0);
    expect(estilo.alto).toBeGreaterThan(0);
  }
});

test('los globos tienen frases de animal y quedan ocultos sin imagen', async ({ page }) => {
  await bloquearFotos(page);
  await abrir(page);
  await page.waitForTimeout(150);
  const frases = await page.locator('[data-globo-fila]').evaluateAll((nodos) =>
    Object.fromEntries(nodos.map((n) => [n.closest('[data-producto-id]').dataset.productoId, n.textContent])));
  expect(frases).toEqual({
    samo: 'La primera. ¿Para qué correr?',
    beso: 'Con chela o nada.',
    emmy: 'No lloré. Fue la salsa.',
    disfraz: 'Tiene lechuga. Cuenta.',
  });
  await expect(page.locator('[data-personaje-fila]')).toHaveCount(4);
  for (const id of ['samo', 'disfraz', 'beso', 'emmy']) {
    const fila = page.locator(`[data-producto-id="${id}"]`);
    await fila.scrollIntoViewIfNeeded();
    await expect(fila.locator('[data-personaje-fila]')).toBeHidden();
    await expect(fila.locator('[data-globo-fila]')).toBeHidden();
  }
});

test('ningún agregar ni globo se superpone con texto de su fila', async ({ page }) => {
  for (const [width, height] of [[390, 660], [1440, 900]]) {
    await abrir(page, width, height);
    expect(await superposiciones(page, '[data-agregar]'), `agregar a ${width}`).toEqual([]);
    expect(await superposiciones(page, '[data-globo-fila]'), `globo a ${width}`).toEqual([]);
  }
});

test('nombre y precio comparten línea en Burgers y CHKN', async ({ page }) => {
  for (const [width, height] of [[390, 660], [1440, 900]]) {
    await abrir(page, width, height);
    const diferencias = await page.locator('#sala-burgers .fila, #sala-chkn .fila').evaluateAll((filas) =>
      filas.map((fila) => {
        const nombre = fila.querySelector('.fila__nombre').getBoundingClientRect();
        const precio = fila.querySelector('.fila__precio').getBoundingClientRect();
        return Math.abs((nombre.top + nombre.bottom) / 2 - (precio.top + precio.bottom) / 2);
      }));
    for (const diferencia of diferencias) {
      expect(diferencia, `diferencia a ${width}`).toBeLessThan(12);
    }
  }
});

test('a 360 px no hay desborde', async ({ page }) => {
  await abrir(page, 360, 660);
  const sobra = await page.evaluate(() =>
    document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(sobra).toBeLessThanOrEqual(0);
});

test('escritorio tiene título ancho en una línea', async ({ page }) => {
  await abrir(page, 1440, 900);
  const titulo = await page.locator('[data-menu-titulo]').evaluate((n) => {
    const caja = n.getBoundingClientRect();
    const estilo = getComputedStyle(n);
    const altoTexto = caja.height - parseFloat(estilo.paddingTop) - parseFloat(estilo.paddingBottom);
    return { ancho: caja.width, altoTexto, whitespace: estilo.whiteSpace };
  });
  expect(titulo.ancho).toBeGreaterThanOrEqual(1000);
  expect(titulo.altoTexto).toBeLessThanOrEqual(180);
  expect(titulo.whitespace).toBe('nowrap');
});

test('escritorio respeta grids, imágenes y título de sala', async ({ page }) => {
  await abrir(page, 1440, 900);
  expect(await columnas(page, '#sala-burgers .sala__lista')).toBe(12);
  expect(await columnas(page, '#sala-chkn .sala__lista')).toBe(2);
  expect(await columnas(page, '#sala-ovrs .sala__grid-ovrs')).toBe(4);
  expect(await columnas(page, '#sala-bebidas .sala__bebidas')).toBe(2);
  const medidas = await page.locator('#sala-burgers').evaluate((sala) => {
    const destacada = sala.querySelector('.fila--destacada');
    const estilo = getComputedStyle(destacada);
    const media = destacada.querySelector('.fila__media').getBoundingClientRect();
    const resto = [...sala.querySelectorAll('.sala__resto .fila')];
    const titulo = sala.querySelector('[data-sala-titulo]');
    const garabato = sala.querySelector('.sala__garabato').getBoundingClientRect();
    return {
      posicion: estilo.position,
      top: estilo.top,
      media: [media.width, media.height],
      resto: resto.length,
      restosMismaColumna: resto.every((n) => Math.abs(n.getBoundingClientRect().left - resto[0].getBoundingClientRect().left) < 1),
      imagenResto: resto.every((n) => n.querySelector('.fila__media').getBoundingClientRect().width === 144),
      tituloSala: getComputedStyle(titulo).fontSize,
      garabato: [garabato.width, garabato.height],
      colorGarabato: getComputedStyle(sala.querySelector('.sala__garabato')).color,
    };
  });
  expect(medidas.posicion).toBe('sticky');
  expect(medidas.top).toBe('88px');
  expect(medidas.media).toEqual([420, 420]);
  expect(medidas.resto).toBe(7);
  expect(medidas.restosMismaColumna).toBe(true);
  expect(medidas.imagenResto).toBe(true);
  expect(medidas.tituloSala).toBe('80px');
  expect(medidas.garabato).toEqual([160, 160]);
  expect(medidas.colorGarabato).toBe('rgb(243, 224, 188)');
});

test('al recargar con pedido guardado, el + muestra la cantidad', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('fuego-pedido', JSON.stringify({
      lineas: [
        { productoId: 'samo', varianteId: 'simple', opciones: {}, nota: '', cantidad: 2, clave: 'samo|simple||', nombre: 'Samo' },
        { productoId: 'beso', opciones: {}, nota: '', cantidad: 1, clave: 'beso|||', nombre: 'Beso' },
      ],
      entrega: 'delivery', pago: 'efectivo', nombre: '', direccion: '',
    }));
  });
  await abrir(page);
  await expect(page.locator('[data-agregar="samo"]')).toHaveText('2');
  await expect(page.locator('[data-agregar="beso"]')).toHaveText('1');
  await expect(page.locator('[data-agregar="disfraz"]')).toHaveText('+');
});

const ANIMALES = { samo: 'perezoso', disfraz: 'peta', beso: 'jucumari' };
const cruza = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

test('cada animal asoma en su burger sin tapar textos ni el +', async ({ page }) => {
  for (const [ancho, alto] of [[360, 660], [1024, 768], [1440, 900]]) {
    await abrir(page, ancho, alto);
    for (const id of Object.keys(ANIMALES)) {
      const fila = page.locator(`[data-producto-id="${id}"]`);
      await fila.scrollIntoViewIfNeeded();
      const animal = fila.locator('[data-personaje-fila]');
      await expect(animal).toBeVisible();
      const cajas = [await animal.boundingBox()];
      const globo = fila.locator('[data-globo-fila]');
      if (ancho >= 1200) await expect(globo).toBeVisible();
      if (await globo.isVisible()) cajas.push(await globo.boundingBox());
      for (const parte of ['.fila__nombre', '.fila__precio', '.fila__frase', '.fila__ingredientes', '.mas']) {
        const zona = await fila.locator(parte).boundingBox();
        for (const caja of cajas) expect(cruza(caja, zona), `${id} ${parte} a ${ancho}`).toBe(false);
      }
      if (ancho >= 1200) {
        const destacada = await page.locator('.fila--destacada .fila__media').boundingBox();
        expect(cruza(cajas[1], destacada)).toBe(false);
      }
    }
  }
});

test('el tachado de Beso cubre el nombre y no llega al precio', async ({ page }) => {
  for (const [ancho, alto] of [[360, 660], [390, 660], [1440, 900]]) {
    await abrir(page, ancho, alto);
    const fila = page.locator('[data-producto-id="beso"]');
    const trazo = await fila.locator('.fila__tachado').boundingBox();
    const precio = await fila.locator('.fila__precio').boundingBox();
    expect(trazo.width).toBeGreaterThan(40);
    expect(trazo.x + trazo.width).toBeLessThan(precio.x);
  }
});

test('la frase de Beso se lee entera', async ({ page }) => {
  await abrir(page, 360, 660);
  const frase = page.locator('[data-producto-id="beso"] .fila__frase');
  await expect(frase).toContainText("Huari's lover");
  expect(await frase.evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThan(8);
});

test('nombre, frase e ingredientes van seguidos en escritorio', async ({ page }) => {
  await abrir(page, 1440, 900);
  for (const id of ['samo', 'basquiat']) {
    const fila = page.locator(`[data-producto-id="${id}"]`);
    const frase = await fila.locator('.fila__frase').boundingBox();
    const ingredientes = await fila.locator('.fila__ingredientes').boundingBox();
    expect(ingredientes.y - frase.y - frase.height).toBeLessThanOrEqual(8);
  }
});

test('la barra de categorías queda pegada arriba al bajar', async ({ page }) => {
  await abrir(page);
  await page.locator('[data-producto-id="emmy"]').scrollIntoViewIfNeeded();
  const destino = await page.evaluate(() => window.scrollY + 300);
  await page.evaluate((y) => window.scrollTo(0, y), destino);
  await expect.poll(async () => Math.round((await page.locator('.menu__cats').boundingBox()).y)).toBe(0);
});

test('tocar la foto o el nombre abre la ficha de ese plato y al cerrar vuelve el foco', async ({ page }) => {
  await abrir(page);
  for (const [id, parte, nombre] of [['samo', '.fila__media', 'Samo'], ['basquiat', '.fila__nombre', 'Basquiat'], ['crwns', '[data-abrir-ficha]', "CRWN'S"]]) {
    const boton = page.locator(`[data-producto-id="${id}"]`).locator(parte).first();
    if (!(await boton.count())) throw new Error(`No existe ${id} ${parte}`);
    await boton.click();
    await expect(page.locator('#ficha')).toBeVisible();
    await expect(page.locator('#ficha')).toContainText(new RegExp(nombre, 'i'));
    await page.keyboard.press('Escape');
    await expect(page.locator('#ficha')).toBeHidden();
    await expect(boton).toBeFocused();
  }
});

test('genérico de OVR\'S se lee, se tacha y queda accesible sin animación', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const [width, fontSize] of [[390, '18px'], [1024, '20px']]) {
    await abrir(page, width, 660);
    await expect(page.locator('html')).not.toHaveClass(/anima/);
    await expect(page.locator('.tarjeta-ovrs[data-generico]')).toHaveCount(3);
    const datos = await page.locator('.tarjeta-ovrs[data-generico]').evaluateAll((cards) =>
      cards.map((card) => {
        const p = card.querySelector('.tarjeta-ovrs__generico');
        const s = p.querySelector('s');
        const trazo = p.querySelector('.tarjeta-ovrs__tachado');
        const nombre = card.querySelector('.tarjeta-ovrs__nombre');
        const cajaS = s.getBoundingClientRect();
        const cajaTrazo = trazo.getBoundingClientRect();
        return {
          id: card.dataset.productoId,
          texto: p.textContent,
          generico: s.textContent,
          ariaHidden: s.getAttribute('aria-hidden'),
          fontSize: getComputedStyle(p).fontSize,
          familia: getComputedStyle(p).fontFamily,
          color: getComputedStyle(p).color,
          trazoFondo: getComputedStyle(trazo).backgroundColor,
          trazoClip: getComputedStyle(trazo).clipPath,
          nombreOpacity: getComputedStyle(nombre).opacity,
          anchoS: cajaS.width,
          altoS: cajaS.height,
          anchoTrazo: cajaTrazo.width,
          altoTrazo: cajaTrazo.height,
        };
      }));
    const esperados = {
      crwns: ['No es Onion rings: es', 'Onion rings'],
      'confesion-ovrs': ['No es Loaded fries: es', 'Loaded fries'],
      'yellow-sub': ['No es Loaded fries: es', 'Loaded fries'],
    };
    expect(datos.map((d) => d.id).sort()).toEqual(Object.keys(esperados).sort());
    for (const d of datos) {
      expect(d.texto, d.id).toBe(esperados[d.id][0]);
      expect(d.generico, d.id).toBe(esperados[d.id][1]);
      expect(d.ariaHidden, d.id).toBeNull();
      expect(d.fontSize, `${d.id} a ${width}`).toBe(fontSize);
      expect(d.familia).toContain('Covered By Your Grace');
      expect(d.color).toBe('rgb(10, 8, 8)');
      expect(d.trazoFondo).toBe('rgb(171, 14, 16)');
      expect(d.trazoClip, `${d.id} a ${width}`).toBe('none');
      expect(d.nombreOpacity, `${d.id} a ${width}`).toBe('1');
      expect(d.anchoS).toBeGreaterThan(0);
      expect(d.altoS).toBeGreaterThan(0);
      expect(d.anchoTrazo).toBeLessThanOrEqual(d.anchoS + 14);
      expect(d.altoTrazo).toBeGreaterThanOrEqual(2);
    }
    await expect(page.locator('[data-producto-id="papa-frita"] .tarjeta-ovrs__generico')).toHaveCount(0);
  }
});

test('OVR\'S en celular: ingredientes a lo ancho y pie con precio y + abajo', async ({ page }) => {
  for (const [width, height] of [[360, 660], [390, 660]]) {
    await abrir(page, width, height);
    const tarjetas = await page.locator('.tarjeta-ovrs').evaluateAll((cards) =>
      cards.map((card) => {
        const c = card.getBoundingClientRect();
        const ing = card.querySelector('.tarjeta-ovrs__ingredientes').getBoundingClientRect();
        const pie = card.querySelector('.tarjeta-ovrs__pie').getBoundingClientRect();
        const precio = card.querySelector('.tarjeta-ovrs__precio').getBoundingClientRect();
        const mas = card.querySelector('.mas').getBoundingClientRect();
        return {
          top: c.top,
          bottom: c.bottom,
          height: c.height,
          ancho: c.width,
          ing: { bottom: ing.bottom, width: ing.width },
          pie: { top: pie.top, bottom: pie.bottom },
          precio: { left: precio.left, cy: (precio.top + precio.bottom) / 2 },
          mas: { left: mas.left, cy: (mas.top + mas.bottom) / 2 },
        };
      }));
    expect(tarjetas).toHaveLength(4);
    for (const t of tarjetas) {
      expect(t.ing.width, `ingredientes a ${width}`).toBeGreaterThanOrEqual(t.ancho - 26);
      expect(t.precio.left).toBeLessThan(t.mas.left);
      expect(Math.abs(t.precio.cy - t.mas.cy)).toBeLessThan(4);
      expect(t.pie.top).toBeGreaterThanOrEqual(t.ing.bottom - 1);
      expect(t.bottom - t.pie.bottom).toBeLessThanOrEqual(12);
    }
    const filas = new Map();
    for (const t of tarjetas) {
      const clave = Math.round(t.top);
      filas.set(clave, [...(filas.get(clave) ?? []), t]);
    }
    for (const fila of filas.values()) {
      expect(fila).toHaveLength(2);
      expect(Math.max(...fila.map((t) => t.height)) - Math.min(...fila.map((t) => t.height))).toBeLessThanOrEqual(1);
      expect(Math.max(...fila.map((t) => t.pie.bottom)) - Math.min(...fila.map((t) => t.pie.bottom))).toBeLessThanOrEqual(1);
    }
  }
});

test('categoría activa única e indicador visible y quieto sin animación', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await abrir(page, 390, 660);
  await expect(page.locator('html')).not.toHaveClass(/anima/);
  const estado = () => page.evaluate(() => {
    const ind = document.querySelector('[data-cat-indicador]');
    const cs = getComputedStyle(ind);
    const r = ind.getBoundingClientRect();
    const activas = [...document.querySelectorAll('[data-cat][aria-current="true"]')].map((a) => a.dataset.cat);
    const cat = document.querySelector(`[data-cat="${activas[0]}"]`);
    const c = cat?.getBoundingClientRect();
    const ccs = getComputedStyle(ind);
    return {
      activas,
      bg: cs.backgroundColor,
      borde: cs.borderTopColor,
      bordeAncho: cs.borderTopWidth,
      display: cs.display,
      position: cs.position,
      z: Number(cs.zIndex),
      zCat: Number(getComputedStyle(cat).zIndex),
      transicion: ccs.transitionDuration,
      alineacion: c ? Math.max(
        Math.abs(r.left - c.left), Math.abs(r.right - c.right),
        Math.abs(r.top - c.top), Math.abs(r.bottom - c.bottom),
      ) : null,
    };
  });
  const inicial = await estado();
  expect(inicial.activas).toEqual(['burgers']);
  expect(inicial.display).toBe('block');
  expect(inicial.position).toBe('absolute');
  expect(inicial.bg).toBe('rgb(243, 181, 41)');
  expect(inicial.borde).toBe('rgb(10, 8, 8)');
  expect(inicial.bordeAncho).toBe('2px');
  expect(inicial.z).toBeLessThan(inicial.zCat);
  expect(inicial.transicion).not.toContain('0.26s');
  expect(inicial.alineacion).toBeLessThan(1.5);

  await page.click('[data-cat="bebidas"]');
  await expect.poll(async () => (await estado()).alineacion, { timeout: 1000 }).toBeLessThan(1.5);
  const final = await estado();
  expect(final.activas).toEqual(['bebidas']);
  expect(final.transicion).not.toContain('0.26s');
});

test('solo js/menu.js decide la categoría activa y el indicador la sigue', async ({ page }) => {
  await abrir(page, 390, 660);
  const activo = () => page.evaluate(() => {
    const activas = [...document.querySelectorAll('[data-cat][aria-current="true"]')];
    const ind = document.querySelector('[data-cat-indicador]').getBoundingClientRect();
    const cat = activas[0]?.getBoundingClientRect();
    return {
      activas: activas.map((a) => a.dataset.cat),
      diff: cat ? Math.max(Math.abs(ind.left - cat.left), Math.abs(ind.right - cat.right)) : null,
    };
  });
  for (const id of ['burgers', 'chkn', 'ovrs', 'bebidas', 'ovrs', 'chkn']) {
    await page.evaluate((sala) => {
      const sec = document.querySelector(`#sala-${sala}`);
      const y = sec.getBoundingClientRect().top + window.scrollY - window.innerHeight * 0.42 + 20;
      window.scrollTo(0, Math.max(0, y));
    }, id);
    await expect.poll(async () => (await activo()).activas, { timeout: 1500 }).toEqual([id]);
    await expect.poll(async () => (await activo()).diff, { timeout: 2000 }).toBeLessThan(2);
  }
});

test('título y foto de la destacada caben entre 900 y 1200 px', async ({ page }) => {
  for (const width of [900, 1024, 1200]) {
    await abrir(page, width, 900);
    const datos = await page.evaluate(() => {
      const titulo = document.querySelector('[data-menu-titulo]');
      const cs = getComputedStyle(titulo);
      const tr = titulo.getBoundingClientRect();
      const destacada = document.querySelector('.fila--destacada');
      const caja = destacada.getBoundingClientRect();
      const media = destacada.querySelector('.fila__media').getBoundingClientRect();
      return {
        sobra: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        fontSize: parseFloat(cs.fontSize),
        whiteSpace: cs.whiteSpace,
        tituloRight: tr.right,
        viewport: innerWidth,
        media: { w: media.width, h: media.height, left: media.left, right: media.right },
        card: { left: caja.left, right: caja.right },
      };
    });
    expect(datos.sobra, `desborde a ${width}`).toBeLessThanOrEqual(0);
    expect(datos.whiteSpace).toBe('nowrap');
    expect(datos.fontSize, `letra a ${width}`).toBeLessThanOrEqual(150);
    expect(datos.tituloRight, `título a ${width}`).toBeLessThanOrEqual(datos.viewport);
    expect(datos.media.w, `foto a ${width}`).toBeLessThanOrEqual(420.5);
    expect(Math.abs(datos.media.w - datos.media.h), `proporción a ${width}`).toBeLessThan(1);
    expect(datos.media.left, `borde izq a ${width}`).toBeGreaterThanOrEqual(datos.card.left - 0.5);
    expect(datos.media.right, `borde der a ${width}`).toBeLessThanOrEqual(datos.card.right + 0.5);
  }
});

test('el título de cada sala queda visible al navegar subiendo y bajando', async ({ page }) => {
  for (const [width, height] of [[390, 660], [1440, 900]]) {
    await abrir(page, width, height);
    for (const id of ['chkn', 'ovrs', 'bebidas', 'ovrs', 'chkn', 'burgers']) {
      await page.click(`[data-cat="${id}"]`);
      await expect.poll(() => page.evaluate((sala) => {
        const titulo = document.querySelector(`#sala-${sala} [data-sala-titulo]`).getBoundingClientRect();
        const cats = document.querySelector('.menu__cats').getBoundingClientRect();
        const barra = document.getElementById('barra');
        const cb = barra.getBoundingClientRect();
        const fija = getComputedStyle(barra).position === 'fixed' ? cb.bottom : 0;
        const limite = Math.max(cats.bottom, fija);
        return Math.min(titulo.top - limite, innerHeight - titulo.bottom);
      }, id), { timeout: 1500 }).toBeGreaterThanOrEqual(-0.5);
    }
  }
});
