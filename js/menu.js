// Menú: título, categorías, salas y productos. Sin GSAP; los data- quedan
// para el animador (T10). Solo :hover/:active en CSS.

import { crearImagen } from './imagen.js';
import { leer, sumarAlPedido } from './pedido.js';

const SALAS = [
  { id: 'burgers', titulo: 'Burgers', nota: 'Todas con papas', garabato: 'burger' },
  { id: 'chkn', titulo: 'CHKN', garabato: 'llama' },
  { id: 'ovrs', titulo: "OVR'S", garabato: 'papa' },
  { id: 'bebidas', titulo: 'Bebidas', garabato: 'vaso' },
];

const FRASES_ANIMAL = {
  samo: 'La primera. ¿Para qué correr?',
  beso: 'Con chela o nada.',
  emmy: 'No lloré. Fue la salsa.',
  disfraz: 'Tiene lechuga. Cuenta.',
};

// Primera oración de la frase: hasta el primer . ! ? seguido de espacio o fin.
function primeraOracion(frase) {
  if (!frase) return '';
  const m = frase.match(/^.*?[.!?](?=\s|$)/);
  return m ? m[0] : frase;
}

// ¿Algún grupo del producto es obligatorio? Si sí, el "+" abre la ficha.
function tieneObligatorio(carta, producto) {
  return (producto.grupos ?? []).some((gid) =>
    (carta.grupos ?? []).some((g) => g.id === gid && g.obligatorio)
  );
}

function ponerSigno(btn) {
  const signo = document.createElement('span');
  signo.className = 'mas__signo';
  signo.setAttribute('aria-hidden', 'true');
  signo.textContent = '+';
  btn.replaceChildren(signo);
}

function crearBotonMas(carta, producto, destacado = false) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.dataset.agregar = producto.id;
  btn.setAttribute('aria-label', `Agregar ${producto.nombre}`);
  if (producto.agotado) btn.disabled = true;

  if (destacado) {
    btn.className = 'boton boton--papel fila__agregar-destacada';
    btn.dataset.agregarDestacado = '';
    btn.textContent = producto.agotado ? 'Agotado' : `Agregar · Bs ${producto.precio}`;
    btn.setAttribute('aria-label', producto.agotado
      ? `Agotado, ${producto.nombre}`
      : `Agregar · Bs ${producto.precio}, ${producto.nombre}`);
  } else {
    btn.className = 'mas';
    ponerSigno(btn);
  }
  return btn;
}

function crearImagenProducto(producto, sizes) {
  const imagen = crearImagen(producto, { sizes });
  const respaldo = imagen.querySelector('.imagen__respaldo');
  if (respaldo) respaldo.dataset.mancha = '';
  return imagen;
}

function crearNombre(producto, clase) {
  const nombre = document.createElement('button');
  nombre.type = 'button';
  nombre.className = clase;
  nombre.dataset.abrirFicha = producto.id;
  const texto = document.createElement('span');
  texto.className = 'fila__nombre-texto';
  texto.textContent = producto.nombre;
  nombre.append(texto);
  if (producto.tachado) {
    const trazo = document.createElement('span');
    trazo.className = 'fila__tachado';
    trazo.setAttribute('aria-hidden', 'true');
    nombre.append(trazo);
  }
  return nombre;
}

function crearLinea(producto, claseLinea = 'fila__linea', claseNombre = 'fila__nombre') {
  const linea = document.createElement('div');
  linea.className = claseLinea;
  const nombre = crearNombre(producto, claseNombre);
  const precio = document.createElement('span');
  precio.className = claseNombre === 'fila__nombre' ? 'fila__precio' : 'tarjeta-ovrs__precio';
  precio.textContent = `Bs ${producto.precio}`;
  linea.append(nombre, precio);
  return linea;
}

