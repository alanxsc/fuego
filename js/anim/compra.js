// Compra: A19 a A23. Solo mira lo que la compra ya hizo; nada de acá agrega, abre ni cierra.

const CLAVE_CORONA = 'fuego-corona';

export function animar(gsap) {
  const ficha = document.getElementById('ficha');
  const panel = document.getElementById('pedido');
  const partes = [
    ficha && deLaFila(gsap, ficha),
    ficha && precio(gsap, ficha),
    ficha && terceraSalsa(gsap, ficha),
    vuelos(gsap),
    panel && ticket(gsap, panel),
  ].filter(Boolean);
  return () => partes.forEach((parar) => parar());
}

function escuchar(donde, nombre, f) {
  donde.addEventListener(nombre, f);
  return () => donde.removeEventListener(nombre, f);
}

const seVe = (r) => r && r.width > 0 && r.bottom > 0 && r.top < window.innerHeight;

function copiaDe(img, clase) {
  const copia = document.createElement('img');
  copia.src = img.currentSrc || img.src;
  copia.alt = '';
  copia.className = clase;
  copia.setAttribute('aria-hidden', 'true');
  return copia;
}

// A19: la copia vive dentro del diálogo; fuera quedaría tapada por la capa modal.
function deLaFila(gsap, ficha) {
  let cancelar = () => {};
  const abrir = (e) => {
    cancelar();
    const origen = e.detail?.origen;
    const foto = origen?.querySelector?.('[data-producto-foto] img')
      ?? origen?.closest?.('[data-producto-id]')?.querySelector('[data-producto-foto] img');
    const destino = ficha.querySelector('.ficha__foto [data-producto-foto]');
    if (!ficha.open || !destino?.querySelector('img') || !foto?.complete) return;
    const de = foto.getBoundingClientRect();
    const a = destino.getBoundingClientRect();
    if (!seVe(de) || !a.width) return;

    const copia = copiaDe(foto, 'vuelo-ficha');
    Object.assign(copia.style, { left: `${a.left}px`, top: `${a.top}px`, width: `${a.width}px`, height: `${a.height}px` });
    ficha.append(copia);
    gsap.set(destino, { opacity: 0 });

    let tween;
    const fin = () => {
      cancelar = () => {};
      copia.remove();
      gsap.set(destino, { clearProps: 'opacity' });
      tween?.kill();
    };
    tween = gsap.fromTo(copia,
      { x: de.left - a.left, y: de.top - a.top, scale: de.width / a.width, transformOrigin: '0 0' },
      { x: 0, y: 0, scale: 1, duration: 0.32, ease: 'power4.out', onComplete: fin });
    cancelar = fin;
  };
  const quitar = [
    escuchar(document, 'ficha:abrir', abrir),
    // El close llega en diferido: la ficha pudo haberse abierto de nuevo.
    escuchar(ficha, 'close', () => { if (!ficha.open) cancelar(); }),
  ];
  return () => { quitar.forEach((f) => f()); cancelar(); };
}

// A20: ficha.js escribe el total; acá solo se hacen rodar las cifras ya escritas.
function precio(gsap, ficha) {
  let caja = null;
  let texto = '';
  let cifras = null;
  let tween = null;

  const soltar = () => { tween?.kill(); tween = null; };
  const mirar = () => {
    const nueva = ficha.querySelector('[data-precio-ficha]');
    if (!nueva) return;
    const ahora = nueva.textContent;
    if (nueva !== caja) {
      soltar();
      caja = nueva;
      texto = ahora;
      cifras = null;
      return;
    }
    if (ahora === texto) return;
    const sube = Number(ahora.replace(/\D/g, '')) > Number(texto.replace(/\D/g, ''));
    const desde = tween?.isActive() ? Number(gsap.getProperty(cifras, 'yPercent')) : (sube ? 100 : -100);
    soltar();
    texto = ahora;

    const [, prefijo, numero] = ahora.match(/^(\D*)(.*)$/);
    const ventana = document.createElement('span');
    ventana.className = 'precio-ventana';
    cifras = document.createElement('span');
    cifras.className = 'precio-cifras';
    cifras.textContent = numero;
    ventana.append(cifras);
    caja.replaceChildren(prefijo, ventana);
    observador.takeRecords();
    tween = gsap.fromTo(cifras, { yPercent: desde }, { yPercent: 0, duration: 0.22, ease: 'power4.out', clearProps: 'transform' });
  };
  const observador = new MutationObserver(mirar);
  observador.observe(ficha, { childList: true, subtree: true });
  const quitar = escuchar(ficha, 'close', () => { if (!ficha.open) soltar(); });
  return () => { observador.disconnect(); quitar(); soltar(); };
}

