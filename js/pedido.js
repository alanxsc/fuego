// Lógica del pedido. Funciones puras que devuelven objetos nuevos,
// salvo guardar/leer/sumarAlPedido, que persisten bajo "fuego-pedido".

const CLAVE_STORAGE = 'fuego-pedido';

// Copia en memoria para cuando localStorage está bloqueado.
let copiaMemoria = null;
// Indica si el último guardar falló al escribir en localStorage.
let ultimoGuardarFalló = false;

export function pedidoVacio() {
  return { lineas: [], entrega: 'delivery', pago: 'efectivo', nombre: '', direccion: '' };
}

// Un pedido enviado conserva los datos del cliente pero reinicia las líneas
// pasadas 3 horas desde el envío.
const TRES_HORAS_MS = 3 * 60 * 60 * 1000;

function clonar(valor) {
  return JSON.parse(JSON.stringify(valor));
}

// Marca el pedido como enviado en el instante ms (epoch ms).
export function marcarEnviado(pedido, ms) {
  return { ...clonar(pedido), enviadoEn: ms };
}

// Pedido listo para una nueva compra: sin líneas, sin nota y sin enviadoEn,
// pero con los datos del cliente.
export function empezarNuevo(pedido) {
  const nuevo = clonar(pedido);
  nuevo.lineas = [];
  delete nuevo.nota;
  delete nuevo.enviadoEn;
  return nuevo;
}

export function buscarProducto(carta, id) {
  if (id === 'drop') return carta.drop ?? undefined;
  return (carta.productos ?? []).find((p) => p.id === id);
}

function buscarOpcion(carta, producto, opcionId) {
  for (const grupoId of producto.grupos ?? []) {
    const grupo = (carta.grupos ?? []).find((g) => g.id === grupoId);
    const opcion = grupo?.opciones.find((o) => o.id === opcionId);
    if (opcion) return { grupo, opcion };
  }
  return null;
}

// La clave sale de producto, variante, opciones ordenadas y nota.
function calcularClave(linea) {
  const opciones = Object.keys(linea.opciones ?? {})
    .sort()
    .map((id) => `${id}:${linea.opciones[id]}`)
    .join(',');
  return [linea.productoId, linea.varianteId ?? '', opciones, linea.nota ?? ''].join('|');
}

export function agregar(pedido, lineaNueva) {
  const linea = clonar(lineaNueva);
  linea.clave = calcularClave(linea);
  linea.opciones ??= {};
  linea.nota ??= '';
  linea.cantidad ??= 1;
  const proximo = clonar(pedido);
  const indice = proximo.lineas.findIndex((l) => l.clave === linea.clave);
  if (indice >= 0) {
    proximo.lineas[indice].cantidad += linea.cantidad;
    // Si la línea nueva ya trae precioVisto, adopta el más reciente.
    if (typeof linea.precioVisto === 'number') {
      proximo.lineas[indice].precioVisto = linea.precioVisto;
    }
  } else {
    proximo.lineas.push(linea);
  }
  return proximo;
}

export function cambiarCantidad(pedido, clave, n) {
  const proximo = clonar(pedido);
  if (n <= 0) {
    proximo.lineas = proximo.lineas.filter((l) => l.clave !== clave);
  } else {
    proximo.lineas = proximo.lineas.map((l) => (l.clave === clave ? { ...l, cantidad: n } : l));
  }
  return proximo;
}

// Total de la línea: base por cantidad más cada opción por sus unidades.
export function precioLinea(linea, carta) {
  const producto = buscarProducto(carta, linea.productoId);
  if (!producto) return 0;
  let base = producto.precio;
  if (Array.isArray(producto.variantes) && producto.variantes.length > 0) {
    const variante = producto.variantes.find((v) => v.id === linea.varianteId) ?? producto.variantes[0];
    base = variante.precio;
  }
  let extras = 0;
  for (const [opcionId, cantidad] of Object.entries(linea.opciones ?? {})) {
    const encontrada = buscarOpcion(carta, producto, opcionId);
    if (encontrada) extras += encontrada.opcion.precio * cantidad;
  }
  return (base + extras) * linea.cantidad;
}

export function total(pedido, carta) {
  return pedido.lineas.reduce((suma, linea) => suma + precioLinea(linea, carta), 0);
}

export function cuantos(pedido) {
  return pedido.lineas.reduce((suma, linea) => suma + linea.cantidad, 0);
}

