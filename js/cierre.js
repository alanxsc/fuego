import { crearImagen } from './imagen.js';

const TEXTOS_VACIO = {
  pedido: 'Todavía no pediste nada. Elegí una burger.',
  cerrado: 'Estamos cerrados ahora. Volvé en nuestro horario.',
  agotado: 'Esta voló. Mirá las otras.',
  error: 'Por acá no hay nada para comer.',
};

export function crearVacio(tipo, textoExtra = '') {
  const caja = document.createElement('div');
  caja.className = 'vacio';
  caja.dataset.vacio = tipo;

  const rex = document.createElement('div');
  rex.className = 'vacio__rex';
  rex.dataset.jeanRex = tipo;
  rex.setAttribute('aria-hidden', 'true');

  const texto = document.createElement('p');
  texto.className = 'vacio__texto';
  const base = TEXTOS_VACIO[tipo] || TEXTOS_VACIO.error;
  texto.textContent = textoExtra ? `${base} ${textoExtra}` : base;

  caja.append(rex, texto);
  return caja;
}

function crearEnlaceWhatsapp(whatsapp, datasetNombre) {
  const numero = (whatsapp || '').replace(/\D/g, '');
  if (!numero) return null;

  const enlace = document.createElement('a');
  enlace.className = 'enlace';
  enlace.dataset[datasetNombre] = '';
  enlace.href = `https://wa.me/${numero}`;
  enlace.target = '_blank';
  enlace.rel = 'noopener noreferrer';
  enlace.textContent = 'Escribir por WhatsApp';
  return enlace;
}

function crearGarabato(nombre, claseExtra) {
  const el = document.createElement('span');
  el.className = `garabato sala-local__garabato ${claseExtra}`;
  el.style.setProperty('--dibujo', `url('../img/arte/${nombre}.webp')`);
  el.setAttribute('aria-hidden', 'true');
  return el;
}

function construirDireccionGigante() {
  const bloque = document.createElement('p');
  bloque.className = 'sala-local__direccion-gigante';
  bloque.dataset.salaCuadro = '';

  const renglones = [
    { texto: 'TERCER ANILLO INTERNO' },
    { texto: 'EDIFICIO MACORORÓ ONCE' },
    { texto: 'PLANTA BAJA', circulo: true },
    { texto: 'FRENTE AL ONCOLÓGICO' },
  ];

  for (const { texto, circulo } of renglones) {
    const linea = document.createElement('span');
    linea.className = circulo
      ? 'sala-local__renglon sala-local__renglon--planta'
      : 'sala-local__renglon';
    linea.textContent = texto;
    if (circulo) {
      const aro = document.createElement('span');
      aro.className = 'garabato sala-local__garabato--circulo';
      aro.style.setProperty('--dibujo', "url('../img/arte/circulo.webp')");
      aro.setAttribute('aria-hidden', 'true');
      linea.append(aro);
    }
    bloque.append(linea);
    if (circulo) bloque.append(crearPin());
  }
  return bloque;
}

function crearPin() {
  const pin = document.createElement('span');
  pin.className = 'sala-local__pin';
  pin.dataset.salaPin = '';
  pin.setAttribute('aria-hidden', 'true');
  return pin;
}

