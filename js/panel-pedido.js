// Panel del pedido y barra fija. Consume la lógica de pedido.js y mensaje.js.
import {
  leer, guardar, revisar, cambiarCantidad, total as totalPedido,
  precioLinea, buscarProducto, pedidoVacio, marcarEnviado, empezarNuevo,
} from './pedido.js';
import { textoPedido, enlaceWhatsApp } from './mensaje.js';
import { estadoLocal, ahora } from './horario.js';

let carta = null;
let dialogo = null;
let barra = null;
let pedido = pedidoVacio();
let origenFoco = null;
let avisosAlIniciar = [];
let fichaCerradaEn = -Infinity;
let panelAbiertoEn = -Infinity;
let irAlMenu = false;
let volviendo = false;

const ENTREGAS = ['delivery', 'recojo', 'local'];
const PAGOS = ['efectivo', 'qr'];

function normalizar(p) {
  return {
    ...p,
    entrega: ENTREGAS.includes(p.entrega) ? p.entrega : 'delivery',
    pago: PAGOS.includes(p.pago) ? p.pago : 'efectivo',
    nombre: typeof p.nombre === 'string' ? p.nombre : '',
    direccion: typeof p.direccion === 'string' ? p.direccion : '',
  };
}

function emitir() {
  document.dispatchEvent(new CustomEvent('pedido:cambio', { detail: { pedido } }));
}

function numeroPrueba() {
  const valor = carta?.ajustes?.whatsapp;
  const texto = typeof valor === 'string' ? valor.trim() : '';
  if (!texto) return '';
  if (carta?.ajustes?.modo === 'propuesta') {
    const digitos = texto.replace(/\D/g, '');
    if (digitos === '62085208' || digitos === '59162085208') return '';
  }
  return texto;
}

function actualizarBarra() {
  if (!barra) return;
  const lineas = pedido.lineas.filter((linea) => buscarProducto(carta, linea.productoId));
  const cantidad = lineas.reduce((suma, linea) => suma + linea.cantidad, 0);
  if (cantidad <= 0) {
    barra.hidden = true;
    barra.textContent = '';
    return;
  }
  barra.hidden = false;
  barra.textContent = `Ver pedido · ${cantidad} · Bs ${totalPedido({ ...pedido, lineas }, carta)}`;
}

function establecerPedido(nuevo) {
  pedido = normalizar(nuevo);
  guardar(pedido);
  actualizarBarra();
  emitir();
}

function nombreLinea(linea, producto) {
  const base = producto.id === 'drop'
    ? `${producto.numero} · ${producto.nombre}`
    : producto.nombre;
  const variante = (producto.variantes ?? []).find((v) => v.id === linea.varianteId);
  return variante ? `${base} (${variante.nombre})` : base;
}

function detallesLinea(linea, producto) {
  const partes = [];
  const ids = producto.grupos ?? [];
  for (const grupoId of ids) {
    const grupo = (carta.grupos ?? []).find((g) => g.id === grupoId);
    if (!grupo) continue;
    if (grupoId === 'extras' || grupoId === 'papas') {
      for (const opcion of grupo.opciones) {
        const cantidad = linea.opciones?.[opcion.id] ?? 0;
        if (cantidad <= 0 || opcion.porDefecto) continue;
        const prefijo = cantidad >= 2 ? `${cantidad} × ` : '';
        const costo = opcion.precio ? ` (+Bs ${opcion.precio * cantidad})` : '';
        partes.push(`${prefijo}${opcion.nombre}${costo}`);
      }
    } else {
      const nombres = grupo.opciones
        .filter((opcion) => (linea.opciones?.[opcion.id] ?? 0) > 0)
        .map((opcion) => opcion.nombre);
      if (nombres.length > 0) partes.push(`${grupo.titulo}: ${nombres.join(', ')}`);
    }
  }
  if (linea.nota) partes.push(`Nota: ${linea.nota}`);
  return partes;
}

