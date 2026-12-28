// Motor de animaciones: decide si se anima, corre cada módulo y ofrece la pausa fuera de pantalla.
// Los módulos se piden en preparar() y no con await suelto: ellos importan este archivo y se trabaría.
const MODULOS = ['portada', 'menu', 'compra', 'cierre'];
const QUIETO = window.matchMedia('(prefers-reduced-motion: reduce)');

let cargados = null;
let limpiezas = [];
let escuchando = false;
let librerias = null;

function cargarScript(nombre) {
  return new Promise((listo, fallo) => {
    const script = document.createElement('script');
    script.src = new URL(`../../vendor/${nombre}.min.js`, import.meta.url).href;
    // Se piden juntos, pero corren en este orden.
    script.async = false;
    script.onload = listo;
    script.onerror = () => fallo(new Error(`No cargó ${nombre}.`));
    document.head.append(script);
  });
}

// Nada de afuera puede dejar colgada a la página: pasado el límite, se sigue sin eso.
function conTope(promesa, limite) {
  return new Promise((listo, fallo) => {
    const reloj = setTimeout(() => fallo(new Error('Tardó demasiado.')), Math.max(0, limite - performance.now()));
    promesa.then(listo, fallo).finally(() => clearTimeout(reloj));
  });
}

export async function preparar(limite = performance.now() + 2500) {
  const gsapListo = conTope(Promise.all(['gsap', 'ScrollTrigger'].map(cargarScript)), limite)
    // Solo vale lo que llegó a tiempo: una llegada tardía no esconde una página ya a la vista.
    .then(() => { librerias = { gsap: window.gsap, ScrollTrigger: window.ScrollTrigger }; })
    .catch((error) => console.error(error));
  const resultados = await Promise.allSettled(MODULOS.map((nombre) => conTope(import(`./${nombre}.js`), limite)));
  await gsapListo;
  cargados = resultados.map((r, i) => {
    if (r.status === 'rejected') console.error(`No cargó la animación ${MODULOS[i]}:`, r.reason);
    return r.value;
  });
}

export function arrancar() {
  if (!cargados) return preparar().then(arrancar);
  if (!escuchando) {
    escuchando = true;
    QUIETO.addEventListener('change', () => (QUIETO.matches ? detener() : arrancar()));
  }
  const { gsap, ScrollTrigger } = librerias ?? {};
  const raiz = document.documentElement;
  if (!gsap || !ScrollTrigger || QUIETO.matches || raiz.classList.contains('anima')) return;

  gsap.registerPlugin(ScrollTrigger);
  raiz.classList.add('anima');
  let fallo = false;
  cargados.forEach((modulo, i) => {
    if (!modulo) { fallo = true; return; }
    const contexto = gsap.context(() => {});
    try {
      let limpiar;
      contexto.add(() => { limpiar = modulo.animar(gsap, ScrollTrigger); });
      // Primero se revierte: la limpieza del módulo tiene la última palabra sobre los estilos.
      limpiezas.push(() => { contexto.revert(); limpiar?.(); });
    } catch (error) {
      fallo = true;
      contexto.revert();
      console.error(`Falló la animación ${MODULOS[i]}:`, error);
    }
  });
  // Sin la clase no queda nada oculto; las animaciones que sí arrancaron siguen.
  if (fallo) raiz.classList.remove('anima');
}

export function detener() {
  for (const limpiar of limpiezas.splice(0)) {
    try { limpiar(); } catch (error) { console.error('Falló una limpieza:', error); }
  }
  document.documentElement.classList.remove('anima');
}

// Corre la animación (con play y pause) solo si el elemento se ve y la pestaña está al frente.
export function pausarFuera(elemento, animacion) {
  let visible = true;
  const decidir = () => (visible && !document.hidden ? animacion.play() : animacion.pause());
  const observador = new IntersectionObserver((entradas) => {
    visible = entradas.at(-1).isIntersecting;
    decidir();
  });
  observador.observe(elemento);
  document.addEventListener('visibilitychange', decidir);
  decidir();
  return () => {
    observador.disconnect();
    document.removeEventListener('visibilitychange', decidir);
    animacion.pause();
  };
}