// A21: la casilla deshabilitada no da click ni change, pero sí pointerup.
function terceraSalsa(gsap, ficha) {
  let tl = null;
  const soltar = () => {
    if (!tl) return;
    const tocados = tl.getChildren().flatMap((t) => t.targets());
    tl.kill();
    tl = null;
    gsap.set(tocados, { clearProps: 'transform,opacity' });
  };
  const intento = (e) => {
    const fila = e.target.closest?.('[data-salsas] .ficha__opcion');
    if (!fila?.querySelector('input:disabled')) return;
    const campo = fila.closest('[data-salsas]');
    soltar();
    tl = gsap.timeline({ id: 'compra-salsa', onComplete: soltar })
      .to(campo, { keyframes: { x: [0, -6, 6, -4, 3, 0] }, duration: 0.22, ease: 'none' }, 0)
      .fromTo(campo.querySelector('.ficha__tope'), { opacity: 0 }, { opacity: 1, duration: 0.22, ease: 'power4.out' }, 0);
  };
  const quitar = [
    escuchar(ficha, 'pointerup', intento),
    escuchar(ficha, 'close', () => { if (!ficha.open) soltar(); }),
  ];
  return () => { quitar.forEach((f) => f()); soltar(); };
}

function fotoDeOrigen(origen) {
  if (!origen) return null;
  if (origen.matches('[data-producto-foto]')) return origen.querySelector('img');
  const caja = origen.matches('[data-pedir-drop]')
    ? document.querySelector('[data-portada-burger]')
    : origen.closest('[data-producto-id]');
  return caja?.querySelector('[data-producto-foto] img') ?? null;
}

function primeraVez() {
  try {
    if (sessionStorage.getItem(CLAVE_CORONA)) return false;
    sessionStorage.setItem(CLAVE_CORONA, 'si');
    return true;
  } catch {
    return false;
  }
}

