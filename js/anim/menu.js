// Menú: A13 a A18. Los estados de partida viven en css/menu.css bajo html.anima.
export function animar(gsap, ScrollTrigger) {
  const menu = document.getElementById('menu');
  if (!menu) return () => {};

  const limpiezas = [];
  let vivo = true;
  let entradas = null;

  const claveScroll = `fuego-scroll:${location.pathname}`;
  let scrollGuardado = null;
  try {
    const crudo = sessionStorage.getItem(claveScroll);
    if (crudo !== null) {
      sessionStorage.removeItem(claveScroll);
      const valor = Number(crudo);
      // Solo al recargar o volver atrás: una visita nueva empieza arriba.
      const [visita] = performance.getEntriesByType('navigation');
      // Con la página ya a la vista no se toca: la persona puede haber seguido bajando.
      const aLaVista = document.documentElement.classList.contains('lista');
      if (visita?.type !== 'navigate' && !location.hash && !aLaVista && Number.isFinite(valor) && valor >= 0) scrollGuardado = valor;
    }
  } catch {}

  const guardarScroll = () => {
    try {
      sessionStorage.setItem(claveScroll, String(Math.round(window.scrollY)));
    } catch {}
  };
  window.addEventListener('pagehide', guardarScroll);
  limpiezas.push(() => {
    window.removeEventListener('pagehide', guardarScroll);
  });

  const restaurarScroll = () => {
    if (scrollGuardado === null) return;
    // Una posición perdida queda siempre más arriba: a quien ya bajó más no se lo devuelve.
    if (window.scrollY < scrollGuardado - 1) window.scrollTo(0, scrollGuardado);
  };

  ScrollTrigger.config?.({ ignoreMobileResize: true });

  const ctx = gsap.context(() => {
    const titulo = menu.querySelector('[data-menu-titulo]');
    if (titulo) animarTitulo(gsap, ScrollTrigger, titulo, limpiezas);

    entradas = animarEntradas(gsap, ScrollTrigger, menu, limpiezas);
    animarSaltos(ScrollTrigger, menu, entradas, limpiezas);

    limpiezas.push(fotoViva(menu));
    animarTachados(gsap, ScrollTrigger, menu, limpiezas);
    animarGenericos(gsap, ScrollTrigger, menu, limpiezas);
    animarAnimales(gsap, ScrollTrigger, menu, limpiezas);

    const alRefrescar = () => {
      entradas.completarVisibles();
    };
    ScrollTrigger.addEventListener('refresh', alRefrescar);
    limpiezas.push(() => ScrollTrigger.removeEventListener('refresh', alRefrescar));

    entradas.completarVisibles();

    // Un ancla o la restauración del scroll al recargar puede caer después de crear los triggers.
    const alAcomodar = () => {
      if (!vivo) return;
      restaurarScroll();
      ScrollTrigger.refresh();
      entradas.completarVisibles();
    };
    const cuadro = requestAnimationFrame(alAcomodar);
    const espera = setTimeout(() => {
      alAcomodar();
      scrollGuardado = null;
    }, 120);
    limpiezas.push(() => {
      cancelAnimationFrame(cuadro);
      clearTimeout(espera);
    });

    document.fonts?.ready.then(() => {
      if (!vivo) return;
      ScrollTrigger.refresh();
    });
  }, menu);

  // Solo un cambio de ancho justifica recalcular; la barra del navegador móvil cambia el alto.
  let ancho = window.innerWidth;
  let esperaResize = 0;
  const alRedimensionar = () => {
    if (window.innerWidth === ancho) return;
    ancho = window.innerWidth;
    clearTimeout(esperaResize);
    esperaResize = setTimeout(() => {
      if (!vivo) return;
      ScrollTrigger.refresh();
      entradas?.completarVisibles();
    }, 150);
  };
  window.addEventListener('resize', alRedimensionar);
  limpiezas.push(() => {
    clearTimeout(esperaResize);
    window.removeEventListener('resize', alRedimensionar);
  });

  return () => {
    vivo = false;
    for (const limpiar of limpiezas.splice(0)) limpiar();
    ctx.revert();
  };
}

