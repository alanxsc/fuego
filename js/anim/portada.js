// Portada: A1 a A8, A11 y A12. Los estados de partida están en css/anim.css.
import { pausarFuera } from './motor.js';

// Cada letra arranca como un tubo distinto: chispazo, se cae y prende. Milisegundos desde su turno.
const NEON = [[0, 45, 190], [0, 70, 160], [0, 35, 230], [0, 60, 140], [0, 90, 250]];

export function animar(gsap, ScrollTrigger) {
  const portada = document.getElementById('portada');
  const limpiezas = [];
  const listo = () => { portada.dataset.lista = ''; };
  delete portada.dataset.lista;
  limpiezas.push(botones(), barra());

  const titulo = portada.querySelector('[data-portada-fuego]');
  const letras = [...portada.querySelectorAll('[data-neon-letra]')];
  const burger = portada.querySelector('[data-portada-burger]');
  const halo = portada.querySelector('[data-halo]');
  if (!titulo || !burger || !halo) {
    listo();
    return () => limpiezas.forEach((f) => f());
  }

  const lujos = [brasas(portada.querySelector('[data-brasas]')), respirar(halo), rasgado(gsap, portada, letras, burger)];
  limpiezas.push(...lujos, hervir(), medirRitmo(() => lujos.forEach((f) => f())));
  limpiezas.push(entrada(gsap, { portada, titulo, letras, burger, halo, listo }));

  return () => {
    limpiezas.forEach((f) => f());
    listo();
  };
}