function crearBoton(dato, texto, etiqueta, clave) {
  const boton = document.createElement('button');
  boton.type = 'button';
  boton.className = 'mas';
  boton.dataset[dato] = '';
  boton.dataset.clave = clave;
  boton.setAttribute('aria-label', etiqueta);
  boton.textContent = texto;
  return boton;
}

function renderLineas() {
  const lista = dialogo.querySelector('[data-pedido-lineas]');
  lista.replaceChildren();
  for (const linea of pedido.lineas) {
    const producto = buscarProducto(carta, linea.productoId);
    if (!producto) continue;

    const item = document.createElement('li');
    item.className = 'linea';
    item.dataset.clave = linea.clave;
    item.dataset.lineaPedido = '';

    const nombre = document.createElement('p');
    nombre.className = 'linea__nombre';
    nombre.textContent = nombreLinea(linea, producto);

    const precio = document.createElement('p');
    precio.className = 'linea__precio';
    precio.textContent = `Bs ${precioLinea(linea, carta)}`;

    item.append(nombre, precio);

    const detalles = detallesLinea(linea, producto);
    if (detalles.length === 0) item.classList.add('linea--simple');
    for (const texto of detalles) {
      const detalle = document.createElement('p');
      detalle.className = 'linea__detalle nota';
      detalle.textContent = texto;
      item.append(detalle);
    }

    const controles = document.createElement('div');
    controles.className = 'linea__controles';
    const restar = crearBoton('menos', '−', `Restar uno a ${producto.nombre}`, linea.clave);
    const cantidad = document.createElement('span');
    cantidad.className = 'linea__cantidad';
    cantidad.textContent = String(linea.cantidad);
    const sumar = crearBoton('mas', '+', `Sumar uno a ${producto.nombre}`, linea.clave);
    controles.append(restar, cantidad, sumar);
    item.append(controles);

    lista.append(item);
  }
}

function control(id) {
  return dialogo.querySelector(`#${id}`);
}

function sincronizarCampos() {
  const form = dialogo.querySelector('[data-pedido-form]');
  for (const radio of form.querySelectorAll('input[type="radio"]')) {
    radio.checked = pedido[radio.name] === radio.value;
  }
  control('pedido-nombre').value = pedido.nombre;
  control('pedido-direccion').value = pedido.direccion;
}

function actualizarCondicionales() {
  const delivery = pedido.entrega === 'delivery';
  dialogo.querySelector('[data-campo-direccion]').hidden = !delivery;
  dialogo.querySelector('[data-aviso-delivery]').hidden = !delivery;
  control('pedido-nombre').setAttribute('enterkeyhint', delivery ? 'next' : 'done');
  control('pedido-direccion').setAttribute('enterkeyhint', 'done');
}

function actualizarTotal() {
  dialogo.querySelector('[data-pedido-total]').textContent = `Bs ${totalPedido(pedido, carta)}`;
  // Abierto no hace falta decirlo acá: ya lo dice la franja de la portada.
  const { abierto, texto } = estadoLocal(ahora(carta.ajustes), carta.ajustes);
  const estado = dialogo.querySelector('[data-pedido-estado]');
  estado.hidden = abierto;
  estado.textContent = texto;
}

function campoFaltante() {
  if (pedido.entrega === 'delivery' && !pedido.direccion.trim()) {
    return control('pedido-direccion');
  }
  if (!pedido.nombre.trim()) return control('pedido-nombre');
  return null;
}

function mostrarFalta() {
  const campo = campoFaltante();
  if (!campo) return;
  campo.focus();
  campo.scrollIntoView({ block: 'center' });
}