// A13 · El título golpea como sello y el "NO" se pinta de un brochazo.
function animarTitulo(gsap, ScrollTrigger, titulo, limpiezas) {
  const palabras = [...titulo.querySelectorAll('[data-estampa]')];
  const no = titulo.querySelector('[data-estampa-no]');
  const piezas = [...palabras, no].filter(Boolean);
  if (!piezas.length) return;

  const tl = gsap.timeline({
    scrollTrigger: { trigger: titulo, start: 'top 86%', once: true, fastScrollEnd: true },
    onComplete() {
      titulo.dataset.tituloVisto = '1';
      gsap.set(piezas, { clearProps: 'transform,clipPath' });
    },
  });

  palabras.forEach((palabra, i) => {
    tl.fromTo(palabra,
      { opacity: 0, scale: 1.26, rotation: i % 2 ? 2 : -2 },
      { opacity: 1, scale: 1, rotation: 0, duration: 0.18, ease: 'power4.out' }, i * 0.09);
  });

  if (no) {
    const trasUltima = palabras.length ? (palabras.length - 1) * 0.09 + 0.18 + 0.06 : 0;
    tl.fromTo(no,
      { clipPath: 'inset(0 100% 0 0)', scale: 1.08, rotation: -3 },
      { clipPath: 'inset(0 0% 0 0)', scale: 1, rotation: -2, duration: 0.4, ease: 'power3.out' }, trasUltima);
  }

  const terminar = () => { if (tl.progress() < 1) tl.progress(1); };
  if (titulo.getBoundingClientRect().top < window.innerHeight * 0.86) terminar();
  const alRefrescar = () => {
    if (titulo.getBoundingClientRect().top < window.innerHeight * 0.86) terminar();
  };
  ScrollTrigger.addEventListener('refresh', alRefrescar);
  limpiezas.push(() => ScrollTrigger.removeEventListener('refresh', alRefrescar));
}

// A15 · Foto que rueda y mancha que se pinta; nombre, precio e ingredientes no se tocan.
function animarEntradas(gsap, ScrollTrigger, menu, limpiezas) {
  const nodos = [...menu.querySelectorAll('[data-producto-entrada]')];
  const animaciones = new Map();

  const piezasDe = (nodo) => [nodo.querySelector('[data-producto-foto]'), nodo.querySelector('[data-mancha]')]
    .filter(Boolean);

  const completar = (nodo) => {
    const tl = animaciones.get(nodo);
    if (tl) {
      tl.kill();
      animaciones.delete(nodo);
    }
    nodo.dataset.animado = '1';
    const piezas = piezasDe(nodo);
    if (piezas.length) gsap.set(piezas, { clearProps: 'all' });
  };

  const entrar = (nodo, i) => {
    if (nodo.dataset.animado === '1') return;
    nodo.dataset.animado = '1';
    const foto = nodo.querySelector('[data-producto-foto]');
    const mancha = nodo.querySelector('[data-mancha]');
    if (!foto && !mancha) return;

    const tl = gsap.timeline({
      delay: Math.min(i * 0.055, 0.22),
      onComplete() {
        animaciones.delete(nodo);
        const piezas = [foto, mancha].filter(Boolean);
        gsap.set(piezas, { clearProps: 'transform,clipPath' });
      },
    });
    animaciones.set(nodo, tl);

    if (mancha) {
      tl.fromTo(mancha,
        { clipPath: 'inset(0 100% 0 0)', opacity: 0 },
        { clipPath: 'inset(0 0% 0 0)', opacity: 1, duration: 0.22, ease: 'power3.out' }, 0);
    }
    if (foto) {
      tl.fromTo(foto,
        { opacity: 0, x: -26, rotation: -14, scale: 0.92 },
        { opacity: 1, x: 0, rotation: 0, scale: 1, duration: 0.42, ease: 'back.out(1.4)' },
        mancha ? '-=0.12' : 0);
    }
  };

  const completarVisibles = () => {
    const limite = window.innerHeight;
    for (const nodo of nodos) {
      if (nodo.getBoundingClientRect().top < limite) completar(nodo);
    }
  };

  if (nodos.length) {
    ScrollTrigger.batch(nodos, {
      start: 'top 90%',
      once: true,
      onEnter: (lote) => lote.filter((n) => n.dataset.animado !== '1')
        .forEach((nodo, i) => entrar(nodo, i)),
    });
  }

  // Un salto brusco sin click (ancla, restauración del navegador) también cierra lo que quedó arriba.
  let cuadro = 0;
  const alDesplazar = () => {
    if (cuadro) return;
    cuadro = requestAnimationFrame(() => {
      cuadro = 0;
      for (const nodo of nodos) {
        if (nodo.dataset.animado !== '1' && nodo.getBoundingClientRect().bottom < 0) completar(nodo);
      }
    });
  };
  window.addEventListener('scroll', alDesplazar, { passive: true });
  limpiezas.push(() => {
    window.removeEventListener('scroll', alDesplazar);
    if (cuadro) cancelAnimationFrame(cuadro);
  });

  return { completarVisibles };
}

