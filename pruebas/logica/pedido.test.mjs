import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';

import {
  pedidoVacio, leer, guardar, agregar, cambiarCantidad, precioLinea, total,
  cuantos, revisar, sumarAlPedido, buscarProducto, marcarEnviado, empezarNuevo,
} from '../../js/pedido.js';
import { textoPedido, enlaceWhatsApp } from '../../js/mensaje.js';

// Node < 19 no trae CustomEvent global; en el navegador existe.
if (typeof globalThis.CustomEvent === 'undefined') {
  globalThis.CustomEvent = class CustomEvent extends Event {
    constructor(type, init = {}) {
      super(type);
      this.detail = init.detail;
    }
  };
}

// Mini carta propia con los ids reales del brief; datos/carta.json la escribe T1.
const carta = {
  ajustes: { whatsapp: '', modo: 'propuesta' },
  drop: {
    id: 'drop',
    numero: '059',
    nombre: 'Xmas-Confesión',
    precio: 65,
    grupos: ['papas', 'salsas-drop', 'extras'],
  },
  productos: [
    { id: 'confesion', nombre: 'Confesión', precio: 65, grupos: ['papas', 'salsas', 'extras'] },
    {
      id: 'samo',
      nombre: 'Samo',
      precio: 43,
      grupos: ['papas', 'salsas', 'extras'],
      variantes: [
        { id: 'simple', nombre: 'Simple', precio: 43 },
        { id: 'doble', nombre: 'Doble', precio: 50 },
      ],
    },
    { id: 'tenders', nombre: 'Tenders', precio: 40, grupos: ['salsa-eleccion'] },
  ],
  grupos: [
    {
      id: 'papas',
      titulo: 'Papas',
      tipo: 'una',
      opciones: [
        { id: 'papas-normales', nombre: 'Papas normales', precio: 0, porDefecto: true },
        { id: 'papas-yellow-sub', nombre: "OVR'S Yellow Sub", precio: 22, mensaje: "Papas a OVR'S Yellow Sub" },
        { id: 'papas-pulled-pork', nombre: "OVR'S Pulled Pork", precio: 22, mensaje: "Papas a OVR'S Pulled Pork" },
        { id: 'papas-confesion', nombre: "OVR'S Confesión", precio: 22, mensaje: "Papas a OVR'S Confesión" },
        { id: 'papas-crwns', nombre: "Cambiar papas por CRWN'S", precio: 20, mensaje: "Papas por CRWN'S" },
      ],
    },
    {
      id: 'salsas',
      titulo: 'Salsas',
      tipo: 'varias',
      max: 2,
      opciones: [
        { id: 'salsa-emmy', nombre: 'Emmy', precio: 0 },
        { id: 'salsa-fuego', nombre: 'Fuego', precio: 0 },
        { id: 'salsa-mayochimi', nombre: 'Mayochimi', precio: 0 },
      ],
    },
    {
      id: 'salsas-drop',
      titulo: 'Salsas',
      tipo: 'varias',
      opciones: [
        { id: 'salsa-emmy', nombre: 'Emmy', precio: 0 },
        { id: 'salsa-fuego', nombre: 'Fuego', precio: 0 },
        { id: 'salsa-mayochimi', nombre: 'Mayochimi', precio: 0 },
      ],
    },
    {
      id: 'extras',
      titulo: 'Extras',
      tipo: 'cantidad',
      opciones: [
        { id: 'extra-carne', nombre: 'Carne', precio: 14, mensaje: 'Carne extra' },
        { id: 'extra-tocino', nombre: 'Tocino', precio: 10, mensaje: 'Tocino extra' },
        { id: 'extra-cebollita-crispy', nombre: 'Cebollita crispy', precio: 8, mensaje: 'Cebollita crispy extra' },
        { id: 'extra-queso', nombre: 'Queso', precio: 8, mensaje: 'Queso extra' },
      ],
    },
    {
      id: 'salsa-eleccion',
      titulo: 'Salsa a elección',
      tipo: 'una',
      obligatorio: true,
      opciones: [
        { id: 'salsa-teriyaki', nombre: 'Teriyaki', precio: 0 },
        { id: 'salsa-buffalo', nombre: 'Buffalo', precio: 0 },
        { id: 'salsa-honey-mustard', nombre: 'Honey Mustard', precio: 0 },
        { id: 'salsa-bbq', nombre: 'BBQ', precio: 0 },
      ],
    },
  ],
};

