// Cierre: A24 (la sala), A25 (archivo), A26 (pie) y A27 (secreto de Jean Rex).
// A27 no vive en animar(): con movimiento reducido el motor no llama a animar()
// y el secreto igual debe responder con un fundido breve, así que su listener
// delegado queda registrado a nivel de módulo.

const QUIETO = window.matchMedia('(prefers-reduced-motion: reduce)');

export function animar(gsap, ScrollTrigger) {
  const limpiezas = [];
  const contextos = [];
  const sala = document.getElementById('la-sala');
  const archivo = document.getElementById('archivo');
  const pie = document.getElementById('pie');

  if (sala) contextos.push(gsap.context(() => salaAnim(gsap, ScrollTrigger, sala), sala));
  if (archivo && !archivo.hidden) {
    contextos.push(gsap.context(() => archivoAnim(gsap, ScrollTrigger, archivo, limpiezas), archivo));
  }
  if (pie) contextos.push(gsap.context(() => pieAnim(gsap, ScrollTrigger, pie, limpiezas), pie));

  return () => {
    for (const limpiar of limpiezas.splice(0)) limpiar();
    contextos.forEach((ctx) => ctx.revert());
  };
}

// A24 · El cuadro se cuelga en la galería y el pin cae sobre él.
function salaAnim(gsap, ScrollTrigger, sala) {
  const cuadro = sala.querySelector('[data-sala-cuadro]');
  const pin = sala.querySelector('[data-sala-pin]');
  if (!cuadro || !pin) return;

  const tl = gsap.timeline({
    scrollTrigger: { trigger: sala, start: 'top 80%', once: true, fastScrollEnd: true },
    onComplete() {
      gsap.set([cuadro, pin], { clearProps: 'transform,clipPath' });
    },
  });
  tl.fromTo(cuadro,
    { clipPath: 'inset(0 0 100% 0)', scale: 1.04 },
    { clipPath: 'inset(0 0 0% 0)', scale: 1, duration: 0.52, ease: 'power3.out' }, 0)
    .fromTo(pin,
      { opacity: 0, y: -40, scaleY: 1.15 },
      { opacity: 1, y: 0, scaleY: 0.86, duration: 0.26, ease: 'power2.in' }, 0.22)
    .to(pin, { scaleY: 1, duration: 0.12, ease: 'back.out(2)' }, 0.48);

  // Refrescar a mitad de página con la sala ya pasada no repite la entrada.
  if (sala.getBoundingClientRect().top < window.innerHeight * 0.8) tl.progress(1);
}

// A25 · Las láminas se inclinan con el arrastre y el sello "Terminó" estampa.
function archivoAnim(gsap, ScrollTrigger, archivo, limpiezas) {
  const pista = archivo.querySelector('[data-archivo-pista]');
  if (!pista) return;
  const cards = [...pista.querySelectorAll('[data-archivo-card]')];
  const terminadas = cards.filter((card) => card.dataset.dropEstado === 'terminado');

  if (cards.length) {
    // Solo se calcula dentro del listener de scroll pasivo: ningún loop en rAF.
    const inclinar = cards.map((card) => gsap.quickTo(card, 'rotation', { duration: 0.22, ease: 'power3.out' }));
    let antes = pista.scrollLeft;
    let marco = 0;
    let reposo = 0;
    const alDesplazar = () => {
      const ahora = performance.now();
      const dt = Math.max(ahora - marco, 1);
      marco = ahora;
      const velocidad = (pista.scrollLeft - antes) / dt;
      antes = pista.scrollLeft;
      const giro = Math.max(-6, Math.min(6, velocidad * 3));
      inclinar.forEach((inclina) => inclina(giro));
      clearTimeout(reposo);
      reposo = setTimeout(() => inclinar.forEach((inclina) => inclina(0)), 90);
    };
    pista.addEventListener('scroll', alDesplazar, { passive: true });
    limpiezas.push(() => {
      pista.removeEventListener('scroll', alDesplazar);
      clearTimeout(reposo);
    });
  }

  terminadas.forEach((card, i) => {
    const sello = card.querySelector('[data-sello-archivo]');
    if (!sello) return;
    // Las tarjetas de la pista comparten altura: el escalonado es el orden visual.
    const tl = gsap.timeline({
      scrollTrigger: { trigger: card, start: 'top 85%', once: true, fastScrollEnd: true },
      onComplete() {
        gsap.set(sello, { clearProps: 'transform' });
      },
    });
    tl.fromTo(sello,
      { opacity: 0, scale: 2.1, rotation: -14 },
      { opacity: 1, scale: 0.96, rotation: -6, duration: 0.22, ease: 'power4.in' }, i * 0.09)
      .to(sello, { scale: 1, duration: 0.09, ease: 'power2.out' }, i * 0.09 + 0.22);

    if (card.getBoundingClientRect().top < window.innerHeight * 0.85) tl.progress(1);
  });
}

