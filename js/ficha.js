import { crearImagen } from './imagen.js';
import { buscarProducto, precioLinea, sumarAlPedido } from './pedido.js';

const FALTA = {
  'salsa-eleccion': 'Elegí una salsa',
  'sabor-gaseosa': 'Elegí un sabor',
  'tipo-agua': 'Elegí con gas o sin gas',
};

let carta;
let dialogo;
let producto;
let linea;
let origenFoco;
// history.back() avisa tarde: mientras no llega popstate no se toca el historial.
let volviendo = false;

function el(etiqueta, clase, texto) {
  const nodo = document.createElement(etiqueta);
  if (clase) nodo.className = clase;
  if (texto !== undefined) nodo.textContent = texto;
  return nodo;
}

const grupos = () => (producto.grupos ?? []).map((id) => carta.grupos.find((g) => g.id === id)).filter(Boolean);

export function iniciar(datos) {
  carta = datos;
  dialogo = document.getElementById('ficha');
  dialogo.classList.add('ficha');

  document.addEventListener('ficha:abrir', (e) => abrir(e.detail ?? {}));
  // Foto y nombre de cualquier producto: el aviso va por evento para que las animaciones lo escuchen.
  document.addEventListener('click', (e) => {
    const origen = e.target.closest?.('[data-abrir-ficha]');
    if (!origen) return;
    document.dispatchEvent(new CustomEvent('ficha:abrir', { detail: { productoId: origen.dataset.abrirFicha, origen } }));
  });
  dialogo.addEventListener('cancel', (e) => { e.preventDefault(); dialogo.close(); });
  dialogo.addEventListener('close', alCerrar);

  // Solo cuenta como toque en el fondo si empezó y terminó afuera.
  let empezoAfuera = false;
  dialogo.addEventListener('pointerdown', (e) => { empezoAfuera = e.target === dialogo; });
  dialogo.addEventListener('click', (e) => {
    if (empezoAfuera && e.target === dialogo) dialogo.close();
  });

  window.addEventListener('popstate', () => {
    if (volviendo) {
      volviendo = false;
      if (dialogo.open) history.pushState({ ficha: true }, '');
    } else if (dialogo.open) {
      dialogo.close();
    }
  });
  dialogo.dataset.lista = '';
}

function abrir({ productoId, origen }) {
  producto = buscarProducto(carta, productoId);
  if (!producto || dialogo.open) return;
  linea = { productoId, nombre: producto.nombre, opciones: {}, nota: '', cantidad: 1 };
  if (producto.variantes?.length) linea.varianteId = producto.variantes[0].id;
  origenFoco = origen?.closest?.('button, a, [tabindex]') ?? document.activeElement;

  pintar();
  dialogo.showModal();
  dialogo.querySelector('.ficha__cuerpo').scrollTop = 0;
  document.documentElement.classList.add('ficha-abierta');
  if (!volviendo && !history.state?.ficha) history.pushState({ ficha: true }, '');
}

function alCerrar() {
  // El evento llega en diferido: la ficha pudo haberse abierto de nuevo.
  if (dialogo.open) return;
  document.documentElement.classList.remove('ficha-abierta');
  if (!volviendo && history.state?.ficha) {
    volviendo = true;
    history.back();
  }
  origenFoco?.focus?.({ preventScroll: true });
}