function storageEnMemoria() {
  const mapa = new Map();
  return {
    getItem: (k) => (mapa.has(k) ? mapa.get(k) : null),
    setItem: (k, v) => mapa.set(k, String(v)),
    removeItem: (k) => mapa.delete(k),
  };
}

// El módulo guarda estado entre pruebas (copia en memoria y último fallo de
// guardado): cada prueba parte con storage limpio y un guardado exitoso.
beforeEach(() => {
  globalThis.localStorage = storageEnMemoria();
  guardar(pedidoVacio());
});

// Pedido del ejemplo del brief: drop + Confesión con tocino, Yellow Sub, salsas y nota.
function pedidoEjemplo() {
  let pedido = {
    ...pedidoVacio(),
    entrega: 'delivery',
    pago: 'qr',
    nombre: 'Alan',
    direccion: 'Av. Busch 123',
  };
  pedido = agregar(pedido, { productoId: 'drop', opciones: {}, nota: '', cantidad: 1 });
  pedido = agregar(pedido, {
    productoId: 'confesion',
    opciones: { 'extra-tocino': 1, 'papas-yellow-sub': 1, 'salsa-emmy': 1, 'salsa-mayochimi': 1 },
    nota: 'sin cebolla',
    cantidad: 1,
  });
  return pedido;
}

test('buscarProducto encuentra el drop y los productos', () => {
  assert.equal(buscarProducto(carta, 'drop').nombre, 'Xmas-Confesión');
  assert.equal(buscarProducto(carta, 'samo').nombre, 'Samo');
  assert.equal(buscarProducto(carta, 'fantasma'), undefined);
});

test('Samo sin variante vale 43 y con doble vale 50', () => {
  const simple = { productoId: 'samo', opciones: {}, nota: '', cantidad: 1 };
  assert.equal(precioLinea(simple, carta), 43);
  assert.equal(precioLinea({ ...simple, varianteId: 'simple' }, carta), 43);
  assert.equal(precioLinea({ ...simple, varianteId: 'doble' }, carta), 50);
});

test('Confesión con tocino y Yellow Sub vale 97; con el drop el total es 162', () => {
  const pedido = pedidoEjemplo();
  const linea = pedido.lineas.find((l) => l.productoId === 'confesion');
  assert.equal(precioLinea(linea, carta), 97);
  assert.equal(total(pedido, carta), 162);
});

test('agregar junta líneas idénticas y separa las que cambian la nota, sin mutar el original', () => {
  const vacio = pedidoVacio();
  let pedido = agregar(vacio, { productoId: 'samo', varianteId: 'doble', opciones: {}, nota: '', cantidad: 1 });
  pedido = agregar(pedido, { productoId: 'samo', varianteId: 'doble', opciones: {}, nota: '', cantidad: 2 });
  assert.equal(pedido.lineas.length, 1);
  assert.equal(pedido.lineas[0].cantidad, 3);
  assert.equal(vacio.lineas.length, 0);
  pedido = agregar(pedido, { productoId: 'samo', varianteId: 'doble', opciones: {}, nota: 'sin cebolla', cantidad: 1 });
  assert.equal(pedido.lineas.length, 2);
  // Las opciones también se ordenan para la clave: mismo contenido, distinto orden, misma línea.
  let conExtras = agregar(pedidoVacio(), {
    productoId: 'confesion', opciones: { 'extra-tocino': 1, 'extra-queso': 1 }, nota: '', cantidad: 1,
  });
  conExtras = agregar(conExtras, {
    productoId: 'confesion', opciones: { 'extra-queso': 1, 'extra-tocino': 1 }, nota: '', cantidad: 1,
  });
  assert.equal(conExtras.lineas.length, 1);
  assert.equal(conExtras.lineas[0].cantidad, 2);
});