export function revisar(pedido, carta) {
  const avisos = [];
  const lineasRevisadas = [];
  for (const linea of pedido.lineas) {
    const producto = buscarProducto(carta, linea.productoId);
    if (!producto) {
      if (typeof linea.nombre === 'string' && linea.nombre) {
        avisos.push(`Quitamos ${linea.nombre}: ya no está en la carta.`);
      } else {
        avisos.push('Quitamos un producto que ya no está en la carta.');
      }
      continue;
    }
    // El drop solo se conserva si está activo y la línea nombra el drop actual.
    // Los demás productos no se comparan por nombre.
    if (linea.productoId === 'drop') {
      const nombreLinea = typeof linea.nombre === 'string' && linea.nombre ? linea.nombre : producto.nombre;
      const nombreDistinto = typeof linea.nombre === 'string' && linea.nombre !== '' && linea.nombre !== producto.nombre;
      if (producto.activo === false || nombreDistinto) {
        avisos.push(`Quitamos ${nombreLinea}: ya no está en la carta.`);
        continue;
      }
    }
    if (producto.agotado) {
      avisos.push(`Quitamos ${producto.nombre}: está agotado.`);
      continue;
    }
    const lineaNueva = { ...linea };
    let cambio = false;
    // Si la variante ya no existe, la quitamos
    if (Array.isArray(producto.variantes) && producto.variantes.length > 0 && lineaNueva.varianteId) {
      const varianteExiste = producto.variantes.some((v) => v.id === lineaNueva.varianteId);
      if (!varianteExiste) {
        delete lineaNueva.varianteId;
        avisos.push(`Quitamos la variante de ${producto.nombre}: ya no existe.`);
        cambio = true;
      }
    }
    // Filtrar opciones inexistentes
    const opciones = {};
    for (const [opcionId, cantidad] of Object.entries(lineaNueva.opciones ?? {})) {
      const encontrada = buscarOpcion(carta, producto, opcionId);
      if (!encontrada) {
        avisos.push(`Un extra de ${producto.nombre} ya no está disponible y no se cobra.`);
        cambio = true;
        continue;
      }
      opciones[opcionId] = cantidad;
    }
    lineaNueva.opciones = opciones;
    // Verificar grupos obligatorios: si alguno queda sin elección, quitamos la línea
    for (const grupoId of producto.grupos ?? []) {
      const grupo = (carta.grupos ?? []).find((g) => g.id === grupoId);
      if (!grupo?.obligatorio) continue;
      const tieneEleccion = grupo.opciones.some((o) => (opciones[o.id] ?? 0) > 0);
      if (!tieneEleccion) {
        avisos.push(`Quitamos ${producto.nombre}: hay que volver a elegir ${grupo.titulo.toLowerCase()}.`);
        lineaNueva._quitar = true;
        break;
      }
    }
    if (lineaNueva._quitar) {
      delete lineaNueva._quitar;
      continue;
    }
    delete lineaNueva._quitar;
    // Recalcular clave si hubo cambios
    if (cambio) {
      lineaNueva.clave = calcularClave(lineaNueva);
    }
    // Aviso de precio: se compara el precio visto de una unidad con el actual.
    const precioUnidad = precioLinea({ ...lineaNueva, cantidad: 1 }, carta);
    if (typeof lineaNueva.precioVisto === 'number') {
      if (lineaNueva.precioVisto !== precioUnidad) {
        // Si se quitó un extra, ese aviso ya explica el precio nuevo.
        if (!cambio) avisos.push(`Cambió el precio de ${producto.nombre}: ahora Bs ${precioUnidad}.`);
        lineaNueva.precioVisto = precioUnidad;
      }
    } else {
      lineaNueva.precioVisto = precioUnidad;
    }
    lineasRevisadas.push(lineaNueva);
  }
  // Juntar líneas que quedaron con la misma clave
  const proximo = clonar(pedido);
  proximo.lineas = [];
  for (const linea of lineasRevisadas) {
    const indice = proximo.lineas.findIndex((l) => l.clave === linea.clave);
    if (indice >= 0) {
      proximo.lineas[indice].cantidad += linea.cantidad;
    } else {
      proximo.lineas.push(linea);
    }
  }
  return { pedido: proximo, avisos };
}

export function guardar(pedido) {
  copiaMemoria = clonar(pedido);
  try {
    localStorage.setItem(CLAVE_STORAGE, JSON.stringify(pedido));
    ultimoGuardarFalló = false;
  } catch {
    // Storage bloqueado: la copia en memoria permite leer el pedido igual.
    ultimoGuardarFalló = true;
  }
}

export function leer(ms = Date.now()) {
  let crudo = null;
  let bloqueado = false;
  try {
    crudo = localStorage.getItem(CLAVE_STORAGE);
  } catch {
    bloqueado = true;
  }
  let origen = null;
  if ((bloqueado || ultimoGuardarFalló) && copiaMemoria) {
    // Storage bloqueado o último guardado fallido: manda la copia en memoria,
    // aunque en localStorage haya algo viejo.
    origen = clonar(copiaMemoria);
  } else if (!bloqueado && crudo != null) {
    try {
      const parseado = JSON.parse(crudo);
      if (parseado && typeof parseado === 'object') origen = parseado;
    } catch {
      // JSON corrupto: se descarta y se devuelve pedido vacío.
      return pedidoVacio();
    }
  }
  if (!origen) return pedidoVacio();
  // Completar campos faltantes con los valores de pedidoVacio()
  const saneado = { ...pedidoVacio(), ...origen };
  // Filtrar líneas inválidas; si no queda ninguna, se conservan los datos del cliente
  if (!Array.isArray(saneado.lineas)) {
    saneado.lineas = [];
  } else {
    saneado.lineas = saneado.lineas.filter((l) => {
      if (!l || typeof l !== 'object') return false;
      if (typeof l.productoId !== 'string') return false;
      if (!Number.isInteger(l.cantidad) || l.cantidad <= 0) return false;
      return true;
    });
    for (const linea of saneado.lineas) {
      if (typeof linea.clave !== 'string' || linea.clave === '') {
        linea.clave = calcularClave(linea);
      }
    }
  }
  // Pedido enviado hace más de 3 horas: se reinicia conservando al cliente.
  // Un enviadoEn que no sea número se ignora.
  if (typeof saneado.enviadoEn === 'number' && ms - saneado.enviadoEn > TRES_HORAS_MS) {
    return empezarNuevo(saneado);
  }
  return saneado;
}

export function sumarAlPedido(linea, origen = null) {
  const pedido = agregar(leer(), linea);
  guardar(pedido);
  document.dispatchEvent(new CustomEvent('pedido:cambio', { detail: { pedido } }));
  document.dispatchEvent(new CustomEvent('producto:agregado', {
    detail: { productoId: linea.productoId, origen },
  }));
  return pedido;
}
