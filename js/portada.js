// Barra, portada y franja. Todo el texto del drop sale de la carta.
import { crearImagen } from './imagen.js';
import { leer, cuantos, sumarAlPedido, buscarProducto } from './pedido.js';
import { estadoLocal, ahora } from './horario.js';

const AGOTADO = 'Esta voló. Mirá las otras.';
const PERSONAJES = ['perezoso', 'peta', 'titi', 'jucumari'];

function crear(etiqueta, clase, texto) {
  const el = document.createElement(etiqueta);
  if (clase) el.className = clase;
  if (texto !== undefined) el.textContent = texto;
  return el;
}

const emitir = (nombre, detail = {}) => document.dispatchEvent(new CustomEvent(nombre, { detail }));
// Durante la entrada, ScrollTrigger.refresh() cortaría un deslizamiento a mitad de camino.
const puedeDeslizar = () => document.readyState === 'complete' && document.querySelector('#portada[data-lista]')
  && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const irAlMenu = () => document.getElementById('menu')?.scrollIntoView({ behavior: puedeDeslizar() ? 'smooth' : 'instant' });

function productoDePortada(carta) {
  if (!carta.drop?.activo) return { producto: buscarProducto(carta, 'confesion'), esDrop: false };
  // La pintura del drop existe aunque la carta todavía no traiga la ruta.
  return { producto: { ...carta.drop, foto: carta.drop.foto || 'img/pintura/drop' }, esDrop: true };
}

function armarBarra() {
  const barra = document.getElementById('barra');
  barra.className = 'barra';

  const marca = barra.querySelector('[data-inicio]');
  marca.className = 'barra__marca';
  marca.setAttribute('aria-label', 'Inicio');
  marca.dataset.hervir = 'corona';
  const corona = crear('span', 'garabato barra__corona');
  corona.setAttribute('aria-hidden', 'true');
  marca.replaceChildren(corona);
  // Con la barra fija, el ancla a #barra no mueve la página: ya está a la vista.
  marca.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'instant' }));

  const nav = barra.querySelector('[data-nav-principal]');
  nav.className = 'barra__nav';
  nav.replaceChildren(...[['#menu', 'Menú'], ['#la-sala', 'La sala']].map(([href, texto]) => {
    const enlace = crear('a', 'enlace', texto);
    enlace.href = href;
    return enlace;
  }));

  const pedido = barra.querySelector('[data-pedido-abrir]');
  pedido.classList.add('barra__pedido');
  pedido.addEventListener('click', () => emitir('pedido:abrir'));
  const contador = pedido.querySelector('[data-contador]');
  const contar = () => {
    const n = cuantos(leer());
    contador.textContent = n;
    contador.hidden = n === 0;
  };
  document.addEventListener('pedido:cambio', contar);
  contar();
}

// Achica el nombre hasta que entre en la caja del encabezado.
function ajustarNombre(titulo) {
  titulo.style.fontSize = '';
  const caja = titulo.parentElement;
  let talla = parseFloat(getComputedStyle(titulo).fontSize);
  const sobra = () => titulo.offsetHeight > caja.clientHeight || titulo.scrollWidth > titulo.clientWidth;
  while (talla > 16 && sobra()) titulo.style.fontSize = `${--talla}px`;
}

function armarEncabezado(portada, producto, esDrop) {
  const cabeza = portada.querySelector('[data-drop-portada]');
  cabeza.className = 'portada__drop';

  const sticker = crear('span', 'sticker portada__sticker');
  sticker.dataset.stickerDrop = '';
  sticker.textContent = producto?.agotado ? 'Agotado' : (producto?.numero ?? '');
  sticker.hidden = !esDrop;

  const nombre = crear('h2', 'portada__nombre', esDrop ? producto.nombre : 'Esto no es un menú');
  const texto = crear('div', 'portada__rotulo');
  texto.append(nombre);
  cabeza.replaceChildren(sticker, texto);
  if (esDrop && producto.edicion) cabeza.append(crear('p', 'portada__edicion', producto.edicion));

  const ajustar = () => ajustarNombre(nombre);
  ajustar();
  document.fonts.ready.then(ajustar);
  window.addEventListener('resize', ajustar);
}

function letrasDeFuego(titulo) {
  titulo.setAttribute('aria-label', 'FUEGO');
  titulo.dataset.neon = '';
  titulo.replaceChildren(...[...'FUEGO'].map((letra, i) => {
    const span = crear('span', '', letra);
    span.dataset.neonLetra = i;
    span.dataset.letra = letra;
    span.setAttribute('aria-hidden', 'true');
    return span;
  }));
}

function armarFlecha({ texto, lado }, indice) {
  const izquierda = lado === 'izquierda';
  const flecha = crear('div', `portada__flecha portada__flecha--${indice + 1}`);
  flecha.dataset.flecha = '';
  flecha.dataset.lado = izquierda ? 'izq' : 'der';
  const rotulo = crear('span', 'pintada', texto);
  rotulo.dataset.flechaTexto = '';
  const trazo = crear('span', `garabato portada__trazo portada__trazo--${izquierda ? 'derecha' : 'izquierda'}`);
  trazo.dataset.flechaTrazo = '';
  trazo.dataset.hervir = 'flecha';
  trazo.setAttribute('aria-hidden', 'true');
  flecha.append(rotulo, trazo);
  return flecha;
}