function pintar() {
  const marco = el('div', 'ficha__marco');

  const cerrar = el('button', 'ficha__cerrar', '✕');
  cerrar.type = 'button';
  cerrar.setAttribute('aria-label', 'Cerrar');
  cerrar.addEventListener('click', () => dialogo.close());

  const foto = el('div', 'ficha__foto');
  foto.append(crearImagen(producto, { sizes: '(min-width: 900px) 440px, 200px', prioridad: true }));

  const cuerpo = el('div', 'ficha__cuerpo');
  cuerpo.addEventListener('scroll', () => {
    // Dos umbrales, y solo si sobra recorrido: achicar la foto no debe devolver el scroll a cero.
    if (cuerpo.scrollTop > 48 && cuerpo.scrollHeight - cuerpo.clientHeight > 140) marco.classList.add('ficha__marco--bajo');
    else if (cuerpo.scrollTop < 8) marco.classList.remove('ficha__marco--bajo');
  }, { passive: true });

  const cabeza = el('div', 'ficha__cabeza');
  const titulo = el('h2', 'ficha__titulo');
  titulo.id = 'ficha-titulo';
  titulo.append(producto.tachado ? el('s', '', producto.nombre) : producto.nombre);
  const precio = el('p', 'ficha__precio');
  cabeza.append(titulo, precio);
  cuerpo.append(cabeza);
  if (producto.edicion) cuerpo.append(el('p', 'ficha__edicion', producto.edicion));
  if (producto.frase) cuerpo.append(el('p', 'pintada ficha__frase', producto.frase));
  if (producto.ingredientes?.length) {
    const lista = el('ul', 'ficha__ingredientes');
    lista.append(...producto.ingredientes.map((i) => el('li', '', i)));
    cuerpo.append(lista);
  }

  if (producto.variantes?.length) {
    const campo = grupoVacio('variante', 'Tamaño');
    for (const v of producto.variantes) {
      campo.append(opcionMarcada('radio', 'variante', v.id, v.nombre, `Bs ${v.precio}`, v.id === linea.varianteId, () => {
        linea.varianteId = v.id;
        actualizar();
      }));
    }
    cuerpo.append(campo);
  }

  for (const grupo of grupos()) cuerpo.append(pintarGrupo(grupo));

  const etiquetaNota = el('label', 'ficha__nota', 'Nota');
  const nota = el('textarea');
  nota.rows = 2;
  nota.maxLength = 140;
  nota.addEventListener('input', () => { linea.nota = nota.value.trim(); });
  etiquetaNota.append(nota);
  cuerpo.append(etiquetaNota);

  const pie = el('div', 'ficha__pie');
  if (producto.agotado) pie.append(el('p', 'ficha__agotado', 'Esta voló. Mirá las otras.'));
  const cantidad = contador('cantidad', 1, 1, (n) => { linea.cantidad = n; actualizar(); }, () => linea.cantidad);
  const sumar = el('button', 'boton ficha__agregar');
  sumar.type = 'button';
  sumar.disabled = Boolean(producto.agotado);
  const total = el('span');
  total.dataset.precioFicha = '';
  sumar.append('AGREGAR ', total);
  sumar.addEventListener('click', agregar);
  pie.append(cantidad, sumar);

  marco.append(cerrar, foto, cuerpo, pie);
  dialogo.replaceChildren(marco);
  actualizar();
}

function grupoVacio(id, titulo) {
  const campo = el('fieldset', 'ficha__grupo');
  campo.dataset.grupo = id;
  campo.append(el('legend', '', titulo));
  return campo;
}

function opcionMarcada(tipo, nombre, valor, texto, extra, marcada, alCambiar) {
  const fila = el('label', 'ficha__opcion');
  const control = el('input');
  control.type = tipo;
  control.name = `ficha-${nombre}`;
  control.value = valor;
  control.checked = marcada;
  control.addEventListener('change', () => alCambiar(control.checked));
  fila.append(control, el('span', 'ficha__opcion-nombre', texto));
  if (extra) fila.append(el('span', 'ficha__opcion-precio', extra));
  return fila;
}