function actualizarEnvio() {
  const numero = numeroPrueba();
  let falta = '';
  if (!numero) {
    falta = 'Falta el número de prueba';
  } else if (pedido.entrega === 'delivery' && !pedido.direccion.trim()) {
    falta = 'Falta tu dirección';
  } else if (!pedido.nombre.trim()) {
    falta = 'Falta tu nombre';
  }

  const avisoFalta = dialogo.querySelector('[data-falta]');
  avisoFalta.textContent = falta;
  avisoFalta.hidden = !falta;

  const enlace = dialogo.querySelector('[data-pedido-enviar]');
  const listo = !falta && pedido.lineas.length > 0;
  if (listo) {
    enlace.setAttribute('href', enlaceWhatsApp(textoPedido(pedido, carta), numero));
    enlace.removeAttribute('aria-disabled');
    enlace.removeAttribute('role');
    enlace.removeAttribute('tabindex');
  } else {
    enlace.removeAttribute('href');
    enlace.setAttribute('aria-disabled', 'true');
    enlace.setAttribute('role', 'link');
    enlace.setAttribute('tabindex', '0');
  }
}

function actualizarEnviado() {
  const franja = dialogo.querySelector('[data-pedido-enviado]');
  franja.hidden = pedido.enviadoEn == null;
}

function hayDatosGuardados() {
  try {
    if (localStorage.getItem('fuego-pedido') != null) return true;
  } catch {
    // Sin storage, miramos los datos que ya están en memoria.
  }
  return Boolean(pedido.nombre.trim() || pedido.direccion.trim());
}

function renderTodo() {
  const vacio = pedido.lineas.length === 0;
  dialogo.querySelector('[data-pedido-vacio]').hidden = !vacio;
  dialogo.querySelector('[data-pedido-contenido]').hidden = vacio;
  dialogo.querySelector('[data-pedido-pie]').hidden = vacio;
  dialogo.querySelector('[data-pedido-final]').hidden = vacio && !hayDatosGuardados();
  actualizarEnviado();
  if (vacio) return;
  renderLineas();
  sincronizarCampos();
  actualizarCondicionales();
  actualizarTotal();
  actualizarEnvio();
}

function mostrarAvisos(avisos) {
  const caja = dialogo.querySelector('[data-pedido-avisos]');
  caja.replaceChildren();
  caja.hidden = avisos.length === 0;
  for (const aviso of avisos) {
    const linea = document.createElement('p');
    linea.textContent = aviso;
    caja.append(linea);
  }
}

function aplicarRevision(leido) {
  const resultado = revisar(leido, carta);
  const revisado = normalizar(resultado.pedido);
  const cambio = JSON.stringify(leido) !== JSON.stringify(revisado);
  return { revisado, avisos: resultado.avisos, cambio };
}

function abrir(origen = null) {
  if (!dialogo || dialogo.open) return;
  const activo = document.activeElement;
  origenFoco = origen
    ?? (activo instanceof HTMLElement && activo !== document.body ? activo : null)
    ?? document.querySelector('[data-pedido-abrir]')
    ?? barra;

  const leido = normalizar(leer());
  const { revisado, avisos, cambio } = aplicarRevision(leido);
  pedido = revisado;
  if (cambio) guardar(pedido);
  mostrarAvisos([...avisosAlIniciar, ...avisos]);
  avisosAlIniciar = [];
  if (cambio) {
    actualizarBarra();
    emitir();
  }

  renderTodo();
  dialogo.showModal();
  panelAbiertoEn = Date.now();
  document.documentElement.classList.add('pedido-abierto');
  try {
    history.pushState({ ...(history.state ?? {}), panelPedido: true }, '');
  } catch {
    // Sin historial disponible el panel funciona igual; solo no hay botón atrás propio.
  }
}

function cerrar() {
  if (dialogo?.open) dialogo.close();
}

function enfocarTitulo() {
  dialogo.querySelector('#pedido-titulo')?.focus();
}

function enfocarAlCerrar() {
  const barraVisible = barra && !barra.hidden;
  let destino = null;
  if (barraVisible && origenFoco instanceof HTMLElement && origenFoco.isConnected) {
    destino = origenFoco;
  } else {
    destino = document.querySelector('[data-pedido-abrir]')
      ?? (origenFoco instanceof HTMLElement && origenFoco.isConnected ? origenFoco : null)
      ?? (barraVisible ? barra : null);
  }
  destino?.focus({ preventScroll: true });
}

function completarMenu() {
  const menu = document.getElementById('menu');
  menu?.scrollIntoView({ block: 'start' });
  enfocarAlCerrar();
  origenFoco = null;
}

