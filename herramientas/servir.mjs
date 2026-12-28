import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = resolve(fileURLToPath(new URL('..', import.meta.url)));
const PUERTO = Number(process.env.PUERTO) || 4173;
const TIPOS = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff2': 'font/woff2',
  '.mp4': 'video/mp4', '.webm': 'video/webm',
};

createServer(async (peticion, respuesta) => {
  try {
    let ruta = join(RAIZ, decodeURIComponent(new URL(peticion.url, 'http://x').pathname));
    if (ruta !== RAIZ && !ruta.startsWith(RAIZ + sep)) throw new Error('fuera de la raíz');
    if ((await stat(ruta)).isDirectory()) ruta = join(ruta, 'index.html');
    const cuerpo = await readFile(ruta);
    respuesta.writeHead(200, { 'Content-Type': TIPOS[extname(ruta).toLowerCase()] ?? 'application/octet-stream', 'Cache-Control': 'no-store' });
    respuesta.end(cuerpo);
  } catch {
    const pagina = await readFile(join(RAIZ, '404.html')).catch(() => null);
    respuesta.writeHead(404, { 'Content-Type': pagina ? TIPOS['.html'] : TIPOS['.txt'] });
    respuesta.end(pagina ?? 'No encontrado');
  }
}).listen(PUERTO, () => console.log(`http://localhost:${PUERTO}`));