function entrada(gsap, { portada, titulo, letras, burger, halo, listo }) {
  const sticker = portada.querySelector('[data-sticker-drop]:not([hidden])');
  const flechas = [...portada.querySelectorAll('[data-flecha]')].filter((f) => f.offsetParent);
  const pedir = portada.querySelector('[data-pedir-drop]');
  const publico = [...portada.querySelectorAll('[data-personaje]')];
  let rueda;
  const tl = gsap.timeline({
    id: 'portada-entrada',
    paused: true,
    onComplete() {
      listo();
      const tocados = [titulo, burger, halo, sticker, ...publico, ...letras,
        ...portada.querySelectorAll('[data-flecha-trazo], [data-flecha-texto]')].filter(Boolean);
      gsap.set(letras, { clearProps: 'opacity,--brillo' });
      gsap.set(tocados.filter((el) => !letras.includes(el)), { clearProps: 'all' });
      // clearProps 'all' borraría el color del halo que viene de la carta.
      if (halo.dataset.color) halo.style.setProperty('--halo', halo.dataset.color);
      if (sticker) rueda = rodar(gsap, sticker);
    },
  });
  halo.dataset.color = halo.style.getPropertyValue('--halo');

  // A4: saltos secos, sin fundido, como un tubo que arranca.
  letras.forEach((letra, i) => {
    const [a, b, c] = NEON[i].map((ms) => (ms + i * 90) / 1000);
    tl.set(letra, { opacity: 0.9, '--brillo': 0.8 }, a + 0.001)
      .set(letra, { opacity: 0.2, '--brillo': 0.05 }, b)
      .set(letra, { opacity: 1, '--brillo': 1 }, c)
      .to(letra, { '--brillo': 0.55, duration: 0.45, ease: 'power2.out' }, c + 0.02);
  });
  tl.fromTo(halo, { opacity: 0 }, { opacity: 0.45, duration: 0.6, ease: 'none' }, 0.05);

  // A5: cae acelerando, estirada; golpea, se aplasta contra su base, rebota apenas y se asienta.
  // Se mide una sola vez: medida de nuevo con la burger ya corrida daría casi cero.
  const alto = -(burger.getBoundingClientRect().bottom + window.scrollY + 24);
  const golpe = 0.62;
  tl.set(burger, { transformOrigin: '50% 92%' }, 0)
    .fromTo(burger, { y: alto, rotation: -7, scaleX: 0.92, scaleY: 1.12, opacity: 0 },
      { y: 0, rotation: 0, duration: golpe - 0.34, ease: 'power2.in', immediateRender: true }, 0.34)
    .set(burger, { opacity: 1 }, 0.34)
    .to(burger, { scaleX: 1.12, scaleY: 0.85, duration: 0.07, ease: 'power3.out' }, golpe)
    .to(burger, { scaleX: 0.94, scaleY: 1.08, y: -18, rotation: 1.5, duration: 0.13, ease: 'power2.out' }, golpe + 0.09)
    .to(burger, { scaleX: 1, scaleY: 1, y: 0, rotation: 0, duration: 0.12, ease: 'power2.in' }, golpe + 0.22)
    .to(burger, { scaleX: 1.07, scaleY: 0.93, duration: 0.06, ease: 'power1.out' }, golpe + 0.34)
    .to(burger, { scaleX: 1, scaleY: 1, duration: 0.14, ease: 'power2.out' }, golpe + 0.4)
    .to(titulo, { keyframes: { y: [0, 4, -3, 2, -1, 0] }, duration: 0.26, ease: 'none' }, golpe)
    .fromTo(halo, { opacity: 0.45, scale: 0.85 },
      { opacity: 1, scale: 1, duration: 0.25, ease: 'power3.out', immediateRender: false }, golpe);

  // El golpe hace saltar a los que miran.
  if (publico.length) {
    tl.to(publico, { keyframes: { y: [0, -18, 0, -5, 0] }, duration: 0.44, ease: 'power1.out', stagger: 0.03 }, golpe + 0.02);
  }

  // A11: sello.
  if (sticker) {
    tl.fromTo(sticker, { opacity: 0, scale: 2.1, rotation: 14 },
      { opacity: 1, scale: 0.92, rotation: -5, duration: 0.2, ease: 'power3.in' }, 0.48)
      .to(sticker, { scale: 1, rotation: -3, duration: 0.14, ease: 'back.out(3)' }, 0.68);
  }

  // A6: cada flecha se revela desde donde empezaría el trazo.
  flechas.forEach((flecha, i) => {
    const trazo = flecha.querySelector('[data-flecha-trazo]');
    const desde = flecha.dataset.lado === 'izq' ? 'inset(-10% 100% -10% -10%)' : 'inset(-10% -10% -10% 100%)';
    const t = 0.76 + i * 0.08;
    tl.fromTo(trazo, { opacity: 1, clipPath: desde }, { clipPath: 'inset(-10% -10% -10% -10%)', duration: 0.3, ease: 'power1.inOut' }, t)
      .fromTo(flecha.querySelector('[data-flecha-texto]'), { opacity: 0 }, { opacity: 1, duration: 0.14 }, t + 0.24);
  });

  const terminar = () => tl.progress(1);
  const alOcultar = () => { if (document.hidden) terminar(); };
  document.addEventListener('visibilitychange', alOcultar);
  pedir?.addEventListener('click', terminar);

  let vivo = true;
  // Si la pintura no llegó, la burger caería invisible: se la espera, con tope.
  const imagen = burger.querySelector('img');
  const espera = new Promise((seguir) => setTimeout(seguir, 500));
  Promise.race([imagen?.decode().catch(() => {}) ?? espera, espera]).then(() => {
    if (!vivo) return;
    if (document.hidden) terminar();
    else tl.play();
  });

  return () => {
    vivo = false;
    document.removeEventListener('visibilitychange', alOcultar);
    pedir?.removeEventListener('click', terminar);
    rueda?.scrollTrigger?.kill();
    rueda?.kill();
    tl.kill();
    gsap.set([titulo, burger, sticker, ...publico, ...letras].filter(Boolean), { clearProps: 'transform,opacity,--brillo' });
    // GSAP anula translate en línea y el halo perdería su centrado.
    for (const propiedad of ['translate', 'rotate', 'scale', 'transform', 'opacity']) halo.style.removeProperty(propiedad);
  };
}

// A11: al bajar rueda unos grados y vuelve a quedar inclinado.
function rodar(gsap, sticker) {
  return gsap.to(sticker, {
    keyframes: { rotation: [-3, 16, -3] },
    ease: 'none',
    scrollTrigger: { id: 'portada-sticker', start: 0, end: 260, scrub: true },
  });
}