function crearFila(carta, producto) {
  const art = document.createElement('article');
  art.className = 'fila';
  if (producto.destacado) art.classList.add('fila--destacada');
  art.dataset.productoId = producto.id;
  art.dataset.sala = producto.sala;
  art.dataset.productoEntrada = '';
  if (producto.agotado) art.dataset.agotado = 'true';

  const media = document.createElement('button');
  media.type = 'button';
  media.className = 'fila__media';
  media.dataset.abrirFicha = producto.id;
  media.setAttribute('aria-label', `Ver ficha de ${producto.nombre}`);
  media.append(crearImagenProducto(producto, producto.destacado
    ? '(min-width: 900px) 420px, 220px'
    : '(min-width: 900px) 144px, 112px'));
  art.append(media);

  let animal;
  let globo;
  if (FRASES_ANIMAL[producto.id]) {
    animal = document.createElement('div');
    animal.className = 'fila__animal';
    animal.dataset.personajeFila = '';
    animal.dataset.personaje = producto.animal;
    animal.dataset.pose = 'menu';
    animal.setAttribute('aria-hidden', 'true');

    globo = document.createElement('p');
    globo.className = 'globo fila__globo';
    globo.dataset.globoFila = '';
    globo.textContent = FRASES_ANIMAL[producto.id];
    art.append(animal, globo);
    // personajes.js los muestra cuando existe la imagen de ese animal.
    animal.hidden = true;
    globo.hidden = true;
  }

  const info = document.createElement('div');
  info.className = 'fila__info';
  info.append(crearLinea(producto));

  if (producto.frase) {
    const frase = document.createElement('p');
    frase.className = 'fila__frase pintada';
    frase.textContent = primeraOracion(producto.frase);
    info.append(frase);
  }

  if (producto.ingredientes?.length) {
    const ing = document.createElement('p');
    ing.className = 'fila__ingredientes';
    ing.textContent = producto.ingredientes.join(' · ');
    info.append(ing);
  }

  if (producto.destacado) {
    const corona = document.createElement('span');
    corona.className = 'garabato fila__corona';
    corona.style.setProperty('--dibujo', "url('../img/arte/corona.webp')");
    corona.setAttribute('aria-hidden', 'true');
    art.append(corona, info, crearBotonMas(carta, producto, true));
  } else {
    info.append(crearBotonMas(carta, producto));
    if (producto.agotado) {
      const etiqueta = document.createElement('span');
      etiqueta.className = 'fila__agotado';
      etiqueta.textContent = 'Agotado';
      const copia = document.createElement('p');
      copia.className = 'fila__agotado-copia';
      copia.textContent = 'Esta voló. Mirá las otras.';
      info.append(etiqueta, copia);
    }
    art.append(info);
  }

  return art;
}

function crearTarjetaOvrs(carta, producto) {
  const art = document.createElement('article');
  art.className = 'tarjeta-ovrs';
  art.dataset.productoId = producto.id;
  art.dataset.productoEntrada = '';
  if (producto.agotado) art.dataset.agotado = 'true';
  if (producto.generico) art.dataset.generico = producto.generico;

  const media = document.createElement('button');
  media.type = 'button';
  media.className = 'tarjeta-ovrs__media';
  media.dataset.abrirFicha = producto.id;
  media.setAttribute('aria-label', `Ver ficha de ${producto.nombre}`);
  media.append(crearImagenProducto(producto, '(min-width: 900px) 160px, 88px'));
  art.append(media);

  if (producto.generico) {
    const generico = document.createElement('p');
    generico.className = 'tarjeta-ovrs__generico';
    const antes = document.createElement('span');
    antes.className = 'solo-lectores';
    antes.textContent = 'No es ';
    const tachado = document.createElement('s');
    tachado.className = 'tarjeta-ovrs__generico-texto';
    tachado.textContent = producto.generico;
    const trazo = document.createElement('span');
    trazo.className = 'tarjeta-ovrs__tachado';
    trazo.setAttribute('aria-hidden', 'true');
    tachado.append(trazo);
    const despues = document.createElement('span');
    despues.className = 'solo-lectores';
    despues.textContent = ': es';
    generico.append(antes, tachado, despues);
    art.append(generico);
  }

  const nombre = document.createElement('button');
  nombre.type = 'button';
  nombre.className = 'tarjeta-ovrs__nombre';
  nombre.dataset.abrirFicha = producto.id;
  nombre.textContent = producto.nombre;
  art.append(nombre);

  if (producto.ingredientes?.length) {
    const ing = document.createElement('p');
    ing.className = 'tarjeta-ovrs__ingredientes';
    ing.textContent = producto.ingredientes.join(' · ');
    art.append(ing);
  }

  const pie = document.createElement('div');
  pie.className = 'tarjeta-ovrs__pie';
  const precio = document.createElement('span');
  precio.className = 'tarjeta-ovrs__precio';
  precio.textContent = `Bs ${producto.precio}`;
  pie.append(precio, crearBotonMas(carta, producto));
  art.append(pie);
  return art;
}

function crearBebida(carta, producto) {
  const art = document.createElement('article');
  art.className = 'bebida';
  art.dataset.productoId = producto.id;

  const nombre = document.createElement('button');
  nombre.type = 'button';
  nombre.className = 'bebida__nombre';
  nombre.dataset.abrirFicha = producto.id;
  nombre.textContent = producto.nombre;
  art.append(nombre);

  const precio = document.createElement('span');
  precio.className = 'bebida__precio';
  precio.textContent = `Bs ${producto.precio}`;
  art.append(precio, crearBotonMas(carta, producto));
  return art;
}

