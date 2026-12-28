import { estadoLocal, ahora } from './horario.js';

const FRASES = {
  perezoso: ['¿Se puede tocar?', '¿Ya abren?'],
  jucumari: ['Yo vine por la chela.', 'Guardame el lugar.'],
  titi: ['No estoy llorando.', 'Faltan horas. HORAS.'],
  peta: ['Vine por la ensalada.', 'Por una vez llegué temprano.'],
};

let datos = null;
let indiceMontaje = 0;
let temporizadorGlobo = null;

const archivosDe = new WeakMap();

// La imagen se pide recién cerca de la pantalla: un hueco oculto por el ancho nunca la baja.
function cargarTira(hueco) {
  const archivos = archivosDe.get(hueco);
  if (!archivos) return;
  archivosDe.delete(hueco);
  const talla = hueco.getBoundingClientRect().height < 150 ? '110' : '240';
  const ruta = new URL(`../img/personajes/${archivos[talla]}`, import.meta.url).href;
  const img = new Image();
  img.onload = async () => {
    // Ya decodificada, la tira aparece de una vez y no después que su globo.
    await img.decode().catch(() => {});
    hueco.querySelector('.sprite__tira').style.backgroundImage = `url("${ruta}")`;
    // El globo de una fila espera a su animal: sin nadie que hable, no hay globo.
    const globoFila = hueco.parentElement.querySelector('[data-globo-fila]');
    if (globoFila) globoFila.hidden = false;
  };
  img.onerror = () => { hueco.hidden = true; };
  img.src = ruta;
}

const observador = typeof IntersectionObserver !== 'undefined'
  ? new IntersectionObserver((entradas) => {
    for (const entrada of entradas) {
      if (entrada.isIntersecting) {
        cargarTira(entrada.target);
        delete entrada.target.dataset.pausado;
      } else {
        entrada.target.dataset.pausado = 'true';
      }
    }
  }, { rootMargin: '250px 0px' })
  : null;

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    document.documentElement.dataset.pestanaOculta = document.hidden ? 'true' : 'false';
  });
}

export function hablar(animal, abierto) {
  const par = FRASES[animal];
  return par ? par[abierto ? 0 : 1] : '';
}

export function montar(hueco, animal, pose) {
  if (!hueco || !datos || !datos[animal] || !datos[animal][pose]) {
    if (hueco) hueco.hidden = true;
    return false;
  }

  const spec = datos[animal][pose];
  if (!spec.archivos?.['110'] || !spec.archivos?.['240']) {
    hueco.hidden = true;
    return false;
  }

  const cuadros = Math.max(1, Number(spec.cuadros) || 1);
  const fps = Math.max(1, Number(spec.fps) || 8);
  const duracion = cuadros / fps;
  const desfase = -(((indiceMontaje++ * 0.37) % duracion)).toFixed(2);

  hueco.setAttribute('aria-hidden', 'true');
  hueco.hidden = false;

  const sprite = document.createElement('span');
  sprite.className = 'sprite';
  sprite.style.setProperty('--cuadro-ratio', `${spec.ancho} / ${spec.alto}`);

  sprite.style.setProperty('--r', String(spec.ancho / spec.alto));

  const tira = document.createElement('span');
  tira.className = 'sprite__tira';
  tira.style.setProperty('--cuadros', String(cuadros));
  tira.style.setProperty('--duracion', `${duracion}s`);
  tira.style.setProperty('--desfase', `${desfase}s`);

  sprite.append(tira);
  hueco.replaceChildren(sprite);
  archivosDe.set(hueco, spec.archivos);
  if (observador) observador.observe(hueco);
  else cargarTira(hueco);
  return true;
}

function seSuperponen(a, b) {
  return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
}

// Caja dentro del escenario sin contar transformaciones: las entradas y el flote no la mueven.
function cajaEn(escenario, el) {
  let left = 0;
  let top = 0;
  for (let nodo = el; nodo && nodo !== escenario; nodo = nodo.offsetParent) {
    left += nodo.offsetLeft;
    top += nodo.offsetTop;
  }
  return { left, top, right: left + el.offsetWidth, bottom: top + el.offsetHeight };
}

