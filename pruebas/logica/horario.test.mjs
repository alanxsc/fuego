import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { estadoLocal, ahora } from '../../js/horario.js';

function ajustesBase(extra = {}) {
  return {
    modo: 'propuesta',
    zona: 'America/La_Paz',
    horario: {
      martes: { abre: '18:30', cierra: '23:00' },
      miercoles: { abre: '18:30', cierra: '23:00' },
      jueves: { abre: '18:30', cierra: '23:00' },
      viernes: { abre: '18:30', cierra: '23:00' },
      sabado: { abre: '18:30', cierra: '23:00' },
      domingo: { abre: '18:30', cierra: '23:00' },
      lunes: null,
    },
    especiales: [],
    ...extra,
  };
}

const CASOS = [
  ['2026-12-29T23:00Z', 'Abierto hasta las 23:00', true],
  ['2026-12-30T02:35Z', 'Cerramos a las 23:00. Pedí ya', true],
  ['2026-12-30T03:00Z', 'Cerrado. Abrimos mañana a las 18:30', false],
  ['2026-12-30T18:00Z', 'Cerrado. Abrimos hoy a las 18:30', false],
  ['2027-01-04T16:00Z', 'Cerrado. Abrimos mañana a las 18:30', false],
  ['2027-01-04T03:30Z', 'Cerrado. Abrimos el martes a las 18:30', false],
];

test('las 6 del brief con la zona del dispositivo', () => {
  const ajustes = ajustesBase();
  for (const [iso, texto, abierto] of CASOS) {
    const estado = estadoLocal(new Date(iso), ajustes);
    assert.equal(estado.texto, texto, iso);
    assert.equal(estado.abierto, abierto, `abierto en ${iso}`);
  }
});

test('usa las horas de ajustes y no valores fijos', () => {
  const ajustes = ajustesBase({
    horario: {
      ...ajustesBase().horario,
      martes: { abre: '17:00', cierra: '22:00' },
    },
  });
  const estado = estadoLocal(new Date('2026-12-30T01:45Z'), ajustes);
  assert.equal(estado.abierto, true);
  assert.equal(estado.texto, 'Cerramos a las 22:00. Pedí ya');
});

test('un especial cerrado con texto propio prevalece todo el día', () => {
  const texto = 'Cerrado por Año Nuevo. Volvemos el sábado 2 a las 18:30';
  const ajustes = ajustesBase({
    especiales: [{ fecha: '2026-12-31', cerrado: true, texto }],
  });
  const temprano = estadoLocal(new Date('2026-12-31T18:00Z'), ajustes);
  const enHorario = estadoLocal(new Date('2026-12-31T23:00Z'), ajustes);
  const tarde = estadoLocal(new Date('2027-01-01T02:59Z'), ajustes);
  assert.deepEqual(temprano, { abierto: false, texto });
  assert.deepEqual(enHorario, { abierto: false, texto });
  assert.deepEqual(tarde, { abierto: false, texto });
});

test('un especial con abre y cierra reemplaza el horario de un lunes', () => {
  const ajustes = ajustesBase({
    especiales: [{ fecha: '2027-01-04', abre: '12:00', cierra: '16:00', texto: 'Horario especial' }],
  });
  const antes = estadoLocal(new Date('2027-01-04T14:00Z'), ajustes);
  const abierto = estadoLocal(new Date('2027-01-04T16:30Z'), ajustes);
  const cierre = estadoLocal(new Date('2027-01-04T20:00Z'), ajustes);
  assert.deepEqual(antes, { abierto: false, texto: 'Cerrado. Abrimos hoy a las 12:00' });
  assert.deepEqual(abierto, { abierto: true, texto: 'Abierto hasta las 16:00' });
  assert.deepEqual(cierre, { abierto: false, texto: 'Cerrado. Abrimos mañana a las 18:30' });
});

test('las mismas 6 con TZ=Asia/Tokyo en otro proceso', () => {
  const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
  const modulo = pathToFileURL(path.join(raiz, 'js', 'horario.js')).href;
  const codigo = `
    import { estadoLocal } from ${JSON.stringify(modulo)};
    const ajustes = ${JSON.stringify(ajustesBase())};
    const casos = JSON.parse(process.env.CASOS_HORARIO);
    for (const [iso, texto, abierto] of casos) {
      const estado = estadoLocal(new Date(iso), ajustes);
      if (estado.texto !== texto || estado.abierto !== abierto) {
        console.error(JSON.stringify({ iso, esperado: [texto, abierto], obtenido: estado }));
        process.exit(1);
      }
    }
  `;
  const resultado = spawnSync(process.execPath, ['--input-type=module', '-e', codigo], {
    env: { ...process.env, TZ: 'Asia/Tokyo', CASOS_HORARIO: JSON.stringify(CASOS) },
    encoding: 'utf8',
  });
  assert.equal(resultado.status, 0, resultado.stderr || resultado.stdout);
});