// A22: cada suma tiene su vuelo. El contador y la barra ya muestran el pedido real;
// su pulso y su salto esperan a que la copia aterrice.
function vuelos(gsap) {
  const activos = new Set();
  let salto = null;
  let pulso = [];

  const llegada = (barra) => {
    salto?.cancel();
    pulso.forEach((a) => a.cancel());
    // WAAPI: la transición CSS de .boton arrastraría un transform puesto en línea.
    salto = barra?.animate(
      [{ transform: 'none' }, { transform: 'translateY(-10px)', offset: 0.45 }, { transform: 'none' }],
      { duration: 200, delay: 380, easing: 'ease-out' },
    );
  };
  const contar = () => {
    pulso = [...document.querySelectorAll('[data-contador]')].map((el) => el.animate(
      [{ transform: 'scale(1.35)' }, { transform: 'scale(1)' }], { duration: 180, delay: 460, easing: 'ease-out' },
    ));
  };

  const volar = (e) => {
    const origen = e.detail?.origen;
    const barra = document.querySelector('[data-barra-pedido]:not([hidden])');
    llegada(barra);
    contar();

    const foto = fotoDeOrigen(origen);
    let desde = foto?.getBoundingClientRect();
    if (!seVe(desde)) desde = origen?.getBoundingClientRect();
    let hasta = barra?.getBoundingClientRect();
    if (!seVe(hasta)) hasta = document.querySelector('[data-contador]')?.getBoundingClientRect();
    if (!seVe(desde) || !seVe(hasta)) return;

    const lado = Math.min(Math.max(desde.width, 56), 180);
    const copia = foto?.complete ? copiaDe(foto, 'vuelo') : document.createElement('span');
    if (!copia.className) {
      copia.className = 'vuelo vuelo--punto';
      copia.setAttribute('aria-hidden', 'true');
    }
    const tam = copia.tagName === 'IMG' ? lado : 24;
    Object.assign(copia.style, { width: `${tam}px`, height: `${tam}px` });
    document.body.append(copia);
    const piezas = [copia];

    const x0 = desde.left + (desde.width - tam) / 2;
    const y0 = desde.top + (desde.height - tam) / 2;
    const x1 = hasta.left + (hasta.width - tam) / 2;
    const y1 = hasta.top + (hasta.height - tam) / 2;
    const cima = Math.max(8, Math.min(y0, y1) - 90);

    const fin = () => {
      if (!activos.delete(cancelar)) return;
      piezas.forEach((p) => p.remove());
    };
    const tl = gsap.timeline({ id: 'compra-vuelo', onComplete: fin, onInterrupt: fin });
    const cancelar = () => { tl.kill(); fin(); };
    activos.add(cancelar);
    tl.fromTo(copia, { x: x0, y: y0, scale: 1, rotation: 0 },
      { x: x1, scale: 40 / tam, rotation: 14, duration: 0.52, ease: 'power1.inOut' }, 0)
      .to(copia, { y: cima, duration: 0.2, ease: 'power2.out' }, 0)
      .to(copia, { y: y1, duration: 0.32, ease: 'power2.in' }, 0.2)
      .to(copia, { opacity: 0, duration: 0.1, ease: 'none' }, 0.42);

    if (barra && primeraVez()) {
      const corona = document.createElement('span');
      corona.className = 'vuelo-corona';
      corona.setAttribute('aria-hidden', 'true');
      corona.append(document.createElement('span'));
      const caja = barra.getBoundingClientRect();
      Object.assign(corona.style, { left: `${caja.left + 4}px`, top: `${caja.top - 34}px` });
      document.body.append(corona);
      piezas.push(corona);
      tl.fromTo(corona, { y: -90, rotation: -30, opacity: 0 },
        { y: 0, rotation: -14, opacity: 1, duration: 0.3, ease: 'back.out(1.7)' }, 0.34)
        .to(corona, { opacity: 0, duration: 0.14, ease: 'none' }, 0.76);
    }
  };

  const limpiar = () => [...activos].forEach((cancelar) => cancelar());
  const quitar = [
    escuchar(document, 'producto:agregado', volar),
    // Con la pestaña oculta el reloj se frena y las copias quedarían esperando.
    escuchar(document, 'visibilitychange', () => { if (document.hidden) limpiar(); }),
  ];
  return () => {
    quitar.forEach((f) => f());
    limpiar();
    salto?.cancel();
    pulso.forEach((a) => a.cancel());
  };
}

// A23: se revela el texto de cada línea; los botones de cantidad nunca se recortan.
function ticket(gsap, panel) {
  let tl = null;
  let textos = [];
  let cambio = null;
  const soltar = () => {
    if (!tl) return;
    tl.kill();
    tl = null;
    gsap.set(textos, { clearProps: 'clipPath' });
  };
  const imprimir = () => {
    soltar();
    // El dibujo de la lista previo a abrir no es un cambio: sin esto cortaría la impresión recién creada.
    cambio?.takeRecords();
    const lineas = [...panel.querySelectorAll('[data-linea-pedido]')];
    if (!panel.open || !lineas.length) return;
    const dura = 0.18;
    const paso = Math.min(0.04, (0.5 - dura) / Math.max(1, lineas.length - 1));
    textos = [];
    tl = gsap.timeline({ id: 'compra-ticket', onComplete: soltar });
    lineas.forEach((linea, i) => {
      const partes = [...linea.children].filter((n) => !n.classList.contains('linea__controles'));
      textos.push(...partes);
      tl.fromTo(partes, { clipPath: 'inset(-4px -4px 100% -4px)' },
        { clipPath: 'inset(-4px -4px -4px -4px)', duration: dura, ease: 'power4.out' }, i * paso);
    });
  };
  const abierto = new MutationObserver(imprimir);
  abierto.observe(panel, { attributeFilter: ['open'] });
  // Si el pedido cambia a mitad de la impresión, la lista nueva se ve entera y sin repetir el efecto.
  const lista = panel.querySelector('[data-pedido-lineas]');
  cambio = new MutationObserver(soltar);
  if (lista) cambio.observe(lista, { childList: true });
  return () => { abierto.disconnect(); cambio.disconnect(); soltar(); };
}