function alCerrar() {
  if (dialogo.open) return;
  document.documentElement.classList.remove('pedido-abierto');
  let vuelve = false;
  if (history.state?.panelPedido) {
    try {
      volviendo = true;
      history.back();
      vuelve = true;
    } catch {
      volviendo = false;
    }
  }
  if (!irAlMenu) {
    enfocarAlCerrar();
    origenFoco = null;
  } else if (!vuelve) {
    irAlMenu = false;
    completarMenu();
  }
}

function borrarDatos() {
  const vacio = pedidoVacio();
  guardar(vacio);
  try {
    localStorage.removeItem('fuego-pedido');
  } catch {
    // Storage bloqueado: la copia en memoria ya quedó vacía.
  }
  pedido = vacio;
  avisosAlIniciar = [];
  mostrarAvisos([]);
  actualizarBarra();
  emitir();
  renderTodo();
}

function alCambiarCampo(evento) {
  const campo = evento.target;
  if (!(campo instanceof HTMLInputElement)) return;
  if (!['entrega', 'pago', 'nombre', 'direccion'].includes(campo.name)) return;
  if (campo.type === 'radio' && !campo.checked) return;
  const base = normalizar(leer());
  if (base[campo.name] === campo.value) return;

  pedido = normalizar({ ...base, [campo.name]: campo.value });
  guardar(pedido);
  actualizarBarra();
  emitir();
  actualizarCondicionales();
  actualizarEnvio();
}

function alTocarLinea(evento) {
  const boton = evento.target instanceof Element
    ? evento.target.closest('[data-mas], [data-menos]')
    : null;
  if (!boton) return;
  const clave = boton.dataset.clave;
  const base = normalizar(leer());
  const indice = base.lineas.findIndex((l) => l.clave === clave);
  if (indice < 0) {
    pedido = base;
    renderTodo();
    return;
  }
  const linea = base.lineas[indice];
  const delta = boton.hasAttribute('data-mas') ? 1 : -1;
  const antes = base.lineas.length;
  establecerPedido(cambiarCantidad(base, clave, linea.cantidad + delta));
  const quedaron = pedido.lineas.length;

  if (quedaron === 0) {
    renderTodo();
    enfocarTitulo();
    return;
  }
  renderLineas();
  actualizarTotal();
  actualizarEnvio();
  if (quedaron < antes) {
    const vecina = pedido.lineas[Math.min(indice, quedaron - 1)];
    const fila = [...dialogo.querySelectorAll('.linea')].find((li) => li.dataset.clave === vecina.clave);
    const destino = fila?.querySelector('[data-menos]') ?? fila?.querySelector('[data-mas]');
    destino?.focus();
    return;
  }
  const fila = [...dialogo.querySelectorAll('.linea')].find((li) => li.dataset.clave === clave);
  const equivalente = fila?.querySelector(delta > 0 ? '[data-mas]' : '[data-menos]');
  if (equivalente) equivalente.focus();
}