// Al pulsar una categoría o cambiar el hash, el salto no puede dejar nada oculto.
function animarSaltos(ScrollTrigger, menu, entradas, limpiezas) {
  let reloj = 0;
  let pendiente = null;

  const saltar = () => {
    if (!pendiente) return;
    ScrollTrigger.refresh();
    entradas.completarVisibles();
  };

  const programar = (id) => {
    pendiente = id;
    clearTimeout(reloj);
    // Dejar pintar el primer tramo del salto y del indicador antes de recalcular.
    reloj = setTimeout(saltar, 100);
  };

  const alClic = (evento) => {
    const cat = evento.target.closest?.('[data-cat]');
    if (!cat || !menu.contains(cat)) return;
    programar(cat.dataset.cat);
  };

  const alHash = () => {
    const destino = location.hash ? document.getElementById(location.hash.slice(1)) : null;
    const id = destino?.dataset.sala;
    if (!id) return;
    programar(id);
  };

  menu.addEventListener('click', alClic);
  window.addEventListener('hashchange', alHash);
  limpiezas.push(() => {
    menu.removeEventListener('click', alClic);
    window.removeEventListener('hashchange', alHash);
    clearTimeout(reloj);
  });
}

// A16 · En táctil la foto salta con WAAPI; en escritorio lo resuelve el hover de css/menu.css.
function fotoViva(menu) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return () => {};
  const vivas = new WeakMap();
  const activas = new Set();

  const alTocar = (evento) => {
    if (evento.pointerType === 'mouse') return;
    const producto = evento.target.closest?.('[data-producto-id]');
    if (!producto || !menu.contains(producto)) return;
    const foto = producto.querySelector('[data-producto-foto]');
    if (!foto) return;

    vivas.get(foto)?.cancel();
    const anim = foto.animate([
      { transform: 'translate3d(0, 0, 0) rotate(0deg)' },
      { transform: 'translate3d(0, -8px, 0) rotate(3deg)', offset: 0.5 },
      { transform: 'translate3d(0, 0, 0) rotate(0deg)' },
    ], { duration: 220, easing: 'cubic-bezier(.34,1.56,.64,1)' });

    vivas.set(foto, anim);
    activas.add(anim);
    const limpiar = () => {
      activas.delete(anim);
      if (vivas.get(foto) === anim) vivas.delete(foto);
    };
    anim.finished.then(limpiar, limpiar);
  };

  menu.addEventListener('pointerdown', alTocar, { passive: true });
  return () => {
    menu.removeEventListener('pointerdown', alTocar);
    for (const anim of activas) anim.cancel();
    activas.clear();
  };
}

// A17 · El trazo rojo se descubre de izquierda a derecha sin tocar su rotación de css/menu.css.
function animarTachados(gsap, ScrollTrigger, menu, limpiezas) {
  for (const trazo of menu.querySelectorAll('.fila__tachado')) {
    const tl = gsap.timeline({
      scrollTrigger: { trigger: trazo, start: 'top 86%', once: true, fastScrollEnd: true },
    });
    tl.fromTo(trazo,
      { clipPath: 'inset(0 100% 0 0)' },
      {
        clipPath: 'inset(0 0% 0 0)',
        duration: 0.28,
        ease: 'power2.inOut',
        onComplete() {
          trazo.dataset.tachadoVisto = '1';
          gsap.set(trazo, { clearProps: 'clipPath' });
          tl.scrollTrigger?.kill();
        },
      }, 0);

    const terminar = () => { if (tl.progress() < 1) tl.progress(1); };
    const alRefrescar = () => {
      if (trazo.getBoundingClientRect().top < window.innerHeight * 0.86) terminar();
    };
    if (trazo.getBoundingClientRect().top < window.innerHeight * 0.86) terminar();
    ScrollTrigger.addEventListener('refresh', alRefrescar);
    limpiezas.push(() => ScrollTrigger.removeEventListener('refresh', alRefrescar));
  }
}

// El genérico se tacha primero (280 ms) y recién entonces aparece el nombre (200 ms).
function animarGenericos(gsap, ScrollTrigger, menu, limpiezas) {
  for (const generico of menu.querySelectorAll('.tarjeta-ovrs__generico')) {
    const tarjeta = generico.closest('.tarjeta-ovrs');
    const trazo = generico.querySelector('.tarjeta-ovrs__tachado');
    const nombre = tarjeta?.querySelector('.tarjeta-ovrs__nombre');
    if (!trazo || !nombre) continue;

    let tl = null;
    const visto = () => {
      if (generico.dataset.genericoVisto === '1') return;
      generico.dataset.genericoVisto = '1';
      gsap.set(trazo, { clearProps: 'clipPath' });
      gsap.set(nombre, { clearProps: 'opacity,transform,transformOrigin' });
      tl?.scrollTrigger?.kill();
    };

    tl = gsap.timeline({
      scrollTrigger: { trigger: generico, start: 'top 86%', once: true, fastScrollEnd: true },
      onComplete: visto,
    });
    tl.fromTo(trazo,
      { clipPath: 'inset(0 100% 0 0)' },
      { clipPath: 'inset(0 0% 0 0)', duration: 0.28, ease: 'power2.inOut', overwrite: 'auto' }, 0);
    tl.fromTo(nombre,
      { opacity: 0, scale: 1.26, transformOrigin: '0 50%' },
      { opacity: 1, scale: 1, duration: 0.2, ease: 'power3.in', overwrite: 'auto' }, 0.28);

    const terminar = () => {
      if (tl.progress() < 1) tl.progress(1);
      visto();
    };
    const alRefrescar = () => {
      if (generico.getBoundingClientRect().top < window.innerHeight * 0.86) terminar();
    };
    if (generico.getBoundingClientRect().top < window.innerHeight * 0.86) terminar();
    ScrollTrigger.addEventListener('refresh', alRefrescar);
    limpiezas.push(() => ScrollTrigger.removeEventListener('refresh', alRefrescar));
  }
}