function renderizarSala(contenedor, ajustes) {
  contenedor.className = 'sala-local sobre-papel';
  contenedor.replaceChildren();

  const titulo = document.createElement('h2');
  titulo.className = 'sala-local__titulo';
  titulo.textContent = 'Una sola sala';

  const grid = document.createElement('div');
  grid.className = 'sala-local__grid';

  let cuadro;
  if (ajustes.fotoSala) {
    const figure = document.createElement('figure');
    figure.className = 'sala-local__foto';
    figure.dataset.salaCuadro = '';
    const img = document.createElement('img');
    img.src = ajustes.fotoSala;
    img.alt = 'Sala de FUEGO en Santa Cruz de la Sierra';
    img.loading = 'lazy';
    img.addEventListener('error', () => {
      figure.replaceWith(construirDireccionGigante());
    }, { once: true });
    figure.append(img, crearPin());
    cuadro = figure;
  } else {
    cuadro = construirDireccionGigante();
  }

  const datos = document.createElement('div');
  datos.className = 'sala-local__datos';

  const horario = document.createElement('p');
  horario.className = 'sala-local__horario';
  horario.textContent = ajustes.horarioTexto || '';

  const acciones = document.createElement('div');
  acciones.className = 'sala-local__acciones';

  const comoLlegar = document.createElement('a');
  comoLlegar.className = 'boton boton--papel';
  comoLlegar.dataset.comoLlegar = '';
  comoLlegar.href = ajustes.mapa || '#la-sala';
  if (ajustes.mapa) {
    comoLlegar.target = '_blank';
    comoLlegar.rel = 'noopener noreferrer';
  }
  comoLlegar.textContent = 'Cómo llegar';

  acciones.append(
    comoLlegar,
    crearGarabato('flecha-izquierda', 'sala-local__garabato--flecha'),
  );
  const waSala = crearEnlaceWhatsapp(ajustes.whatsapp, 'whatsappSala');
  if (waSala) acciones.append(waSala);

  const filaPersonajes = document.createElement('div');
  filaPersonajes.className = 'sala-local__personajes';
  filaPersonajes.dataset.personajesSala = '';
  for (const nombre of ['perezoso', 'jucumari', 'titi', 'peta']) {
    const hueco = document.createElement('div');
    hueco.className = 'sala-local__personaje';
    hueco.dataset.personaje = nombre;
    hueco.dataset.pose = 'menu';
    filaPersonajes.append(hueco);
  }

  datos.append(horario, acciones, filaPersonajes);
  grid.append(cuadro, datos);

  contenedor.append(
    crearGarabato('sol', 'sala-local__garabato--sol'),
    crearGarabato('papa', 'sala-local__garabato--papa'),
    titulo,
    grid,
  );
}

function renderizarArchivo(contenedor, carta) {
  const { ajustes = {}, archivo = [], drop } = carta;
  const visiblesPublico = archivo.filter((d) => d.foto).length >= 6;
  const mostrar = ajustes.modo === 'propuesta' || visiblesPublico;

  if (!mostrar || archivo.length === 0) {
    contenedor.hidden = true;
    contenedor.replaceChildren();
    return;
  }

  contenedor.hidden = false;
  contenedor.className = 'archivo sobre-noche';
  contenedor.replaceChildren();

  const rasgado = document.createElement('div');
  rasgado.className = 'rasgado rasgado--abajo';
  rasgado.dataset.hervir = 'rasgado';
  rasgado.setAttribute('aria-hidden', 'true');

  const titulo = document.createElement('h2');
  titulo.className = 'archivo__titulo';
  titulo.textContent = 'Archivo de drops';

  const pista = document.createElement('div');
  pista.className = 'archivo__pista';
  pista.dataset.archivoPista = '';

  for (const item of archivo) {
    const esDropActual = drop && item.numero === drop.numero;
    const estaEnSala = (item.estado === 'en_sala' || item.estado === 'activo') && !(esDropActual && drop.agotado);

    const card = document.createElement('article');
    card.className = 'archivo__card';
    card.dataset.archivoCard = '';
    card.dataset.dropNumero = item.numero;
    card.dataset.dropEstado = estaEnSala ? 'activo' : 'terminado';

    const media = document.createElement('div');
    media.className = 'archivo__media';
    if (esDropActual && drop) {
      const num = document.createElement('span');
      num.className = 'archivo__num';
      num.textContent = item.numero;
      card.append(num);
      media.append(crearImagen(drop, { sizes: '190px' }));
    } else {
      const gigante = document.createElement('span');
      gigante.className = 'archivo__num-gigante';
      gigante.textContent = item.numero;
      media.append(gigante);
    }

    const nombre = document.createElement('h3');
    nombre.className = 'archivo__nombre';
    nombre.textContent = item.nombre;

    const sello = document.createElement('span');
    sello.className = `sticker archivo__sello ${estaEnSala ? 'archivo__sello--en-sala' : 'archivo__sello--termino'}`;
    sello.dataset.selloArchivo = '';
    sello.textContent = estaEnSala ? 'En sala' : 'Terminó';

    card.append(media, nombre, sello);
    pista.append(card);
  }

  const proxima = document.createElement('article');
  proxima.className = 'archivo__card archivo__card--proxima';
  proxima.dataset.archivoCard = '';
  proxima.dataset.dropNumero = '060';

  const numProxima = document.createElement('span');
  numProxima.className = 'archivo__num-gigante archivo__num-gigante--proxima';
  numProxima.textContent = '060';

  const llama = document.createElement('span');
  llama.className = 'garabato archivo__llama';
  llama.style.setProperty('--dibujo', "url('../img/arte/llama.webp')");
  llama.setAttribute('aria-hidden', 'true');

  const textoProxima = document.createElement('p');
  textoProxima.className = 'archivo__proxima-texto';
  textoProxima.textContent = 'Próximo drop';

  proxima.append(numProxima, llama, textoProxima);
  pista.append(proxima);

  contenedor.append(rasgado, titulo, pista);
}