function crearSala(carta, sala, productos) {
  const sec = document.createElement('section');
  sec.className = 'sala';
  sec.id = `sala-${sala.id}`;
  sec.dataset.sala = sala.id;

  const cabecera = document.createElement('header');
  cabecera.className = 'sala__cabecera';
  const h3 = document.createElement('h3');
  h3.className = 'sala__titulo';
  h3.dataset.salaTitulo = '';
  h3.textContent = sala.titulo;
  const garabato = document.createElement('span');
  garabato.className = `garabato sala__garabato sala__garabato--${sala.id}`;
  garabato.style.setProperty('--dibujo', `url('../img/arte/${sala.garabato}.webp')`);
  garabato.setAttribute('aria-hidden', 'true');
  cabecera.append(h3, garabato);
  if (sala.nota) {
    const nota = document.createElement('p');
    nota.className = 'sala__nota';
    nota.textContent = sala.nota;
    cabecera.append(nota);
  }
  sec.append(cabecera);

  const lista = document.createElement('div');
  if (sala.id === 'burgers' || sala.id === 'chkn') lista.className = 'sala__lista';
  else if (sala.id === 'ovrs') lista.className = 'sala__grid-ovrs';
  else lista.className = 'sala__bebidas';

  const ordenados = [...productos].sort((a, b) => Number(Boolean(b.destacado)) - Number(Boolean(a.destacado)));
  if (sala.id === 'burgers') {
    const resto = document.createElement('div');
    resto.className = 'sala__resto';
    for (const p of ordenados) {
      if (p.destacado) lista.append(crearFila(carta, p));
      else resto.append(crearFila(carta, p));
    }
    lista.append(resto);
  } else {
    for (const p of ordenados) {
      if (sala.id === 'ovrs') lista.append(crearTarjetaOvrs(carta, p));
      else if (sala.id === 'bebidas') lista.append(crearBebida(carta, p));
      else lista.append(crearFila(carta, p));
    }
  }

  sec.append(lista);
  return sec;
}

function crearTitulo() {
  const h2 = document.createElement('h2');
  h2.className = 'menu__titulo';
  h2.dataset.menuTitulo = '';

  const antes = document.createElement('span');
  antes.dataset.estampa = '';
  antes.textContent = 'ESTO';
  h2.append(antes, ' ');

  const no = document.createElement('mark');
  no.className = 'menu__no';
  no.dataset.estampaNo = '';
  no.textContent = 'NO';
  h2.append(no, ' ');

  for (const palabra of ['ES', 'UN', 'MENÚ']) {
    const span = document.createElement('span');
    span.dataset.estampa = '';
    span.textContent = palabra;
    h2.append(span, ' ');
  }
  return h2;
}

function crearNav() {
  const nav = document.createElement('nav');
  nav.className = 'menu__cats';
  nav.dataset.menuCats = '';
  nav.setAttribute('aria-label', 'Categorías del menú');

  for (const sala of SALAS) {
    const a = document.createElement('a');
    a.href = `#sala-${sala.id}`;
    a.className = 'menu__cat';
    a.dataset.cat = sala.id;
    a.setAttribute('aria-current', 'false');
    a.textContent = sala.titulo;
    nav.append(a);
  }

  const indicador = document.createElement('span');
  indicador.className = 'menu__indicador';
  indicador.dataset.catIndicador = '';
  indicador.setAttribute('aria-hidden', 'true');
  nav.append(indicador);
  return nav;
}

// Decide sola la categoría activa y coloca el indicador detrás de ella.
function observarSalas(nav, seccion) {
  const enlaces = [...nav.querySelectorAll('[data-cat]')];
  const indicador = nav.querySelector('[data-cat-indicador]');
  const salas = [...seccion.querySelectorAll('section[data-sala]')];
  if (!enlaces.length || !indicador) return;

  let activa = null;

  const colocar = (id) => {
    const cat = enlaces.find((a) => a.dataset.cat === id) ?? enlaces[0];
    if (!cat) return;
    const cajaNav = nav.getBoundingClientRect();
    const cajaCat = cat.getBoundingClientRect();
    indicador.style.width = `${cajaCat.width}px`;
    indicador.style.transform = `translate3d(${cajaCat.left - cajaNav.left + nav.scrollLeft}px, 0, 0)`;
  };

  const marcar = (id) => {
    if (!enlaces.some((a) => a.dataset.cat === id)) return;
    if (activa !== id) {
      activa = id;
      for (const a of enlaces) {
        a.setAttribute('aria-current', a.dataset.cat === id ? 'true' : 'false');
      }
    }
    colocar(id);
  };

  const calcular = () => {
    const linea = window.innerHeight * 0.42;
    let elegida = salas[0]?.dataset.sala ?? enlaces[0].dataset.cat;
    for (const sala of salas) {
      if (sala.getBoundingClientRect().top <= linea) elegida = sala.dataset.sala;
      else break;
    }
    return elegida;
  };

  let cuadro = 0;
  const actualizar = () => {
    cuadro = 0;
    marcar(calcular());
  };
  const programar = () => {
    if (!cuadro) cuadro = requestAnimationFrame(actualizar);
  };

  nav.addEventListener('click', (evento) => {
    const enlace = evento.target.closest?.('[data-cat]');
    if (enlace) marcar(enlace.dataset.cat);
  });
  window.addEventListener('scroll', programar, { passive: true });
  window.addEventListener('resize', programar);
  window.addEventListener('hashchange', () => {
    const destino = location.hash ? document.getElementById(location.hash.slice(1)) : null;
    if (destino?.dataset.sala) marcar(destino.dataset.sala);
    programar();
  });

  const inicial = location.hash ? document.getElementById(location.hash.slice(1)) : null;
  marcar(inicial?.dataset.sala ?? calcular());
  document.fonts?.ready.then(() => { if (activa) colocar(activa); });
}