// A12: se apaga solo si el equipo no llega (ver medirRitmo).
function rasgado(gsap, portada, letras, burger) {
  const foto = burger.querySelector('.imagen');
  const papel = document.querySelector('#franja [data-rasgado]');
  const ancho = () => window.innerWidth >= 1024;
  const tl = gsap.timeline({
    defaults: { ease: 'sine.inOut', duration: 1 },
    scrollTrigger: {
      id: 'portada-rasgado',
      start: 0,
      end: () => `+=${Math.round(portada.offsetHeight * 0.6)}`,
      scrub: true,
      invalidateOnRefresh: true,
    },
  });
  tl.to(letras, {
    x: (i) => (i - 2) * (ancho() ? 92 : 30),
    y: (i) => (ancho() ? 110 : 46) + Math.abs(i - 2) * (ancho() ? 18 : 7),
    rotation: (i) => (i - 2) * 6,
  }, 0);
  if (foto) tl.to(foto, { scale: 1.12, y: () => (ancho() ? 26 : 6) }, 0);
  if (papel) {
    // Crece desde su base: inclinarla dejaría ver una cuña oscura contra la franja.
    tl.fromTo(papel, { scaleY: 1, transformOrigin: '50% 100%' }, { scaleY: 1.9, ease: 'power2.out' }, 0);
  }
  return () => {
    tl.scrollTrigger?.kill();
    tl.kill();
    gsap.set([...letras, foto, papel].filter(Boolean), { clearProps: 'transform' });
  };
}

// A1: tres estados con saltos, como dibujo cuadro a cuadro.
function hervir() {
  const cuadro = (giro, escala) => ({ transform: `rotate(${giro}deg) scale(${escala})`, easing: 'steps(1, end)' });
  const paradas = [...document.querySelectorAll('#barra [data-hervir], #portada [data-hervir]')].map((el) => {
    // En la marca hierve el dibujo, no la zona táctil.
    const dibujo = el.dataset.hervir === 'corona' ? el.firstElementChild : el;
    const animacion = dibujo.animate([cuadro(0, 1), cuadro(1.5, 1.02), cuadro(-1.5, 1.01), cuadro(0, 1)],
      { duration: 500, iterations: Infinity });
    const soltar = pausarFuera(el, animacion);
    return () => { soltar(); animacion.cancel(); };
  });
  return () => paradas.forEach((f) => f());
}

// A8
function respirar(halo) {
  const animacion = halo.animate([{ opacity: 1 }, { opacity: 0.92 }, { opacity: 1 }],
    { duration: 6000, delay: 1500, iterations: Infinity, easing: 'ease-in-out' });
  const soltar = pausarFuera(halo, animacion);
  return () => { soltar(); animacion.cancel(); };
}

// A7: un solo lienzo con motas irregulares.
function brasas(caja) {
  if (!caja) return () => {};
  const lienzo = document.createElement('canvas');
  const pincel = lienzo.getContext('2d');
  if (!pincel) return () => {};
  caja.append(lienzo);
  let ancho = 0;
  let altoCaja = 0;
  const medir = () => {
    const escala = Math.min(window.devicePixelRatio || 1, 2);
    ancho = caja.clientWidth;
    altoCaja = caja.clientHeight;
    lienzo.width = ancho * escala;
    lienzo.height = altoCaja * escala;
    pincel.setTransform(escala, 0, 0, escala, 0, 0);
  };
  const azar = (a, b) => a + Math.random() * (b - a);
  const COLORES = ['#ff5a1f', '#ff7a22', '#e8431a', '#f3a01f', '#c99a3a'];
  const nacer = (m) => Object.assign(m, {
    x: azar(-0.34, 0.34), y: azar(0.66, 0.98), edad: 0, vida: azar(3.5, 7),
    subida: azar(28, 62), deriva: azar(-14, 14), fase: azar(0, 6.3), radio: azar(1.4, 3.4),
    color: COLORES[Math.floor(azar(0, COLORES.length))],
    puntas: Array.from({ length: 5 }, () => azar(0.45, 1.35)),
  });
  // Edad negativa: cada una empieza a su tiempo y no sale una ráfaga.
  const motas = Array.from({ length: 24 }, () => { const m = nacer({}); m.edad = -azar(0, 5); return m; });

  let cuadro = 0;
  let antes = 0;
  const pintar = (ahora) => {
    const dt = Math.min((ahora - antes) / 1000 || 0, 0.05);
    antes = ahora;
    pincel.clearRect(0, 0, ancho, altoCaja);
    for (const m of motas) {
      m.edad += dt;
      if (m.edad < 0) continue;
      if (m.edad > m.vida) nacer(m);
      const p = m.edad / m.vida;
      const x = ancho / 2 + m.x * Math.min(ancho, 760) + m.deriva * m.edad + Math.sin(m.fase + m.edad * 1.7) * 9;
      const y = m.y * altoCaja - m.subida * m.edad;
      pincel.globalAlpha = Math.min(1, p * 8) * (1 - p) * 0.95;
      pincel.fillStyle = m.color;
      pincel.beginPath();
      m.puntas.forEach((largo, i) => {
        const a = (i / m.puntas.length) * Math.PI * 2 + m.fase + m.edad;
        pincel.lineTo(x + Math.cos(a) * m.radio * largo, y + Math.sin(a) * m.radio * largo);
      });
      pincel.fill();
    }
    cuadro = requestAnimationFrame(pintar);
  };
  const ciclo = {
    play() {
      if (cuadro) return;
      antes = performance.now();
      caja.dataset.corriendo = 'si';
      cuadro = requestAnimationFrame(pintar);
    },
    pause() {
      cancelAnimationFrame(cuadro);
      cuadro = 0;
      caja.dataset.corriendo = 'no';
    },
  };
  medir();
  const tamano = new ResizeObserver(medir);
  tamano.observe(caja);
  const soltar = pausarFuera(caja, ciclo);
  return () => {
    soltar();
    tamano.disconnect();
    lienzo.remove();
  };
}