// El globo vive en la columna de su animal, entre el borde de la pantalla y la burger.
// La nota que quede debajo se esconde mientras el animal habla.
function posicionarGlobo(globo, hueco, escenario) {
  const animal = cajaEn(escenario, hueco);
  const burger = cajaEn(escenario, escenario.querySelector('[data-portada-burger]'));
  const borde = escenario.getBoundingClientRect().left;
  const aLaIzquierda = animal.left + animal.right < burger.left + burger.right;
  const desde = aLaIzquierda ? 4 - borde : burger.right + 4;
  const hasta = aLaIzquierda ? burger.left - 4 : document.documentElement.clientWidth - borde - 4;

  globo.style.maxWidth = `${Math.floor(hasta - desde)}px`;
  // Una palabra no se parte: primero baja la letra (hasta 15 px) y después el aire de los costados.
  globo.style.fontSize = '';
  globo.style.paddingInline = '';
  const noEntra = () => globo.scrollWidth > globo.clientWidth;
  for (let talla = parseFloat(getComputedStyle(globo).fontSize); talla > 15 && noEntra();) {
    globo.style.fontSize = `${Math.max(15, --talla)}px`;
  }
  if (noEntra()) globo.style.paddingInline = '2px';
  const ancho = globo.offsetWidth;
  const alto = globo.offsetHeight;
  const centrado = (animal.left + animal.right - ancho) / 2;
  const left = Math.max(desde, Math.min(hasta - ancho, centrado));
  const top = animal.top - alto - 8;
  globo.style.left = `${Math.round(left)}px`;
  globo.style.top = `${Math.round(top)}px`;

  const caja = { left, right: left + ancho, top, bottom: top + alto };
  for (const nota of escenario.querySelectorAll('[data-flecha]')) {
    nota.toggleAttribute('data-tapada', seSuperponen(caja, cajaEn(escenario, nota)));
  }
}

function iniciarGlobos(carta) {
  const portada = document.getElementById('portada');
  const escenario = portada?.querySelector('[data-portada-escenario]');
  const globo = portada?.querySelector('[data-globo]');
  if (!portada || !escenario || !globo) return;

  globo.removeAttribute('role');
  globo.removeAttribute('aria-live');
  globo.setAttribute('aria-hidden', 'true');

  if (temporizadorGlobo) {
    clearInterval(temporizadorGlobo);
    temporizadorGlobo = null;
  }

  const { abierto } = estadoLocal(ahora(carta?.ajustes), carta?.ajustes);
  const visibles = () => [...portada.querySelectorAll('[data-personaje]')].filter((el) => {
    if (el.hidden) return false;
    const estilo = getComputedStyle(el);
    return estilo.display !== 'none' && estilo.visibility !== 'hidden' && el.getBoundingClientRect().width > 0;
  });

  // En celular arranca el de la derecha: la primera nota de la izquierda queda a la vista.
  const quieto = window.matchMedia('(prefers-reduced-motion: reduce)');
  let actual = window.innerWidth < 1024 ? 0 : -1;
  const mostrar = () => {
    const lista = visibles();
    if (!lista.length) {
      globo.hidden = true;
      return;
    }
    actual = (actual + 1) % lista.length;
    const hueco = lista[actual];
    const texto = hablar(hueco.dataset.personaje, abierto);
    if (!texto) {
      globo.hidden = true;
      return;
    }
    globo.textContent = texto;
    globo.hidden = false;
    posicionarGlobo(globo, hueco, escenario);
    if (!quieto.matches) {
      globo.animate([{ transform: 'scale(.6) rotate(-6deg)', opacity: 0 }, { transform: 'none', opacity: 1 }],
        { duration: 240, easing: 'cubic-bezier(.34, 1.56, .64, 1)' });
    }
  };

  const acomodar = () => {
    if (!globo.hidden && actual >= 0) posicionarGlobo(globo, visibles()[actual] ?? visibles()[0], escenario);
  };

  document.fonts?.addEventListener?.('loadingdone', acomodar);
  window.addEventListener('resize', acomodar);
  if (quieto.matches) {
    mostrar();
    return;
  }
  // Nadie habla hasta que la burger aterrizó; fuera de vista, el turno espera.
  setTimeout(mostrar, 1400);
  temporizadorGlobo = setInterval(() => {
    if (!document.hidden && window.scrollY < portada.offsetHeight) mostrar();
  }, 6000);
}

export async function iniciar(carta) {
  try {
    const resp = await fetch(new URL('../datos/personajes.json', import.meta.url));
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    datos = await resp.json();
  } catch {
    datos = null;
  }

  for (const hueco of document.querySelectorAll('[data-personaje][data-pose]')) {
    montar(hueco, hueco.dataset.personaje, hueco.dataset.pose);
  }

  for (const hueco of document.querySelectorAll('[data-personajes-sala] [data-personaje]')) {
    hueco.addEventListener('click', () => {
      const sprite = hueco.querySelector('.sprite');
      if (!sprite) return;
      sprite.classList.remove('sprite--salto');
      void sprite.offsetWidth;
      sprite.classList.add('sprite--salto');
      setTimeout(() => sprite.classList.remove('sprite--salto'), 320);
    });
  }

  iniciarGlobos(carta);
}