test('cambiarCantidad a 0 quita la línea y a otro número la actualiza', () => {
  const pedido = agregar(pedidoVacio(), { productoId: 'samo', opciones: {}, nota: '', cantidad: 1 });
  const clave = pedido.lineas[0].clave;
  const cambiada = cambiarCantidad(pedido, clave, 3);
  assert.equal(cambiada.lineas[0].cantidad, 3);
  assert.equal(pedido.lineas[0].cantidad, 1);
  const quitada = cambiarCantidad(pedido, clave, 0);
  assert.equal(quitada.lineas.length, 0);
  assert.equal(pedido.lineas.length, 1);
});

test('cuantos suma las cantidades de todas las líneas', () => {
  let pedido = agregar(pedidoVacio(), { productoId: 'samo', opciones: {}, nota: '', cantidad: 2 });
  pedido = agregar(pedido, { productoId: 'tenders', opciones: { 'salsa-bbq': 1 }, nota: '', cantidad: 3 });
  assert.equal(cuantos(pedido), 5);
});

test('textoPedido produce exactamente el mensaje de WhatsApp del brief', () => {
  const esperado = `Hola FUEGO 🔥 Quiero pedir:

1 × DROP 059 Xmas-Confesión — 65
1 × Confesión — 97
   + Tocino extra (10)
   + Papas a OVR'S Yellow Sub (22)
   Salsas: Emmy, Mayochimi
   Nota: sin cebolla

TOTAL: Bs 162 (sin delivery)
Entrega: Delivery — Av. Busch 123
Pago: QR contra entrega
Nombre: Alan`;
  assert.equal(textoPedido(pedidoEjemplo(), carta), esperado);
});

test('recojo y local no muestran dirección ni "(sin delivery)"; pago efectivo se escribe Efectivo', () => {
  const base = pedidoEjemplo();
  const recojo = textoPedido({ ...base, entrega: 'recojo' }, carta);
  assert.ok(recojo.includes('Entrega: Recojo en el local'));
  assert.ok(!recojo.includes('(sin delivery)'));
  assert.ok(!recojo.includes('Av. Busch'));
  assert.ok(recojo.includes('TOTAL: Bs 162\n'));
  const local = textoPedido({ ...base, entrega: 'local', pago: 'efectivo' }, carta);
  assert.ok(local.includes('Entrega: En el local'));
  assert.ok(local.includes('Pago: Efectivo'));
  assert.ok(!local.includes('(sin delivery)'));
});

test('la variante va entre paréntesis y los extras de a dos llevan "N ×"', () => {
  const pedido = agregar(pedidoVacio(), {
    productoId: 'samo', varianteId: 'doble', opciones: { 'extra-tocino': 2 }, nota: '', cantidad: 1,
  });
  const texto = textoPedido(pedido, carta);
  assert.ok(texto.includes('1 × Samo (Doble) — 70'));
  assert.ok(texto.includes('   + 2 × Tocino extra (20)'));
  // papas-normales es porDefecto: no se escribe en el mensaje.
  const conDefecto = agregar(pedidoVacio(), {
    productoId: 'confesion', opciones: { 'papas-normales': 1 }, nota: '', cantidad: 1,
  });
  assert.ok(!textoPedido(conDefecto, carta).includes('+ Papas normales'));
});

test('enlaceWhatsApp conserva nota con &, #, salto de línea y emoji ida y vuelta', () => {
  let pedido = agregar(pedidoVacio(), {
    productoId: 'confesion', opciones: {}, nota: 'sin cebolla & sin picante #urgente\nllamame 📞', cantidad: 1,
  });
  pedido = { ...pedido, nombre: 'Alan' };
  const texto = textoPedido(pedido, carta);
  assert.ok(texto.includes('   Nota: sin cebolla & sin picante #urgente\n   llamame 📞'));
  const url = enlaceWhatsApp(texto, '59171234567');
  const prefijo = 'https://wa.me/59171234567?text=';
  assert.ok(url.startsWith(prefijo));
  assert.equal(decodeURIComponent(url.slice(prefijo.length)), texto);
});

