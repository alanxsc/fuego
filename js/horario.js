const ZONA = 'America/La_Paz';
const CLAVES = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];
const NOMBRES = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const INDICE_DIA = {
  Sunday: 0,
  Monday: 1,
  Tuesday: 2,
  Wednesday: 3,
  Thursday: 4,
  Friday: 5,
  Saturday: 6,
};

const FORMATO = new Intl.DateTimeFormat('en-US', {
  timeZone: ZONA,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  weekday: 'long',
});

function partesBolivia(instante) {
  const partes = {};
  for (const { type, value } of FORMATO.formatToParts(instante)) {
    partes[type] = value;
  }
  return {
    anio: Number(partes.year),
    mes: Number(partes.month),
    dia: Number(partes.day),
    hora: Number(partes.hour) % 24,
    minuto: Number(partes.minute),
    diaSemana: INDICE_DIA[partes.weekday],
  };
}

function dosDigitos(n) {
  return String(n).padStart(2, '0');
}

function fechaTexto(anio, mes, dia) {
  return `${String(anio).padStart(4, '0')}-${dosDigitos(mes)}-${dosDigitos(dia)}`;
}

function sumarDias(anio, mes, dia, offset) {
  const fecha = new Date(Date.UTC(anio, mes - 1, dia + offset));
  return {
    anio: fecha.getUTCFullYear(),
    mes: fecha.getUTCMonth() + 1,
    dia: fecha.getUTCDate(),
    diaSemana: fecha.getUTCDay(),
  };
}

function minutosDe(hora) {
  if (typeof hora !== 'string') return null;
  const coincide = /^(\d{1,2}):(\d{2})$/.exec(hora.trim());
  if (!coincide) return null;
  const horas = Number(coincide[1]);
  const minutos = Number(coincide[2]);
  if (horas > 23 || minutos > 59) return null;
  return horas * 60 + minutos;
}

function textoHora(minutos) {
  // Los cierres pasados la medianoche se guardan como minutos del día siguiente
  // (p. ej. 01:00 siguiente día = 1500); se muestran como hora del día.
  const m = minutos % (24 * 60);
  return `${dosDigitos(Math.floor(m / 60))}:${dosDigitos(m % 60)}`;
}

function horarioDelDia(ajustes, anio, mes, dia, diaSemana) {
  const fecha = fechaTexto(anio, mes, dia);
  const especiales = Array.isArray(ajustes.especiales) ? ajustes.especiales : [];
  const especial = especiales.find((item) => item && item.fecha === fecha);
  if (especial) {
    if (especial.cerrado) {
      return { cerrado: true, texto: typeof especial.texto === 'string' ? especial.texto : '' };
    }
    const abre = minutosDe(especial.abre);
    const cierra = minutosDe(especial.cierra);
    if (abre !== null && cierra !== null) {
      // Si cierra <= abre, el cierre es del día siguiente (pasa la medianoche).
      return { abre, cierra: cierra <= abre ? cierra + 24 * 60 : cierra };
    }
    return { cerrado: true, texto: '' };
  }
  const semana = ajustes.horario && ajustes.horario[CLAVES[diaSemana]];
  if (!semana) return null;
  const abre = minutosDe(semana.abre);
  const cierra = minutosDe(semana.cierra);
  if (abre === null || cierra === null) return null;
  return { abre, cierra: cierra <= abre ? cierra + 24 * 60 : cierra };
}

export function estadoLocal(ahora, ajustes = {}) {
  const instante = ahora instanceof Date ? ahora : new Date(ahora);
  if (Number.isNaN(instante.getTime())) {
    return { abierto: false, texto: 'Cerrado' };
  }
  const local = partesBolivia(instante);
  const minutoActual = local.hora * 60 + local.minuto;
  const hoy = horarioDelDia(ajustes, local.anio, local.mes, local.dia, local.diaSemana);

  // Si el día anterior cerraba después de la medianoche, puede seguir abierto.
  const ayerFecha = sumarDias(local.anio, local.mes, local.dia, -1);
  const ayer = horarioDelDia(ajustes, ayerFecha.anio, ayerFecha.mes, ayerFecha.dia, ayerFecha.diaSemana);
  if (ayer && ayer.abre !== undefined && ayer.cierra > 24 * 60 && minutoActual < ayer.cierra - 24 * 60) {
    const cierre = textoHora(ayer.cierra);
    if (ayer.cierra - 24 * 60 - minutoActual <= 30) {
      return { abierto: true, texto: `Cerramos a las ${cierre}. Pedí ya` };
    }
    return { abierto: true, texto: `Abierto hasta las ${cierre}` };
  }

  if (hoy && hoy.cerrado && hoy.texto) {
    return { abierto: false, texto: hoy.texto };
  }

  if (hoy && hoy.abre !== undefined && hoy.abre <= minutoActual && minutoActual < hoy.cierra) {
    const cierre = textoHora(hoy.cierra);
    if (hoy.cierra - minutoActual <= 30) {
      return { abierto: true, texto: `Cerramos a las ${cierre}. Pedí ya` };
    }
    return { abierto: true, texto: `Abierto hasta las ${cierre}` };
  }

  for (let offset = 0; offset <= 14; offset += 1) {
    const fecha = sumarDias(local.anio, local.mes, local.dia, offset);
    const horario = horarioDelDia(ajustes, fecha.anio, fecha.mes, fecha.dia, fecha.diaSemana);
    if (!horario || horario.abre === undefined) continue;
    if (offset === 0 && horario.abre <= minutoActual) continue;
    const apertura = textoHora(horario.abre);
    if (offset === 0) {
      return { abierto: false, texto: `Cerrado. Abrimos hoy a las ${apertura}` };
    }
    if (offset === 1) {
      return { abierto: false, texto: `Cerrado. Abrimos mañana a las ${apertura}` };
    }
    return { abierto: false, texto: `Cerrado. Abrimos el ${NOMBRES[fecha.diaSemana]} a las ${apertura}` };
  }

  return { abierto: false, texto: 'Cerrado' };
}

export function ahora(ajustes = {}) {
  if (ajustes && ajustes.modo === 'propuesta') {
    const location = typeof globalThis !== 'undefined' ? globalThis.location : undefined;
    const busqueda = location && typeof location.search === 'string' ? location.search : '';
    if (busqueda) {
      const valor = new URLSearchParams(busqueda).get('ahora');
      if (valor) {
        const fecha = new Date(valor);
        if (!Number.isNaN(fecha.getTime())) return fecha;
      }
    }
  }
  return new Date();
}