// Suma la cantidad acumulada de cada producto en el botón "+".
function pintarCantidades(carta) {
  const pedido = leer();
  const cantidades = {};
  for (const linea of pedido.lineas) {
    cantidades[linea.productoId] = (cantidades[linea.productoId] ?? 0) + linea.cantidad;
  }
  for (const btn of document.querySelectorAll('[data-agregar]')) {
    const n = cantidades[btn.dataset.agregar] ?? 0;
    const producto = (carta.productos ?? []).find((p) => p.id === btn.dataset.agregar);
    if (btn.hasAttribute('data-agregar-destacado')) {
      btn.setAttribute('aria-label', producto?.agotado
        ? `Agotado, ${producto?.nombre ?? ''}`
        : `Agregar · Bs ${producto?.precio}, ${producto?.nombre ?? ''}`);
      continue;
    }
    if (n > 0) btn.textContent = String(n);
    else ponerSigno(btn);
    btn.setAttribute('aria-label', n > 0
      ? `Agregar ${producto?.nombre ?? ''}, ${n} en el pedido`
      : `Agregar ${producto?.nombre ?? ''}`);
  }
}

export function iniciar(carta) {
  const seccion = document.getElementById('menu');
  if (!seccion) return;

  // Reconstruir el contenido dentro de #menu (el HTML base solo tiene placeholders).
  const h2Viejo = seccion.querySelector('h2');
  const navViejo = seccion.querySelector('nav');
  const salasViejo = seccion.querySelector('[data-salas]');

  const titulo = crearTitulo();
  const nav = crearNav();
  const contSalas = document.createElement('div');
  contSalas.className = 'menu__salas';

  for (const sala of SALAS) {
    const productos = (carta.productos ?? []).filter((p) => p.sala === sala.id);
    contSalas.append(crearSala(carta, sala, productos));
    if (sala.id !== 'bebidas') {
      const zz = document.createElement('div');
      zz.className = 'zigzag menu__zigzag';
      zz.dataset.hervir = 'zigzag';
      zz.setAttribute('aria-hidden', 'true');
      contSalas.append(zz);
    }
  }

  if (h2Viejo) h2Viejo.replaceWith(titulo);
  else seccion.prepend(titulo);
  if (navViejo) navViejo.replaceWith(nav);
  else seccion.append(nav);
  if (salasViejo) salasViejo.replaceWith(contSalas);
  else seccion.append(contSalas);

  // Click en "+": obligatorios abren ficha; Samo agrega su variante simple;
  // el resto agrega directo. Todo pasa por sumarAlPedido.
  seccion.addEventListener('click', (evento) => {
    const btn = evento.target.closest('[data-agregar]');
    if (!btn || btn.disabled) return;
    const producto = (carta.productos ?? []).find((p) => p.id === btn.dataset.agregar);
    if (!producto) return;

    if (tieneObligatorio(carta, producto)) {
      document.dispatchEvent(new CustomEvent('ficha:abrir', {
        detail: { productoId: producto.id, origen: btn },
      }));
      return;
    }
    const linea = { productoId: producto.id, opciones: {}, nota: '', cantidad: 1 };
    if (producto.variantes?.length) linea.varianteId = producto.variantes[0].id;
    linea.nombre = producto.nombreMensaje ?? producto.nombre;
    sumarAlPedido(linea, btn);
  });

  document.addEventListener('pedido:cambio', () => pintarCantidades(carta));
  pintarCantidades(carta);
  observarSalas(nav, seccion);
}