test('revisar quita producto inexistente y agotado y avisa sin mostrar ids', () => {
  let pedido = agregar(pedidoVacio(), { productoId: 'fantasma', opciones: {}, nota: '', cantidad: 1 });
  pedido = agregar(pedido, { productoId: 'samo', opciones: {}, nota: '', cantidad: 1 });
  const agotada = {
    ...carta,
    productos: carta.productos.map((p) => (p.id === 'samo' ? { ...p, agotado: true } : p)),
  };
  const { pedido: revisado, avisos } = revisar(pedido, agotada);
  assert.equal(revisado.lineas.length, 0);
  assert.ok(avisos.some((a) => a.includes('Quitamos un producto que ya no está en la carta.')));
  assert.ok(!avisos.some((a) => a.includes('fantasma')));
  assert.ok(avisos.some((a) => a.includes('Samo')));
  // El pedido original no se modifica.
  assert.equal(pedido.lineas.length, 2);
});

test('revisar no cobra una opción inexistente y avisa sin mostrar id de la opción', () => {
  const pedido = agregar(pedidoVacio(), {
    productoId: 'confesion', opciones: { 'extra-inexistente': 2 }, nota: '', cantidad: 1,
  });
  const { pedido: revisado, avisos } = revisar(pedido, carta);
  assert.equal(revisado.lineas.length, 1);
  assert.equal(revisado.lineas[0].opciones['extra-inexistente'], undefined);
  assert.ok(avisos.some((a) => a.includes('Un extra de Confesión ya no está disponible y no se cobra.')));
  assert.ok(!avisos.some((a) => a.includes('extra-inexistente')));
  assert.equal(total(revisado, carta), 65);
});

test('revisar: línea con nombre usa ese nombre en el aviso cuando el producto no existe', () => {
  let pedido = agregar(pedidoVacio(), {
    productoId: 'fantasma', nombre: 'Mi Custom Burguer', opciones: {}, nota: '', cantidad: 1,
  });
  const { avisos } = revisar(pedido, carta);
  assert.ok(avisos.some((a) => a.includes('Mi Custom Burguer')));
  assert.ok(!avisos.some((a) => a.includes('fantasma')));
});

test('agregar: el nombre de la línea no entra en la clave', () => {
  let pedido = agregar(pedidoVacio(), {
    productoId: 'samo', nombre: 'Nombre A', opciones: {}, nota: '', cantidad: 1,
  });
  pedido = agregar(pedido, {
    productoId: 'samo', nombre: 'Nombre B', opciones: {}, nota: '', cantidad: 1,
  });
  // Deben juntarse porque el nombre no afecta la clave
  assert.equal(pedido.lineas.length, 1);
  assert.equal(pedido.lineas[0].cantidad, 2);
  // Se conserva el nombre de la primera línea
  assert.equal(pedido.lineas[0].nombre, 'Nombre A');
});

test('leer con JSON roto en storage devuelve un pedido vacío sin lanzar', () => {
  globalThis.localStorage = { getItem: () => '{esto no es json', setItem: () => {} };
  assert.deepEqual(leer(), pedidoVacio());
});

test('guardar y leer con storage sano hacen ida y vuelta', () => {
  globalThis.localStorage = storageEnMemoria();
  const pedido = agregar(pedidoVacio(), { productoId: 'samo', opciones: {}, nota: '', cantidad: 2 });
  guardar(pedido);
  assert.deepEqual(leer(), pedido);
});

test('con localStorage que lanza error, guardar y leer devuelven la copia en memoria', () => {
  globalThis.localStorage = {
    getItem() { throw new Error('storage bloqueado'); },
    setItem() { throw new Error('storage bloqueado'); },
  };
  const pedido = agregar(pedidoVacio(), { productoId: 'tenders', opciones: { 'salsa-bbq': 1 }, nota: '', cantidad: 1 });
  guardar(pedido);
  assert.deepEqual(leer(), pedido);
});

test('precioLinea: extras son por unidad, se multiplican por cantidad', () => {
  // 2 × Confesión con 1 tocino: (65+10)*2 = 150
  const linea = {
    productoId: 'confesion',
    opciones: { 'extra-tocino': 1 },
    nota: '',
    cantidad: 2,
  };
  assert.equal(precioLinea(linea, carta), 150);
});