function renderizarPie(contenedor, ajustes) {
  contenedor.className = 'pie sobre-noche';
  contenedor.replaceChildren();

  const sub = document.createElement('p');
  sub.className = 'pie__sub';
  sub.textContent = 'SOLO NOSOTROS';

  const cierre = document.createElement('p');
  cierre.className = 'pie__cierre';
  cierre.dataset.pieNeon = '';
  cierre.textContent = 'TE DAMOS FUEGO';

  const meta = document.createElement('div');
  meta.className = 'pie__meta';

  if (ajustes.instagram) {
    const ig = document.createElement('a');
    ig.className = 'enlace';
    ig.href = ajustes.instagram;
    ig.target = '_blank';
    ig.rel = 'noopener noreferrer';
    ig.textContent = 'Instagram @tedamosfuego';
    meta.append(ig);
  }

  if (ajustes.direccion && ajustes.mapa) {
    const direccion = document.createElement('a');
    direccion.className = 'enlace pie__direccion';
    direccion.href = ajustes.mapa;
    direccion.target = '_blank';
    direccion.rel = 'noopener noreferrer';
    direccion.textContent = ajustes.direccion;
    meta.append(direccion);
  }

  const waPie = crearEnlaceWhatsapp(ajustes.whatsapp, 'whatsappPie');
  if (waPie) meta.append(waPie);

  if (ajustes.horarioTexto) {
    const horario = document.createElement('span');
    horario.className = 'pie__dato';
    horario.textContent = ajustes.horarioTexto;
    meta.append(horario);
  }

  const privacidad = document.createElement('details');
  privacidad.className = 'pie__privacidad';
  const summary = document.createElement('summary');
  summary.className = 'enlace';
  summary.textContent = 'Privacidad';
  const textoPrivacidad = document.createElement('p');
  textoPrivacidad.textContent = 'Tu pedido y tus datos quedan solo en tu teléfono. Los borrás desde el pedido.';
  privacidad.append(summary, textoPrivacidad);
  meta.append(privacidad);

  if (ajustes.creditoPersonajes && ajustes.creditoPersonajes.trim() !== '') {
    const credito = document.createElement('p');
    credito.className = 'pie__credito';
    credito.dataset.creditoPersonajes = '';
    credito.textContent = ajustes.creditoPersonajes;
    meta.append(credito);
  }

  const rex = document.createElement('button');
  rex.type = 'button';
  rex.className = 'pie__rex';
  rex.dataset.rexLuz = '';
  rex.setAttribute('aria-label', 'Jean Rex');

  contenedor.append(sub, cierre, meta, rex);
}

export async function iniciar(carta) {
  const ajustes = carta?.ajustes || {};
  const sala = document.getElementById('la-sala');
  const archivo = document.getElementById('archivo');
  const pie = document.getElementById('pie');

  if (sala) renderizarSala(sala, ajustes);
  if (archivo) renderizarArchivo(archivo, carta);
  if (pie) renderizarPie(pie, ajustes);
}
