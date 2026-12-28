import { buscarProducto, precioLinea, total } from './pedido.js';

const SANGRIA = '   ';

function nombreLinea(producto, linea) {
  const nombreBase = producto.nombreMensaje ?? producto.nombre;
  let nombre = producto.id === 'drop'
    ? `DROP ${producto.numero} ${nombreBase}`
    : nombreBase;
  const variante = (producto.variantes ?? []).find((v) => v.id === linea.varianteId);
  if (variante) nombre += ` (${variante.nombre})`;
  return nombre;
}

// Orden de detalles: extras, papas, grupos de elección y nota al final.
function detalles(linea, producto, carta) {
  const ids = producto.grupos ?? [];
  const porId = (id) => (carta.grupos ?? []).find((g) => g.id === id);
  const ordenados = ['extras', 'papas', ...ids.filter((id) => id !== 'extras' && id !== 'papas')];
  // Con varias unidades, el costo del extra es por burger (burgers y CHKN)
  // o por unidad en el resto, no "c/u" (que se lee como por cada extra).
  const esBurguer = producto.sala === 'burgers' || producto.sala === 'chkn';
  const conCosto = [];
  const eleccion = [];
  for (const grupoId of ordenados) {
    if (!ids.includes(grupoId)) continue;
    const grupo = porId(grupoId);
    if (!grupo) continue;
    if (grupoId === 'extras' || grupoId === 'papas') {
      for (const opcion of grupo.opciones) {
        const cantidad = linea.opciones?.[opcion.id] ?? 0;
        if (cantidad <= 0 || opcion.porDefecto) continue;
        const prefijo = cantidad >= 2 ? `${cantidad} × ` : '';
        const texto = opcion.mensaje ?? opcion.nombre;
        let sufijoCosto = '';
        if (linea.cantidad > 1) {
          sufijoCosto = opcion.precio > 0
            ? (esBurguer ? ' por burger' : ' por unidad')
            : ' c/u';
        }
        conCosto.push(`${SANGRIA}+ ${prefijo}${texto} (${opcion.precio * cantidad}${sufijoCosto})`);
      }
    } else {
      const nombres = grupo.opciones
        .filter((opcion) => (linea.opciones?.[opcion.id] ?? 0) > 0)
        .map((opcion) => opcion.nombre);
      if (nombres.length > 0) eleccion.push(`${SANGRIA}${grupo.titulo}: ${nombres.join(', ')}`);
    }
  }
  const salida = [...conCosto, ...eleccion];
  // Cada renglón de la nota lleva la misma sangría que el primero.
  if (linea.nota) salida.push(`${SANGRIA}Nota: ${linea.nota.replace(/\r\n|\r|\n/g, `\n${SANGRIA}`)}`);
  return salida;
}

export function textoPedido(pedido, carta) {
  const partes = ['Hola FUEGO 🔥 Quiero pedir:', ''];
  for (const linea of pedido.lineas) {
    const producto = buscarProducto(carta, linea.productoId);
    if (!producto) continue;
    partes.push(`${linea.cantidad} × ${nombreLinea(producto, linea)} — ${precioLinea(linea, carta)}`);
    partes.push(...detalles(linea, producto, carta));
  }
  partes.push('');
  const sinDelivery = pedido.entrega === 'delivery' ? ' (sin delivery)' : '';
  partes.push(`TOTAL: Bs ${total(pedido, carta)}${sinDelivery}`);
  if (pedido.entrega === 'recojo') {
    partes.push('Entrega: Recojo en el local');
  } else if (pedido.entrega === 'local') {
    partes.push('Entrega: En el local');
  } else {
    partes.push(pedido.direccion ? `Entrega: Delivery — ${pedido.direccion}` : 'Entrega: Delivery');
  }
  partes.push(`Pago: ${pedido.pago === 'qr' ? 'QR contra entrega' : 'Efectivo'}`);
  partes.push(`Nombre: ${pedido.nombre}`);
  return partes.join('\n');
}

export function enlaceWhatsApp(texto, numero) {
  const numeroLimpio = numero.replace(/\D/g, '');
  return `https://wa.me/${numeroLimpio}?text=${encodeURIComponent(texto)}`;
}