test('mensaje: cuando cantidad > 1, el detalle con costo indica por burger o por unidad', () => {
  const pedido = agregar(pedidoVacio(), {
    productoId: 'confesion',
    opciones: { 'extra-tocino': 1 },
    nota: '',
    cantidad: 2,
  });
  const texto = textoPedido(pedido, carta);
  // Confesión no tiene sala en esta carta de prueba: cae en "por unidad".
  assert.ok(texto.includes('   + Tocino extra (10 por unidad)'));
  assert.ok(texto.includes('2 × Confesión — 150'));
});

test('modo privado: setItem lanza error pero getItem devuelve null, leer() usa copia en memoria', () => {
  globalThis.localStorage = {
    getItem: () => null,
    setItem() { throw new Error('storage bloqueado'); },
  };
  const pedido = agregar(pedidoVacio(), { productoId: 'samo', opciones: {}, nota: '', cantidad: 1 });
  guardar(pedido);
  assert.deepEqual(leer(), pedido);
});

test('leer sana lo guardado: completa campos, descarta líneas inválidas y cantidades inválidas', () => {
  globalThis.localStorage = {
    getItem: () => JSON.stringify({ lineas: [null, { productoId: 'samo', cantidad: -2 }, { productoId: 123, cantidad: 1 }, { productoId: 'samo', cantidad: 1.5 }, { productoId: 'samo', cantidad: 2 }] }),
    setItem: () => {},
  };
  const resultado = leer();
  assert.equal(resultado.lineas.length, 1);
  assert.equal(resultado.lineas[0].productoId, 'samo');
  assert.equal(resultado.lineas[0].cantidad, 2);
  // Campos faltantes se completan con pedidoVacio()
  assert.equal(resultado.entrega, 'delivery');
  assert.equal(resultado.pago, 'efectivo');
  assert.equal(resultado.nombre, '');
  assert.equal(resultado.direccion, '');
});

test('leer con guardado totalmente inválido devuelve pedido vacío sin lanzar', () => {
  globalThis.localStorage = {
    getItem: () => JSON.stringify({ lineas: [null, { productoId: 'samo', cantidad: -2 }] }),
    setItem: () => {},
  };
  assert.deepEqual(leer(), pedidoVacio());
});

test('revisar: varianteId inexistente se quita y avisa con el nombre del producto', () => {
  const pedido = agregar(pedidoVacio(), {
    productoId: 'samo', varianteId: 'variante-que-no-existe', opciones: {}, nota: '', cantidad: 1,
  });
  const { pedido: revisado, avisos } = revisar(pedido, carta);
  assert.equal(revisado.lineas.length, 1);
  assert.equal(revisado.lineas[0].varianteId, undefined);
  assert.ok(avisos.some((a) => a.includes('Samo')));
});

test('revisar: si un grupo obligatorio queda sin elección, quita la línea y avisa', () => {
  // Tenders tiene grupo obligatorio 'salsa-eleccion'
  const pedido = agregar(pedidoVacio(), {
    productoId: 'tenders', opciones: { 'salsa-inexistente': 1 }, nota: '', cantidad: 1,
  });
  const { pedido: revisado, avisos } = revisar(pedido, carta);
  assert.equal(revisado.lineas.length, 0);
  assert.ok(avisos.some((a) => a.includes('Tenders') && a.includes('salsa a elección')));
});

test('revisar: después de cambiar líneas, recalcula clave y junta las iguales', () => {
  // Dos líneas del mismo producto con opciones que se van a quitar, terminan iguales
  let pedido = agregar(pedidoVacio(), {
    productoId: 'confesion', opciones: { 'extra-inexistente-1': 1 }, nota: '', cantidad: 1,
  });
  pedido = agregar(pedido, {
    productoId: 'confesion', opciones: { 'extra-inexistente-2': 1 }, nota: '', cantidad: 1,
  });
  const { pedido: revisado } = revisar(pedido, carta);
  assert.equal(revisado.lineas.length, 1);
  assert.equal(revisado.lineas[0].cantidad, 2);
});