function pintarGrupo(grupo) {
  const campo = grupoVacio(grupo.id, grupo.titulo);
  const extra = (o) => (o.precio ? `+${o.precio}` : '');
  const falta = el('p', 'ficha__falta', FALTA[grupo.id] ?? `Elegí ${grupo.titulo.toLowerCase()}`);
  falta.setAttribute('role', 'alert');
  falta.hidden = true;
  if (grupo.obligatorio) campo.append(falta);

  if (grupo.tipo === 'cantidad') {
    for (const o of grupo.opciones) {
      const fila = el('div', 'ficha__opcion ficha__opcion--cantidad');
      fila.append(el('span', 'ficha__opcion-nombre', o.nombre), el('span', 'ficha__opcion-precio', extra(o)),
        contador(o.nombre, 0, 0, (n) => {
          if (n) linea.opciones[o.id] = n;
          else delete linea.opciones[o.id];
          actualizar();
        }, () => linea.opciones[o.id] ?? 0));
      campo.append(fila);
    }
    return campo;
  }

  const unica = grupo.tipo === 'una';
  if (grupo.max) campo.dataset.salsas = '';
  for (const o of grupo.opciones) {
    campo.append(opcionMarcada(unica ? 'radio' : 'checkbox', grupo.id, o.id, o.nombre, extra(o), unica && Boolean(o.porDefecto), (marcada) => {
      if (unica) for (const otra of grupo.opciones) delete linea.opciones[otra.id];
      if (marcada && !o.porDefecto) linea.opciones[o.id] = 1;
      else delete linea.opciones[o.id];
      falta.hidden = true;
      campo.classList.remove('ficha__grupo--falta');
      actualizar();
    }));
  }
  if (grupo.max) {
    const tope = el('p', 'ficha__tope', `Máximo ${grupo.max} salsas. Sacá una para cambiar.`);
    tope.setAttribute('role', 'status');
    campo.append(tope);
  }
  return campo;
}

function contador(nombre, inicial, minimo, alCambiar, valor) {
  const caja = el('div', 'ficha__contador');
  const menos = el('button', 'mas', '−');
  const numero = el('output', '', String(inicial));
  const mas = el('button', 'mas', '+');
  menos.type = mas.type = 'button';
  menos.setAttribute('aria-label', `Quitar ${nombre}`);
  mas.setAttribute('aria-label', `Sumar ${nombre}`);
  menos.disabled = inicial <= minimo;
  const cambiar = (paso) => {
    const n = Math.min(20, Math.max(minimo, valor() + paso));
    numero.textContent = String(n);
    menos.disabled = n <= minimo;
    alCambiar(n);
  };
  menos.addEventListener('click', () => cambiar(-1));
  mas.addEventListener('click', () => cambiar(1));
  caja.append(menos, numero, mas);
  return caja;
}

function actualizar() {
  const unidad = producto.variantes?.find((v) => v.id === linea.varianteId)?.precio ?? producto.precio;
  const precio = dialogo.querySelector('.ficha__precio');
  if (precio) precio.textContent = `Bs ${unidad}`;
  const total = dialogo.querySelector('[data-precio-ficha]');
  if (total) total.textContent = `Bs ${precioLinea(linea, carta)}`;

  for (const grupo of grupos().filter((g) => g.max)) {
    const campo = dialogo.querySelector(`[data-grupo="${grupo.id}"]`);
    if (!campo) continue;
    const elegidas = grupo.opciones.filter((o) => linea.opciones[o.id]).length;
    const lleno = elegidas >= grupo.max;
    campo.querySelector('legend').textContent = `${grupo.titulo} (${elegidas} de ${grupo.max})`;
    for (const control of campo.querySelectorAll('input')) control.disabled = lleno && !control.checked;
    campo.querySelector('.ficha__tope').hidden = !lleno;
  }
}

function agregar() {
  if (producto.agotado) return;
  const pendiente = grupos().find((g) => g.obligatorio && !g.opciones.some((o) => linea.opciones[o.id]));
  if (pendiente) {
    const cuerpo = dialogo.querySelector('.ficha__cuerpo');
    const campo = cuerpo.querySelector(`[data-grupo="${pendiente.id}"]`);
    campo.classList.add('ficha__grupo--falta');
    campo.querySelector('.ficha__falta').hidden = false;
    cuerpo.scrollTop += campo.getBoundingClientRect().top - cuerpo.getBoundingClientRect().top - 14;
    campo.querySelector('input').focus({ preventScroll: true });
    return;
  }
  sumarAlPedido(linea, dialogo.querySelector('[data-producto-foto]'));
  dialogo.close();
}