test('cierre en 00:00 cuenta como del día siguiente', () => {
  // 2027-01-01 es viernes, 2027-01-02 sábado (La Paz es UTC-4).
  const ajustes = ajustesBase({
    horario: {
      ...ajustesBase().horario,
      viernes: { abre: '18:30', cierra: '00:00' },
    },
  });
  const noche = estadoLocal(new Date('2027-01-02T00:00Z'), ajustes); // vie 20:00
  assert.deepEqual(noche, { abierto: true, texto: 'Abierto hasta las 00:00' });
  const ultima = estadoLocal(new Date('2027-01-02T03:45Z'), ajustes); // vie 23:45
  assert.deepEqual(ultima, { abierto: true, texto: 'Cerramos a las 00:00. Pedí ya' });
  const medianochePasada = estadoLocal(new Date('2027-01-02T04:30Z'), ajustes); // sáb 00:30
  assert.deepEqual(medianochePasada, { abierto: false, texto: 'Cerrado. Abrimos hoy a las 18:30' });
});

test('el día anterior sigue abierto si cerraba después de la medianoche', () => {
  const ajustes = ajustesBase({
    horario: {
      ...ajustesBase().horario,
      sabado: { abre: '18:30', cierra: '01:00' },
    },
  });
  const noche = estadoLocal(new Date('2027-01-03T03:00Z'), ajustes); // sáb 23:00
  assert.deepEqual(noche, { abierto: true, texto: 'Abierto hasta las 01:00' });
  const madrugada = estadoLocal(new Date('2027-01-03T04:15Z'), ajustes); // dom 00:15
  assert.deepEqual(madrugada, { abierto: true, texto: 'Abierto hasta las 01:00' });
  const ultima = estadoLocal(new Date('2027-01-03T04:30Z'), ajustes); // dom 00:30
  assert.deepEqual(ultima, { abierto: true, texto: 'Cerramos a las 01:00. Pedí ya' });
  const yaCerro = estadoLocal(new Date('2027-01-03T05:30Z'), ajustes); // dom 01:30
  assert.deepEqual(yaCerro, { abierto: false, texto: 'Cerrado. Abrimos hoy a las 18:30' });
});

test('un especial que cierra después de la medianoche también corre al día siguiente', () => {
  const ajustes = ajustesBase({
    especiales: [{ fecha: '2027-01-02', abre: '20:00', cierra: '00:30' }],
  });
  const noche = estadoLocal(new Date('2027-01-03T01:00Z'), ajustes); // sáb 21:00
  assert.deepEqual(noche, { abierto: true, texto: 'Abierto hasta las 00:30' });
  const madrugada = estadoLocal(new Date('2027-01-03T04:15Z'), ajustes); // dom 00:15
  assert.deepEqual(madrugada, { abierto: true, texto: 'Cerramos a las 00:30. Pedí ya' });
  const yaCerro = estadoLocal(new Date('2027-01-03T04:45Z'), ajustes); // dom 00:45
  assert.deepEqual(yaCerro, { abierto: false, texto: 'Cerrado. Abrimos hoy a las 18:30' });
});

test('Año Nuevo: el 31 hasta las 02:00 sigue abierto aunque el 1 esté cerrado', () => {
  const ajustes = ajustesBase({
    especiales: [
      { fecha: '2026-12-31', abre: '20:00', cierra: '02:00' },
      { fecha: '2027-01-01', cerrado: true, texto: 'Cerrado por Año Nuevo' },
    ],
  });
  assert.deepEqual(estadoLocal(new Date('2027-01-01T04:30Z'), ajustes), { abierto: true, texto: 'Abierto hasta las 02:00' });
  assert.deepEqual(estadoLocal(new Date('2027-01-01T06:30Z'), ajustes), { abierto: false, texto: 'Cerrado por Año Nuevo' });
});

test('ahora() devuelve la fecha de ?ahora en propuesta y Date en Node sin location', () => {
  assert.equal(typeof ahora, 'function');
  const fecha = ahora(ajustesBase());
  assert.ok(fecha instanceof Date);
  assert.ok(!Number.isNaN(fecha.getTime()));
});