test('mensaje: usa nombreMensaje ?? nombre del producto', () => {
  const cartaConNombreMensaje = {
    ...carta,
    productos: carta.productos.map((p) =>
      p.id === 'samo' ? { ...p, nombreMensaje: 'CHKN Classic' } : p
    ),
  };
  const pedido = agregar(pedidoVacio(), {
    productoId: 'samo', opciones: {}, nota: '', cantidad: 1,
  });
  const texto = textoPedido(pedido, cartaConNombreMensaje);
  assert.ok(texto.includes('1 × CHKN Classic — 43'));
  assert.ok(!texto.includes('1 × Samo — 43'));
});

test('enlaceWhatsApp quita del número todo lo que no sea dígito', () => {
  const url = enlaceWhatsApp('Hola', '+591 71234567');
  assert.ok(url.startsWith('https://wa.me/59171234567?text='));
  const url2 = enlaceWhatsApp('Hola', '(591) 712-34567');
  assert.ok(url2.startsWith('https://wa.me/59171234567?text='));
});

test('sumarAlPedido emite pedido:cambio y después producto:agregado', () => {
  const eventos = [];
  globalThis.document = new EventTarget();
  document.addEventListener('pedido:cambio', (e) => eventos.push({ tipo: 'pedido:cambio', detail: e.detail }));
  document.addEventListener('producto:agregado', (e) => eventos.push({ tipo: 'producto:agregado', detail: e.detail }));
  globalThis.localStorage = storageEnMemoria();
  const origen = { fake: 'elemento-origen' };
  const pedido = sumarAlPedido({ productoId: 'samo', opciones: {}, nota: '', cantidad: 1 }, origen);
  assert.deepEqual(eventos.map((e) => e.tipo), ['pedido:cambio', 'producto:agregado']);
  assert.deepEqual(eventos[0].detail, { pedido });
  assert.equal(eventos[1].detail.productoId, 'samo');
  assert.equal(eventos[1].detail.origen, origen);
  assert.equal(pedido.lineas.length, 1);
  assert.deepEqual(leer(), pedido);
});

test('leer: si no quedan líneas válidas se conservan los datos del cliente', () => {
  globalThis.localStorage = {
    getItem: () => JSON.stringify({
      lineas: [null, { productoId: 'samo', cantidad: -2 }],
      nombre: 'Alan', direccion: 'Av. Busch 123', entrega: 'recojo', pago: 'qr',
    }),
    setItem: () => {},
  };
  const resultado = leer();
  assert.deepEqual(resultado.lineas, []);
  assert.equal(resultado.nombre, 'Alan');
  assert.equal(resultado.direccion, 'Av. Busch 123');
  assert.equal(resultado.entrega, 'recojo');
  assert.equal(resultado.pago, 'qr');
});

test('marcarEnviado devuelve una copia con enviadoEn y no muta el original', () => {
  const pedido = agregar(pedidoVacio(), { productoId: 'samo', opciones: {}, nota: '', cantidad: 1 });
  const enviado = marcarEnviado(pedido, 1000);
  assert.equal(enviado.enviadoEn, 1000);
  assert.equal(enviado.lineas.length, 1);
  assert.equal(pedido.enviadoEn, undefined);
});

test('empezarNuevo quita líneas, nota y enviadoEn, y conserva los datos del cliente', () => {
  const pedido = {
    ...agregar(pedidoVacio(), { productoId: 'samo', opciones: {}, nota: 'sin cebolla', cantidad: 1 }),
    nombre: 'Alan', direccion: 'Av. Busch 123', entrega: 'recojo', pago: 'qr',
    nota: 'para el repartidor', enviadoEn: 5000,
  };
  const nuevo = empezarNuevo(pedido);
  assert.deepEqual(nuevo.lineas, []);
  assert.equal(nuevo.nota, undefined);
  assert.equal(nuevo.enviadoEn, undefined);
  assert.equal(nuevo.nombre, 'Alan');
  assert.equal(nuevo.direccion, 'Av. Busch 123');
  assert.equal(nuevo.entrega, 'recojo');
  assert.equal(nuevo.pago, 'qr');
  // El original no se modifica.
  assert.equal(pedido.lineas.length, 1);
  assert.equal(pedido.enviadoEn, 5000);
});

