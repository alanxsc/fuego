import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const SALAS = ['burgers', 'chkn', 'ovrs', 'bebidas'];
const TIPOS = ['cantidad', 'varias', 'una'];
const DIAS = ['lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado', 'domingo'];
const NUMERO_DEL_LOCAL = '62085208';

const esTexto = (v) => typeof v === 'string' && v.trim() !== '';
const esPrecio = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const esObjeto = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const esHora = (v) => /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
const lista = (v) => (Array.isArray(v) ? v : []);

export function validarCarta(carta) {
  const errores = [];
  const exigir = (ok, texto) => { if (!ok) errores.push(texto); };
  if (!esObjeto(carta)) return ['La carta no es un objeto JSON.'];

  const { ajustes, drop, productos, grupos, archivo } = carta;

  if (!esObjeto(ajustes)) errores.push('Faltan los ajustes.');
  else {
    exigir(['propuesta', 'publicado'].includes(ajustes.modo), 'ajustes.modo debe ser "propuesta" o "publicado".');
    exigir(typeof ajustes.whatsapp === 'string', 'ajustes.whatsapp debe ser texto.');
    const digitos = String(ajustes.whatsapp ?? '').replace(/\D/g, '');
    if (digitos === '') {
      // Vacío solo es válido en propuesta; al publicar hace falta el número.
      exigir(ajustes.modo === 'propuesta', 'Para publicar falta ajustes.whatsapp.');
    } else {
      if (ajustes.modo === 'propuesta') {
        exigir(!digitos.endsWith(NUMERO_DEL_LOCAL), 'En modo propuesta, ajustes.whatsapp no puede ser el número del local.');
      }
      exigir(/^591\d{8}$/.test(digitos), 'ajustes.whatsapp debe ser 591 seguido de 8 dígitos.');
    }
    for (const campo of ['zona', 'direccion', 'mapa', 'instagram']) {
      exigir(esTexto(ajustes[campo]), `Falta ajustes.${campo}.`);
    }
    // cierra <= abre es válido: el cierre es del día siguiente (pasa la medianoche).
    const tramo = (t, donde) => exigir(
      esObjeto(t) && esHora(t.abre) && esHora(t.cierra),
      `${donde}: se esperan "abre" y "cierra" en formato HH:mm.`,
    );
    if (!esObjeto(ajustes.horario)) errores.push('Falta ajustes.horario.');
    else {
      for (const dia of DIAS) {
        if (!(dia in ajustes.horario)) errores.push(`Falta el día ${dia} en el horario.`);
        else if (ajustes.horario[dia] !== null) tramo(ajustes.horario[dia], `Horario de ${dia}`);
      }
    }
    exigir(Array.isArray(ajustes.especiales), 'ajustes.especiales debe ser una lista.');
    for (const e of lista(ajustes.especiales)) {
      exigir(/^\d{4}-\d{2}-\d{2}$/.test(e?.fecha), 'Un horario especial no tiene fecha YYYY-MM-DD.');
      if (e?.cerrado !== true) tramo(e, `Especial ${e?.fecha}`);
    }
  }

  const idsGrupo = new Set();
  const idsOpcion = new Map();
  exigir(Array.isArray(grupos), 'grupos debe ser una lista.');
  for (const g of lista(grupos)) {
    const id = g?.id;
    exigir(esTexto(id), 'Hay un grupo sin id.');
    exigir(!idsGrupo.has(id), `Grupo repetido: ${id}.`);
    idsGrupo.add(id);
    exigir(esTexto(g?.titulo), `Grupo ${id}: falta el título.`);
    exigir(TIPOS.includes(g?.tipo), `Grupo ${id}: tipo desconocido.`);
    exigir(g?.max === undefined || (Number.isInteger(g.max) && g.max > 0), `Grupo ${id}: max debe ser un entero mayor que 0.`);
    exigir(lista(g?.opciones).length > 0, `Grupo ${id}: no tiene opciones.`);
    const propias = new Set();
    for (const o of lista(g?.opciones)) {
      exigir(esTexto(o?.id), `Grupo ${id}: hay una opción sin id.`);
      exigir(!propias.has(o?.id), `Grupo ${id}: opción repetida ${o?.id}.`);
      propias.add(o?.id);
      exigir(esTexto(o?.nombre), `Opción ${o?.id}: falta el nombre.`);
      exigir(esPrecio(o?.precio), `Opción ${o?.id}: falta el precio o no es un número.`);
      // Un mismo id puede repetirse entre grupos (salsas y salsas-drop) si es la misma opción.
      const firma = `${o?.nombre}|${o?.precio}`;
      exigir(!idsOpcion.has(o?.id) || idsOpcion.get(o?.id) === firma, `Opción ${o?.id}: el id se usa para dos cosas distintas.`);
      idsOpcion.set(o?.id, firma);
    }
  }

  const producto = (p, quien) => {
    exigir(SALAS.includes(p.sala), `${quien}: sala desconocida.`);
    exigir(esPrecio(p.precio), `${quien}: falta el precio o no es un número.`);
    exigir(Array.isArray(p.ingredientes) && p.ingredientes.every(esTexto), `${quien}: ingredientes debe ser una lista de textos.`);
    exigir(Array.isArray(p.grupos), `${quien}: grupos debe ser una lista.`);
    for (const g of lista(p.grupos)) exigir(idsGrupo.has(g), `${quien}: el grupo ${g} no existe.`);
    for (const campo of ['frase', 'foto', 'animal', 'nombreMensaje']) {
      exigir(p[campo] === undefined || typeof p[campo] === 'string', `${quien}: ${campo} debe ser texto.`);
    }
    for (const campo of ['tachado', 'destacado', 'agotado']) {
      exigir(p[campo] === undefined || typeof p[campo] === 'boolean', `${quien}: ${campo} debe ser true o false.`);
    }
    if (p.variantes !== undefined) {
      exigir(lista(p.variantes).length > 0, `${quien}: variantes debe ser una lista con elementos.`);
      const ids = new Set();
      for (const v of lista(p.variantes)) {
        exigir(esTexto(v?.id) && !ids.has(v.id), `${quien}: variante sin id o repetida.`);
        ids.add(v?.id);
        exigir(esTexto(v?.nombre) && esPrecio(v?.precio), `${quien}: variante ${v?.id} sin nombre o precio.`);
      }
    }
  };

  const ids = new Set();
  exigir(Array.isArray(productos) && productos.length > 0, 'productos debe ser una lista con elementos.');
  for (const p of lista(productos)) {
    if (!esObjeto(p)) { errores.push('Hay un producto que no es un objeto.'); continue; }
    exigir(esTexto(p.id) && /^[a-z0-9-]+$/.test(p.id), `Producto con id inválido: ${p.id}.`);
    exigir(!ids.has(p.id) && p.id !== 'drop', `Producto repetido o con id reservado: ${p.id}.`);
    ids.add(p.id);
    exigir(esTexto(p.nombre), `${p.id}: falta el nombre.`);
    producto(p, p.id);
  }

  if (!esObjeto(drop)) errores.push('Falta el drop.');
  else {
    exigir(drop.id === 'drop', 'El id del drop debe ser "drop".');
    exigir(esTexto(drop.numero) && esTexto(drop.nombre), 'drop: faltan numero o nombre.');
    exigir(typeof drop.activo === 'boolean', 'drop: activo debe ser true o false.');
    for (const campo of ['edicion', 'halo']) {
      exigir(drop[campo] === undefined || typeof drop[campo] === 'string', `drop: ${campo} debe ser texto.`);
    }
    exigir(Array.isArray(drop.flechas), 'drop: flechas debe ser una lista.');
    for (const f of lista(drop.flechas)) {
      exigir(esTexto(f?.texto) && ['izquierda', 'derecha'].includes(f?.lado), 'drop: cada flecha lleva texto y lado (izquierda o derecha).');
    }
    producto(drop, 'drop');
  }

  exigir(Array.isArray(archivo), 'archivo debe ser una lista.');
  for (const a of lista(archivo)) {
    exigir(esTexto(a?.numero) && esTexto(a?.nombre) && esTexto(a?.estado), 'archivo: cada entrada lleva numero, nombre y estado.');
  }

  return errores;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const ruta = process.argv[2] ?? fileURLToPath(new URL('../datos/carta.json', import.meta.url));
  let errores;
  try {
    errores = validarCarta(JSON.parse(await readFile(ruta, 'utf8')));
  } catch (e) {
    errores = [`No se pudo leer ${ruta}: ${e.message}`];
  }
  if (errores.length) {
    console.error(errores.map((e) => `- ${e}`).join('\n'));
    process.exitCode = 1;
  } else console.log('Carta válida.');
}
