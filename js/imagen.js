// Imagen de un producto. `foto` es la ruta sin tamaño ni extensión, por ejemplo "img/pintura/samo";
// existen siempre los anchos 360 y 720. Sin `foto`, o si el archivo falla, queda el nombre sobre la mancha.

export function crearImagen(producto, { sizes = '112px', prioridad = false } = {}) {
  const marco = document.createElement('span');
  marco.className = 'imagen';
  marco.dataset.productoFoto = '';

  const respaldo = document.createElement('span');
  respaldo.className = 'imagen__respaldo';
  respaldo.textContent = producto.nombre;
  respaldo.setAttribute('aria-hidden', 'true');

  if (!producto.foto) {
    marco.classList.add('imagen--sin-foto');
    marco.append(respaldo);
    return marco;
  }

  const img = document.createElement('img');
  img.alt = producto.nombre;
  img.width = 360;
  img.height = 360;
  img.decoding = 'async';
  img.loading = prioridad ? 'eager' : 'lazy';
  if (prioridad) img.fetchPriority = 'high';
  img.addEventListener('error', () => {
    marco.classList.add('imagen--sin-foto');
    marco.replaceChildren(respaldo);
  }, { once: true });
  img.sizes = sizes;
  img.srcset = `${producto.foto}-360.webp 360w, ${producto.foto}-720.webp 720w`;
  img.src = `${producto.foto}-360.webp`;
  marco.append(img);
  return marco;
}