test('leer(ms): un pedido enviado hace más de 3 horas vuelve a empezar; con menos sigue igual', () => {
  const HORA = 60 * 60 * 1000;
  const base = {
    ...agregar(pedidoVacio(), { productoId: 'samo', opciones: {}, nota: '', cantidad: 1 }),
    nombre: 'Alan',
  };
  globalThis.localStorage = storageEnMemoria();
  guardar({ ...base, enviadoEn: 1000 });
  const viejo = leer(1000 + 3 * HORA + 1);
  assert.deepEqual(viejo.lineas, []);
  assert.equal(viejo.nombre, 'Alan');
  assert.equal(viejo.enviadoEn, undefined);
  const fresco = leer(1000 + 3 * HORA);
  assert.equal(fresco.lineas.length, 1);
  assert.equal(fresco.enviadoEn, 1000);
  // Un enviadoEn que no es número se ignora.
  guardar({ ...base, enviadoEn: 'ayer' });
  const ignorado = leer(1000 + 10 * HORA);
  assert.equal(ignorado.lineas.length, 1);
});

test('revisar: quita la línea del drop si el drop está inactivo', () => {
  const cartaInactiva = { ...carta, drop: { ...carta.drop, activo: false } };
  const pedido = agregar(pedidoVacio(), {
    productoId: 'drop', nombre: 'Xmas-Confesión', opciones: {}, nota: '', cantidad: 1,
  });
  const { pedido: revisado, avisos } = revisar(pedido, cartaInactiva);
  assert.equal(revisado.lineas.length, 0);
  assert.ok(avisos.includes('Quitamos Xmas-Confesión: ya no está en la carta.'));
});

test('revisar: quita la línea del drop si su nombre no es el del drop actual', () => {
  const pedido = agregar(pedidoVacio(), {
    productoId: 'drop', nombre: 'Drop Viejo 058', opciones: {}, nota: '', cantidad: 1,
  });
  const { pedido: revisado, avisos } = revisar(pedido, carta);
  assert.equal(revisado.lineas.length, 0);
  assert.ok(avisos.includes('Quitamos Drop Viejo 058: ya no está en la carta.'));
});

test('revisar: conserva el drop activo con su nombre; los demás productos no comparan nombre', () => {
  const pedido = agregar(pedidoVacio(), {
    productoId: 'drop', nombre: 'Xmas-Confesión', opciones: {}, nota: '', cantidad: 1,
  });
  const { pedido: revisado, avisos } = revisar(pedido, carta);
  assert.equal(revisado.lineas.length, 1);
  assert.deepEqual(avisos, []);
  const samo = agregar(pedidoVacio(), {
    productoId: 'samo', nombre: 'Nombre Distinto', opciones: {}, nota: '', cantidad: 1,
  });
  const { pedido: revisadoSamo } = revisar(samo, carta);
  assert.equal(revisadoSamo.lineas.length, 1);
});

test('leer: si el último guardado falló, manda la copia en memoria aunque haya datos viejos', () => {
  globalThis.localStorage = storageEnMemoria();
  guardar(agregar(pedidoVacio(), { productoId: 'samo', opciones: {}, nota: '', cantidad: 1 }));
  // Desde acá el storage tiene datos viejos y los guardados fallan.
  globalThis.localStorage = {
    getItem: () => JSON.stringify(agregar(pedidoVacio(), { productoId: 'tenders', opciones: {}, nota: '', cantidad: 5 })),
    setItem() { throw new Error('storage bloqueado'); },
  };
  const fresco = agregar(pedidoVacio(), { productoId: 'confesion', opciones: {}, nota: '', cantidad: 3 });
  guardar(fresco);
  assert.deepEqual(leer(), fresco);
});

test('leer: a las líneas sin clave se les calcula la clave', () => {
  globalThis.localStorage = {
    getItem: () => JSON.stringify({
      lineas: [{ productoId: 'samo', cantidad: 2, opciones: { 'extra-tocino': 1 }, nota: '' }],
    }),
    setItem: () => {},
  };
  const resultado = leer();
  assert.equal(resultado.lineas.length, 1);
  const esperada = agregar(pedidoVacio(), {
    productoId: 'samo', cantidad: 2, opciones: { 'extra-tocino': 1 }, nota: '',
  });
  assert.equal(resultado.lineas[0].clave, esperada.lineas[0].clave);
});