function escuchar() {
  document.addEventListener('pedido:abrir', (evento) => {
    abrir(evento.detail?.origen ?? null);
  });

  document.addEventListener('click', (evento) => {
    const boton = evento.target instanceof Element
      ? evento.target.closest('[data-pedido-abrir]')
      : null;
    if (boton) abrir(boton);
  });

  document.addEventListener('pedido:cambio', (evento) => {
    const nuevo = evento.detail?.pedido;
    if (nuevo) {
      pedido = normalizar(nuevo);
      actualizarBarra();
    }
  });

  document.getElementById('ficha')?.addEventListener('close', (evento) => {
    if (!evento.currentTarget.open) fichaCerradaEn = Date.now();
  });

  barra.addEventListener('click', () => {
    if (Date.now() - fichaCerradaEn < 400) return;
    abrir(barra);
  });

  let empezoAfuera = false;
  dialogo.addEventListener('pointerdown', (evento) => {
    empezoAfuera = evento.target === dialogo;
  });

  dialogo.addEventListener('click', (evento) => {
    const afuera = empezoAfuera;
    empezoAfuera = false;
    if (afuera && evento.target === dialogo) {
      cerrar();
      return;
    }
    const objetivo = evento.target instanceof Element ? evento.target : null;
    if (!objetivo) return;

    if (objetivo.closest('[data-pedido-cerrar]')) {
      cerrar();
      return;
    }
    if (objetivo.closest('[data-ver-menu]')) {
      irAlMenu = true;
      cerrar();
      return;
    }
    if (objetivo.closest('[data-empezar-nuevo]')) {
      const base = normalizar(leer());
      pedido = normalizar(empezarNuevo(base));
      guardar(pedido);
      avisosAlIniciar = [];
      mostrarAvisos([]);
      actualizarBarra();
      emitir();
      renderTodo();
      return;
    }
    if (objetivo.closest('[data-borrar-datos]')) {
      borrarDatos();
      return;
    }
    if (objetivo.closest('[data-pedido-enviar]')) {
      const enlace = objetivo.closest('[data-pedido-enviar]');
      if (Date.now() - panelAbiertoEn < 400) {
        evento.preventDefault();
        return;
      }
      if (enlace.getAttribute('aria-disabled') === 'true' || !enlace.hasAttribute('href')) {
        evento.preventDefault();
        mostrarFalta();
        return;
      }
      pedido = normalizar(marcarEnviado(normalizar(leer()), Date.now()));
      guardar(pedido);
      actualizarEnviado();
      emitir();
    }
  });

  const enlaceEnviar = dialogo.querySelector('[data-pedido-enviar]');
  enlaceEnviar.addEventListener('keydown', (evento) => {
    if (evento.key !== 'Enter') return;
    if (Date.now() - panelAbiertoEn < 400) {
      evento.preventDefault();
      return;
    }
    if (enlaceEnviar.getAttribute('aria-disabled') === 'true' || !enlaceEnviar.hasAttribute('href')) {
      evento.preventDefault();
      mostrarFalta();
    }
  });

  dialogo.querySelector('[data-pedido-lineas]').addEventListener('click', alTocarLinea);

  const form = dialogo.querySelector('[data-pedido-form]');
  form.addEventListener('input', alCambiarCampo);
  form.addEventListener('change', alCambiarCampo);
  form.addEventListener('submit', (evento) => evento.preventDefault());

  // El botón atrás del teléfono cierra el panel antes de salir de la página.
  window.addEventListener('popstate', () => {
    const propia = volviendo;
    if (propia) {
      volviendo = false;
      if (dialogo.open) {
        try { history.pushState({ ...(history.state ?? {}), panelPedido: true }, ''); } catch { /* sin historial */ }
        irAlMenu = false;
        origenFoco = null;
      }
    } else if (dialogo.open) {
      dialogo.close();
    }
    if (irAlMenu && propia && !dialogo.open) {
      irAlMenu = false;
      completarMenu();
      setTimeout(completarMenu, 0);
    }
  });

  window.addEventListener('storage', (evento) => {
    if (evento.key !== null && evento.key !== 'fuego-pedido') return;
    const leido = normalizar(leer());
    const { revisado, avisos, cambio } = aplicarRevision(leido);
    pedido = revisado;
    if (cambio) guardar(pedido);
    if (dialogo.open) {
      if (avisos.length > 0) mostrarAvisos(avisos);
      renderTodo();
    } else if (avisos.length > 0) {
      avisosAlIniciar.push(...avisos);
    }
    actualizarBarra();
    emitir();
  });

  dialogo.addEventListener('close', alCerrar);
}

