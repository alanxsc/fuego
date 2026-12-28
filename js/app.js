// Cada módulo se importa y arranca por separado: si uno falla o se cuelga, los demás siguen.
const SECCIONES = ['portada', 'menu', 'ficha', 'panel-pedido', 'cierre'];
const TOPE_MOTOR = 2500;
// Cuánto se espera al motor antes de mostrar la página: si llega, se muestra ya animando.
const GRACIA = 300;
const raiz = document.documentElement;
const esperar = (ms) => new Promise((seguir) => setTimeout(seguir, ms));

const dibujo = new Image();
dibujo.onload = () => document.documentElement.classList.add('hay-rasgado');
dibujo.src = new URL('../img/arte/rasgado.webp', import.meta.url).href;

async function cargarCarta() {
  const respuesta = await fetch(new URL('../datos/carta.json', import.meta.url), { signal: AbortSignal.timeout(10_000) });
  if (!respuesta.ok) throw new Error(`No se pudo cargar la carta (${respuesta.status}).`);
  return respuesta.json();
}

async function cargarMotor(limite) {
  const motor = await import('./anim/motor.js');
  await motor.preparar(limite);
  return motor;
}

function iniciarModulo(nombre, modulo, carta) {
  const fallo = (error) => console.error(`Falló el módulo ${nombre}:`, error);
  try {
    if (modulo.status === 'rejected') throw modulo.reason;
    modulo.value.iniciar(carta)?.catch?.(fallo);
  } catch (error) {
    fallo(error);
  }
}

// Sin carta no hay nada que pedir: queda dónde queda el local y cómo reintentar.
function mostrarSinCarta() {
  const portada = document.getElementById('portada');
  const aviso = document.createElement('div');
  aviso.className = 'sin-carta';
  aviso.setAttribute('role', 'alert');
  aviso.innerHTML = `<p class="sin-carta__titulo">No pudimos cargar la carta.</p>
    <button type="button" class="boton" data-reintentar>Reintentar</button>
    <p>Tercer Anillo Interno, Edificio Macororó Once, planta baja, frente al Oncológico.</p>
    <a class="enlace" href="https://www.instagram.com/tedamosfuego">Instagram @tedamosfuego</a>`;
  aviso.querySelector('button').addEventListener('click', () => location.reload());
  portada.replaceChildren(portada.querySelector('h1'), aviso);
  for (const el of document.querySelectorAll('[data-pedido-abrir], #franja, #menu, #la-sala, #archivo, #pie')) el.hidden = true;
}

async function arrancarSecciones() {
  const limite = performance.now() + TOPE_MOTOR;
  // Las piezas de la entrada esperan escondidas (css/anim.css) para no verse dos veces.
  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) raiz.classList.add('espera-motor');
  const soltar = () => raiz.classList.remove('espera-motor');
  setTimeout(soltar, TOPE_MOTOR + 150);
  // Las secciones se piden primero: WebKit puede frenar un import() detrás de otro que quedó colgado.
  const secciones = Promise.allSettled([cargarCarta(), ...SECCIONES.map((nombre) => import(`./${nombre}.js`))]);
  const motor = cargarMotor(limite);
  motor.catch(() => {});

  const [carta, ...modulos] = await secciones;
  if (carta.status === 'rejected') {
    soltar();
    mostrarSinCarta();
    throw carta.reason;
  }
  modulos.forEach((modulo, i) => iniciarModulo(SECCIONES[i], modulo, carta.value));

  // Los personajes necesitan los huecos que arman las secciones.
  Promise.allSettled([import('./personajes.js')]).then(([modulo]) => iniciarModulo('personajes', modulo, carta.value));

  const animado = motor
    .then((m) => m.arrancar())
    .catch((error) => {
      raiz.classList.remove('anima');
      console.error('Fallaron las animaciones:', error);
    })
    .finally(soltar);
  await Promise.race([animado, esperar(GRACIA)]);
}

// Recién con todo armado se muestra la página (css/anim.css).
arrancarSecciones()
  .catch((error) => console.error(error))
  .finally(() => raiz.classList.add('lista'));