test('agregar conserva precioVisto si la línea nueva lo trae', () => {
  const pedido = agregar(pedidoVacio(), {
    productoId: 'samo', opciones: {}, nota: '', cantidad: 1, precioVisto: 43,
  });
  assert.equal(pedido.lineas[0].precioVisto, 43);
  // Al juntar líneas idénticas se adopta el precio visto más reciente.
  const junta = agregar(pedido, {
    productoId: 'samo', opciones: {}, nota: '', cantidad: 1, precioVisto: 50,
  });
  assert.equal(junta.lineas.length, 1);
  assert.equal(junta.lineas[0].cantidad, 2);
  assert.equal(junta.lineas[0].precioVisto, 50);
});

test('revisar: avisa y actualiza precioVisto si cambió el precio de una unidad', () => {
  const pedido = agregar(pedidoVacio(), {
    productoId: 'confesion', opciones: { 'extra-tocino': 1 }, nota: '', cantidad: 2, precioVisto: 70,
  });
  const cartaCara = {
    ...carta,
    productos: carta.productos.map((p) => (p.id === 'confesion' ? { ...p, precio: 70 } : p)),
  };
  // Una unidad actual: 70 + 10 de tocino = 80.
  const { pedido: revisado, avisos } = revisar(pedido, cartaCara);
  assert.ok(avisos.includes('Cambió el precio de Confesión: ahora Bs 80.'));
  assert.equal(revisado.lineas[0].precioVisto, 80);
  // Si el precio no cambió no hay aviso.
  const quieto = agregar(pedidoVacio(), {
    productoId: 'confesion', opciones: { 'extra-tocino': 1 }, nota: '', cantidad: 1, precioVisto: 75,
  });
  const r2 = revisar(quieto, carta);
  assert.deepEqual(r2.avisos, []);
  assert.equal(r2.pedido.lineas[0].precioVisto, 75);
});

test('revisar: si la línea no trae precioVisto, lo completa sin avisar', () => {
  const pedido = agregar(pedidoVacio(), {
    productoId: 'confesion', opciones: { 'extra-tocino': 1 }, nota: '', cantidad: 1,
  });
  const { pedido: revisado, avisos } = revisar(pedido, carta);
  // Una unidad: 65 + 10 = 75.
  assert.equal(revisado.lineas[0].precioVisto, 75);
  assert.deepEqual(avisos, []);
});

test('mensaje: extra pago con cantidad > 1 dice "por burger" en burgers/CHKN y "por unidad" en el resto', () => {
  const conSala = (sala) => ({
    ...carta,
    productos: carta.productos.map((p) => (p.id === 'confesion' ? { ...p, sala } : p)),
  });
  const pedir = (c, cantidad) => textoPedido(agregar(pedidoVacio(), {
    productoId: 'confesion', opciones: { 'extra-tocino': 2 }, nota: '', cantidad,
  }), c);
  assert.ok(pedir(conSala('burgers'), 2).includes('   + 2 × Tocino extra (20 por burger)'));
  assert.ok(pedir(conSala('chkn'), 2).includes('   + 2 × Tocino extra (20 por burger)'));
  assert.ok(pedir(conSala('ovrs'), 2).includes('   + 2 × Tocino extra (20 por unidad)'));
  assert.ok(pedir(conSala('bebidas'), 2).includes('   + 2 × Tocino extra (20 por unidad)'));
  // Con cantidad 1 no lleva sufijo.
  assert.ok(pedir(conSala('burgers'), 1).includes('   + 2 × Tocino extra (20)'));
});

test('mensaje: cada renglón de una nota multilínea lleva la misma sangría', () => {
  const pedido = agregar(pedidoVacio(), {
    productoId: 'confesion', opciones: {}, nota: 'sin cebolla\nllamame antes de llegar\ngrax', cantidad: 1,
  });
  const texto = textoPedido(pedido, carta);
  assert.ok(texto.includes('   Nota: sin cebolla\n   llamame antes de llegar\n   grax\n'));
});