function montar() {
  dialogo.innerHTML = `
    <header class="pedido-cabecera">
      <h2 id="pedido-titulo" tabindex="-1">Tu pedido</h2>
      <button type="button" class="mas" data-pedido-cerrar aria-label="Cerrar pedido">✕</button>
    </header>
    <div class="pedido-cuerpo" data-pedido-cuerpo>
      <div class="pedido-enviado" data-pedido-enviado hidden>
        <p>Este pedido ya salió para WhatsApp.</p>
        <button type="button" class="enlace pedido-enviado__nuevo" data-empezar-nuevo>Empezar uno nuevo</button>
      </div>
      <div class="pedido-avisos" data-pedido-avisos role="status" aria-live="polite" hidden></div>
      <div class="pedido-vacio" data-pedido-vacio hidden>
        <p class="pedido-vacio__texto">Todavía no elegiste nada. Yo tampoco puedo decidirme.</p>
        <button type="button" class="boton boton--papel" data-ver-menu>Ver el menú</button>
      </div>
      <div data-pedido-contenido>
        <ul class="pedido-lineas" data-pedido-lineas></ul>
        <form class="pedido-form" data-pedido-form novalidate>
          <fieldset class="pedido-grupo">
            <legend>Entrega</legend>
            <div class="pedido-opciones pedido-opciones--entrega">
              <label class="pedido-opcion"><input type="radio" name="entrega" value="delivery"><span>Delivery</span></label>
              <label class="pedido-opcion"><input type="radio" name="entrega" value="recojo"><span>Recojo</span></label>
              <label class="pedido-opcion"><input type="radio" name="entrega" value="local"><span>En el local</span></label>
            </div>
          </fieldset>
          <div class="pedido-campo">
            <label for="pedido-nombre">Tu nombre</label>
            <input id="pedido-nombre" name="nombre" type="text" autocomplete="name" enterkeyhint="next">
          </div>
          <div class="pedido-campo" data-campo-direccion>
            <label for="pedido-direccion">Dirección de entrega</label>
            <input id="pedido-direccion" name="direccion" type="text" autocomplete="street-address" enterkeyhint="done">
          </div>
          <p class="pedido-aviso-delivery" data-aviso-delivery>La tarifa de delivery se paga en efectivo al repartidor.</p>
          <fieldset class="pedido-grupo">
            <legend>Pago</legend>
            <div class="pedido-opciones pedido-opciones--pago">
              <label class="pedido-opcion"><input type="radio" name="pago" value="efectivo"><span>Efectivo</span></label>
              <label class="pedido-opcion"><input type="radio" name="pago" value="qr"><span>QR contra entrega</span></label>
            </div>
          </fieldset>
        </form>
      </div>
      <div class="pedido-final" data-pedido-final hidden>
        <p class="pedido-confirmacion nota">Tu pedido queda confirmado cuando te respondemos.</p>
        <button type="button" class="enlace pedido-borrar" data-borrar-datos>Borrar mis datos</button>
      </div>
    </div>
    <div class="pedido-pie" data-pedido-pie hidden>
      <p class="pedido-total">
        <span>Total</span>
        <span class="pedido-estado" data-pedido-estado hidden></span>
        <strong data-pedido-total>Bs 0</strong>
      </p>
      <p class="pedido-falta" data-falta role="status" aria-live="polite" hidden></p>
      <a class="boton pedido-enviar" data-pedido-enviar target="_blank" rel="noopener" aria-disabled="true" role="link" tabindex="0">Enviar por WhatsApp</a>
    </div>
  `;

  barra = document.createElement('button');
  barra.type = 'button';
  barra.className = 'boton barra-pedido';
  barra.dataset.barraPedido = '';
  barra.setAttribute('aria-haspopup', 'dialog');
  barra.setAttribute('aria-controls', 'pedido');
  barra.hidden = true;
  document.body.append(barra);
}

export function iniciar(cartaRecibida) {
  carta = cartaRecibida;
  dialogo = document.getElementById('pedido');
  if (!dialogo) return;
  montar();
  escuchar();
  // Recargar con el panel o la ficha abiertos deja una entrada de más: sin esto, el primer atrás no hace nada.
  if (history.state?.panelPedido || history.state?.ficha) history.back();
  const leido = normalizar(leer());
  const { revisado, avisos, cambio } = aplicarRevision(leido);
  pedido = revisado;
  avisosAlIniciar = avisos;
  if (cambio) guardar(pedido);
  actualizarBarra();
  emitir();
}