// Menos de 40 cuadros por segundo en los primeros 2 s: se apagan los lujos.
// Las pausas largas sueltas son de la carga, no del equipo, y no cuentan.
function medirRitmo(apagar) {
  let cuadros = 0;
  let suma = 0;
  let antes = 0;
  let id = 0;
  const contar = (ahora) => {
    if (document.hidden) return;
    const paso = antes ? ahora - antes : 0;
    antes = ahora;
    if (paso > 0 && paso < 200) {
      cuadros++;
      suma += paso;
    }
    if (suma < 2000) id = requestAnimationFrame(contar);
    else if (cuadros / (suma / 1000) < 40) apagar();
  };
  id = requestAnimationFrame(contar);
  return () => cancelAnimationFrame(id);
}

// A2: hundimiento al apoyar y rebote corto al soltar, en toda la página.
function botones() {
  // Una presión por dedo: con dos a la vez, cada botón vuelve a su tamaño.
  const presiones = new Map();
  const apretar = (e) => {
    const boton = e.target.closest?.('.boton, .mas');
    if (!boton || boton.disabled) return;
    const presion = boton.animate({ transform: 'scale(.95)' }, { duration: 80, fill: 'forwards', easing: 'ease-out' });
    presiones.set(e.pointerId, { boton, presion });
  };
  const soltar = (e) => {
    const activa = presiones.get(e.pointerId);
    if (!activa) return;
    presiones.delete(e.pointerId);
    activa.boton.animate([{ transform: 'scale(.95)' }, { transform: 'scale(1.035)', offset: 0.55 }, { transform: 'scale(1)' }],
      { duration: 220, easing: 'ease-out' });
    activa.presion.cancel();
  };
  const oyentes = [['pointerdown', apretar], ['pointerup', soltar], ['pointercancel', soltar]];
  for (const [nombre, f] of oyentes) document.addEventListener(nombre, f, { passive: true });
  return () => {
    for (const [nombre, f] of oyentes) document.removeEventListener(nombre, f);
    presiones.forEach(({ presion }) => presion.cancel());
  };
}

// A3: solo en escritorio, y recién cuando la portada ya pasó.
function barra() {
  const caja = document.getElementById('barra');
  const escritorio = window.matchMedia('(min-width: 1024px)');
  let antes = window.scrollY;
  const quitar = () => caja.classList.remove('barra--fija');
  const mover = () => {
    const y = window.scrollY;
    const salto = y - antes;
    if (Math.abs(salto) < 6 && y > 900) return;
    antes = y;
    if (!escritorio.matches || y <= 900) quitar();
    else if (salto < 0) caja.classList.add('barra--fija');
    else if (!caja.contains(document.activeElement)) quitar();
  };
  window.addEventListener('scroll', mover, { passive: true });
  return () => {
    window.removeEventListener('scroll', mover);
    quitar();
  };
}