function armarEscenario(portada, producto, esDrop) {
  const escenario = crear('div', 'portada__escenario');
  escenario.dataset.portadaEscenario = '';

  const halo = crear('div', 'portada__halo');
  halo.dataset.halo = '';
  halo.setAttribute('aria-hidden', 'true');
  if (esDrop && producto.halo) halo.style.setProperty('--halo', producto.halo);
  const brasas = crear('div', 'portada__brasas');
  brasas.dataset.brasas = '';
  brasas.setAttribute('aria-hidden', 'true');

  const burger = crear('figure', 'portada__burger');
  burger.dataset.portadaBurger = '';
  if (producto) burger.append(crearImagen(producto, { sizes: '(min-width: 1024px) 392px, 204px', prioridad: true }));

  const flechas = (esDrop ? producto.flechas ?? [] : []).slice(0, 3).map(armarFlecha);

  const personajes = portada.querySelector('[data-personajes-portada]');
  personajes.className = 'portada__personajes';
  personajes.replaceChildren(...PERSONAJES.map((animal) => {
    const hueco = crear('div', `portada__personaje portada__personaje--${animal}`);
    hueco.dataset.personaje = animal;
    hueco.dataset.pose = 'portada';
    return hueco;
  }));

  const globo = crear('p', 'globo portada__globo');
  globo.dataset.globo = '';
  globo.setAttribute('role', 'status');
  globo.setAttribute('aria-live', 'polite');
  globo.hidden = true;

  escenario.append(halo, brasas, burger, ...flechas, personajes, globo);
  return escenario;
}

function armarAcciones(portada, producto) {
  const pedir = portada.querySelector('[data-pedir-drop]');
  const personalizar = portada.querySelector('[data-personalizar-drop]');
  pedir.classList.add('portada__cta');
  personalizar.classList.add('portada__personalizar');
  const verMenu = crear('a', 'enlace portada__personalizar', 'Ver el menú');
  verMenu.href = '#menu';
  verMenu.dataset.verMenu = '';

  const acciones = crear('div', 'portada__acciones');
  acciones.append(pedir, personalizar, verMenu);

  let abierto = false;
  const pideFicha = (carta) => producto.variantes?.length > 0
    || (producto.grupos ?? []).some((id) => carta.grupos?.find((g) => g.id === id)?.obligatorio);

  const pintar = (estado) => {
    abierto = estado.abierto;
    const agotado = Boolean(producto?.agotado);
    pedir.disabled = agotado;
    pedir.textContent = agotado ? AGOTADO : abierto && producto ? `Pedir drop · Bs ${producto.precio}` : 'Ver el menú';
    personalizar.hidden = agotado || !abierto || !producto;
    verMenu.hidden = !agotado;
  };

  const conectar = (carta) => {
    pedir.addEventListener('click', () => {
      if (!abierto || !producto) return irAlMenu();
      if (pideFicha(carta)) return emitir('ficha:abrir', { productoId: producto.id, origen: pedir });
      sumarAlPedido({ productoId: producto.id, nombre: producto.nombre, opciones: {}, nota: '', cantidad: 1 }, pedir);
    });
    personalizar.addEventListener('click', () => emitir('ficha:abrir', { productoId: producto.id, origen: personalizar }));
  };

  return { acciones, pintar, conectar };
}

function armarFranja() {
  const franja = document.getElementById('franja');
  franja.className = 'franja';
  const rasgado = crear('div', 'rasgado franja__rasgado');
  rasgado.dataset.rasgado = '';
  rasgado.dataset.hervir = 'rasgado';
  rasgado.setAttribute('aria-hidden', 'true');
  const punto = crear('span', 'franja__punto');
  punto.dataset.estadoPunto = '';
  punto.setAttribute('aria-hidden', 'true');
  const texto = franja.querySelector('[data-estado-local]');
  texto.className = 'franja__texto';
  franja.replaceChildren(rasgado, punto, texto);
  return (estado) => {
    franja.dataset.abierto = estado.abierto;
    texto.textContent = estado.texto;
  };
}

export function iniciar(carta) {
  const portada = document.getElementById('portada');
  const { producto, esDrop } = productoDePortada(carta);
  portada.className = 'portada';

  armarBarra();
  const titulo = portada.querySelector('[data-portada-fuego]');
  titulo.classList.add('portada__fuego');
  letrasDeFuego(titulo);
  const escenario = armarEscenario(portada, producto, esDrop);
  const { acciones, pintar, conectar } = armarAcciones(portada, producto);
  portada.append(escenario, acciones);
  armarEncabezado(portada, producto, esDrop);
  conectar(carta);

  const pintarFranja = armarFranja();
  const actualizar = () => {
    const estado = estadoLocal(ahora(carta.ajustes), carta.ajustes);
    pintar(estado);
    pintarFranja(estado);
  };
  actualizar();
  setInterval(actualizar, 60_000);
}
