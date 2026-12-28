import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { validarCarta } from '../../herramientas/validar.mjs';

const carta = JSON.parse(await readFile(new URL('../../datos/carta.json', import.meta.url), 'utf8'));
const copia = () => structuredClone(carta);
const producto = (c, id) => c.productos.find((p) => p.id === id);

test('la carta tiene 21 productos y el drop, y es válida', () => {
  assert.equal(carta.productos.length + 1, 22);
  assert.deepEqual(validarCarta(carta), []);
});

test('Samo cuesta 43 simple y 50 doble', () => {
  const samo = producto(carta, 'samo');
  assert.equal(samo.precio, 43);
  assert.equal(samo.variantes.find((v) => v.id === 'doble').precio, 50);
});

test('las marcas de cada producto', () => {
  const marcados = (campo) => carta.productos.filter((p) => p[campo]).map((p) => p.id);
  assert.deepEqual(marcados('tachado'), ['beso']);
  assert.deepEqual(marcados('destacado'), ['confesion']);
  assert.deepEqual(marcados('agotado'), []);
  assert.deepEqual(
    Object.fromEntries(carta.productos.filter((p) => p.animal).map((p) => [p.id, p.animal])),
    { samo: 'perezoso', disfraz: 'peta', beso: 'jucumari', emmy: 'titi' },
  );
  assert.ok(carta.drop.ingredientes.includes('papas'));
});

test('en propuesta no se acepta el número del local', () => {
  const mala = copia();
  mala.ajustes.whatsapp = '59162085208';
  assert.ok(validarCarta(mala).some((e) => e.includes('whatsapp')));
});

test('horarios que cierran a las 00:00 o después son válidos', () => {
  const c = copia();
  c.ajustes.horario.viernes = { abre: '18:30', cierra: '00:00' };
  c.ajustes.horario.sabado = { abre: '20:00', cierra: '01:30' };
  c.ajustes.especiales = [{ fecha: '2027-01-02', abre: '20:00', cierra: '00:30' }];
  assert.deepEqual(validarCarta(c), []);
});

test('horario con hora inválida o sin cierra se informa', () => {
  const c = copia();
  c.ajustes.horario.martes = { abre: '18:30', cierra: '25:00' };
  assert.ok(validarCarta(c).some((e) => e.includes('Horario de martes')));
  const d = copia();
  d.ajustes.especiales = [{ fecha: '2027-01-02', abre: '20:00' }];
  assert.ok(validarCarta(d).some((e) => e.includes('Especial')));
});

test('whatsapp vacío es válido solo en modo propuesta', () => {
  assert.deepEqual(validarCarta(copia()), []); // la carta real: vacio en propuesta
  const publicado = copia();
  publicado.ajustes.modo = 'publicado';
  assert.ok(validarCarta(publicado).some((e) => e.includes('whatsapp')));
});

test('whatsapp no vacío debe ser 591 seguido de 8 dígitos', () => {
  const mala = copia();
  mala.ajustes.whatsapp = '71234567';
  assert.ok(validarCarta(mala).some((e) => e.includes('591')));
  const buena = copia();
  buena.ajustes.whatsapp = '59171234567';
  assert.deepEqual(validarCarta(buena), []);
  const publicada = copia();
  publicada.ajustes.modo = 'publicado';
  publicada.ajustes.whatsapp = '59171234567';
  assert.deepEqual(validarCarta(publicada), []);
});

test('el número del local sigue prohibido en propuesta, con o sin 591', () => {
  const con591 = copia();
  con591.ajustes.whatsapp = '59162085208';
  assert.ok(validarCarta(con591).some((e) => e.includes('número del local')));
  const sin591 = copia();
  sin591.ajustes.whatsapp = '62085208';
  assert.ok(validarCarta(sin591).some((e) => e.includes('whatsapp')));
});

test('un precio faltante se informa con el id del producto', () => {
  const mala = copia();
  delete producto(mala, 'emmy').precio;
  assert.ok(validarCarta(mala).some((e) => e.includes('emmy')));
});

test('grupo inexistente, id repetido y datos rotos se informan sin lanzar', () => {
  const mala = copia();
  producto(mala, 'emmy').grupos.push('no-existe');
  mala.productos.push(structuredClone(producto(mala, 'samo')));
  const errores = validarCarta(mala).join('\n');
  assert.match(errores, /no-existe/);
  assert.match(errores, /samo/);
  assert.ok(validarCarta({ productos: [null], grupos: 3 }).length > 0);
});