// A18 · El animal asomado y su globo esperan a que personajes.js los muestre.
function animarAnimales(gsap, ScrollTrigger, menu, limpiezas) {
  const filas = [...menu.querySelectorAll('[data-producto-id]')]
    .filter((fila) => fila.querySelector('[data-personaje-fila]'));

  for (const fila of filas) {
    const animal = fila.querySelector('[data-personaje-fila]');
    const globo = fila.querySelector('[data-globo-fila]');
    const movil = window.matchMedia('(max-width: 1199px)');
    let activo = true;
    let observador = null;
    let ctxAnimal = null;
    let trigger = null;

    const dentro = () => {
      const caja = fila.getBoundingClientRect();
      const alto = window.innerHeight;
      return caja.top <= alto * 0.62 && caja.bottom >= alto * 0.25;
    };

    const desmontar = () => {
      trigger?.kill();
      trigger = null;
      ctxAnimal?.revert();
      ctxAnimal = null;
    };

    const construir = () => {
      desmontar();
      if (!activo || animal.hidden || (globo && globo.hidden)) return;

      ctxAnimal = gsap.context(() => {
        if (movil.matches) {
          const tl = gsap.timeline({ paused: true });
          tl.fromTo(animal,
            { opacity: 0, x: -22, y: 6, rotation: -8 },
            { opacity: 1, x: 0, y: 0, rotation: 0, duration: 0.34, ease: 'back.out(1.6)', overwrite: 'auto' }, 0);
          if (globo) {
            tl.fromTo(globo,
              { opacity: 0, scale: 0.65, rotation: -4 },
              { opacity: 1, scale: 1, rotation: 0, duration: 0.24, ease: 'back.out(1.56)', overwrite: 'auto' }, 0.34);
            tl.to({}, { duration: 2.6 }, 0.58);
            tl.to(globo, { opacity: 0, scale: 0.85, duration: 0.18, ease: 'power2.in' }, 3.18);
          }
          trigger = ScrollTrigger.create({
            trigger: fila,
            start: 'top 62%',
            end: 'bottom 25%',
            onEnter: () => tl.restart(),
            onEnterBack: () => tl.restart(),
            onLeave: () => tl.pause(0),
            onLeaveBack: () => tl.pause(0),
          });
          if (dentro()) tl.restart();
        } else {
          const tl = gsap.timeline({
            paused: true,
            scrollTrigger: {
              trigger: fila,
              start: 'top 62%',
              end: 'bottom 25%',
              toggleActions: 'play reverse play reverse',
            },
          });
          tl.fromTo(animal,
            { opacity: 0, x: -22, y: 6, rotation: -8 },
            { opacity: 1, x: 0, y: 0, rotation: 0, duration: 0.34, ease: 'back.out(1.6)', overwrite: 'auto' }, 0);
          if (globo) {
            tl.fromTo(globo,
              { opacity: 0, scale: 0.65, rotation: -4 },
              { opacity: 1, scale: 1, rotation: 0, duration: 0.24, ease: 'back.out(1.56)', overwrite: 'auto' }, 0.11);
          }
          trigger = tl.scrollTrigger ?? null;
          if (dentro()) tl.progress(1);
        }
      }, fila);
    };

    const arrancar = () => {
      if (!activo || animal.hidden || (globo && globo.hidden)) return;
      observador?.disconnect();
      observador = null;
      movil.addEventListener?.('change', construir);
      construir();
    };

    observador = new MutationObserver(arrancar);
    observador.observe(animal, { attributes: true, attributeFilter: ['hidden'] });
    if (globo) observador.observe(globo, { attributes: true, attributeFilter: ['hidden'] });
    limpiezas.push(() => {
      activo = false;
      observador?.disconnect();
      observador = null;
      movil.removeEventListener?.('change', construir);
      desmontar();
    });
    arrancar();
  }
}