// A26 · "TE DAMOS FUEGO" se enciende letra a letra con el scroll.
function pieAnim(gsap, ScrollTrigger, pie, limpiezas) {
  const cartel = pie.querySelector('[data-pie-neon]');
  if (!cartel) return;
  const texto = cartel.textContent;
  cartel.setAttribute('aria-label', texto);
  const letras = [...texto].map((car) => {
    const span = document.createElement('span');
    span.dataset.pieLetra = '';
    span.setAttribute('aria-hidden', 'true');
    span.textContent = car;
    return span;
  });
  cartel.replaceChildren(...letras);
  limpiezas.push(() => {
    cartel.textContent = texto;
    cartel.removeAttribute('aria-label');
  });

  // Todas arrancan apagadas con gsap.set: un fromTo con stagger y scrub dejaba
  // casi todas las letras encendidas al cargar.
  gsap.set(letras, { opacity: 0.16, scale: 0.97 });
  gsap.timeline({
    scrollTrigger: {
      trigger: pie,
      start: 'top 90%',
      // El fondo del documento siempre alcanza progress 1, incluso si sobra espacio después del pie.
      end: () => {
        const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
        const fondoPie = pie.getBoundingClientRect().bottom + window.scrollY;
        return Math.min(fondoPie - window.innerHeight, maxScroll);
      },
      invalidateOnRefresh: true,
      scrub: 0.35,
      onRefresh(self) {
        // Viewport tan alto que la página no se desplaza: el neón queda encendido.
        if (document.documentElement.scrollHeight <= window.innerHeight) self.animation.progress(1);
      },
    },
  }).to(letras,
    { opacity: 1, scale: 1, duration: 1, ease: 'none', stagger: 0.04 }, 0);
}

// A27 · Jean Rex apaga la luz. El overlay es fixed con pointer-events none:
// nada debajo se bloquea durante los 2 segundos.
let apagonVivo = null;

document.addEventListener('click', (evento) => {
  const boton = evento.target.closest?.('[data-rex-luz]');
  if (!boton) return;
  if (apagonVivo) {
    cancelarApagon(apagonVivo);
    return;
  }
  apagonVivo = QUIETO.matches ? fundidoBreve() : apagadoCompleto(boton);
});

function crearOverlay() {
  const overlay = document.createElement('div');
  overlay.dataset.apagon = '';
  document.body.append(overlay);
  return overlay;
}

// Movimiento reducido: un fundido breve, sin parpadeo.
function fundidoBreve() {
  const overlay = crearOverlay();
  const anim = overlay.animate(
    [{ opacity: 0 }, { opacity: 0.55, offset: 0.5 }, { opacity: 0 }],
    { duration: 240, easing: 'ease-in-out', fill: 'forwards' },
  );
  const actual = { overlay, anims: [anim] };
  anim.finished.then(() => cerrar(actual), () => {});
  return actual;
}

function apagadoCompleto(boton) {
  const overlay = crearOverlay();
  const anim = overlay.animate([
    { opacity: 0, offset: 0 },
    { opacity: 0.94, offset: 0.045 },
    { opacity: 0.94, offset: 0.89 },
    { opacity: 0.28, offset: 0.93 },
    { opacity: 0.68, offset: 0.96 },
    { opacity: 0, offset: 1 },
  ], { duration: 2000, easing: 'linear', fill: 'forwards' });
  // La llave baja y sube en los primeros 240 ms; el apagón dura 2000 ms exactos.
  const giro = boton.animate([
    { transform: 'rotate(0deg) translate3d(0, 0, 0)', offset: 0 },
    { transform: 'rotate(-18deg) translate3d(0, 3px, 0)', offset: 0.38 },
    { transform: 'rotate(-18deg) translate3d(0, 3px, 0)', offset: 0.5 },
    { transform: 'rotate(0deg) translate3d(0, 0, 0)', offset: 1 },
  ], { duration: 240, easing: 'ease-in-out' });
  const actual = { overlay, anims: [anim, giro] };
  anim.finished.then(() => cerrar(actual), () => {});
  return actual;
}

function cerrar(actual) {
  if (apagonVivo !== actual) return;
  apagonVivo = null;
  actual.anims.forEach((anim) => anim.cancel());
  actual.overlay.remove();
}

function cancelarApagon(actual) {
  if (apagonVivo !== actual) return;
  apagonVivo = null;
  // Congela la opacidad actual antes de cancelar, si no el overlay saltaría a oscuro pleno.
  const opacidad = getComputedStyle(actual.overlay).opacity;
  actual.anims.forEach((anim) => anim.cancel());
  actual.overlay.style.opacity = opacidad;
  const fundido = actual.overlay.animate([{ opacity: opacidad }, { opacity: 0 }],
    { duration: 120, easing: 'ease-out', fill: 'forwards' });
  fundido.finished.then(() => actual.overlay.remove(), () => actual.overlay.remove());
}
