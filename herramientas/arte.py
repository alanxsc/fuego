"""Convierte los dibujos generados (blanco sobre negro) en máscaras WebP.

Se guardan como blanco con transparencia: el color lo pone el CSS con `mask-image`,
así un mismo dibujo sirve sobre noche y sobre papel.

Las pinturas de platos van en color, recortadas por su contorno de tiza.

Uso: python herramientas/arte.py <carpeta de arte> [<carpeta de pinturas>]
"""
import glob
import os
import sys

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageOps

SALIDA = os.path.join(os.path.dirname(__file__), "..", "img", "arte")
GARABATOS = [
    "sol", "llama", "papa", "burger",
    "corona", "flecha-derecha", "flecha-izquierda", "estrella",
    "subrayado", "circulo", "enfasis", "vaso",
]


def original(carpeta, nombre):
    encontrados = sorted(glob.glob(os.path.join(carpeta, nombre + "_*.*g")))
    if not encontrados:
        sys.exit(f"Falta el original «{nombre}» en {carpeta}")
    return Image.open(encontrados[-1]).convert("L")


def alfa(gris, negro=28, blanco=190):
    return gris.point(lambda v: max(0, min(255, round((v - negro) * 255 / (blanco - negro)))))


def recortar(mascara, margen=6):
    caja = mascara.point(lambda v: 255 if v > 40 else 0).getbbox()
    x0, y0, x1, y1 = caja
    return mascara.crop((max(0, x0 - margen), max(0, y0 - margen),
                         min(mascara.width, x1 + margen), min(mascara.height, y1 + margen)))


def guardar(mascara, nombre, ancho, calidad=70):
    if mascara.width > ancho:
        mascara = mascara.resize((ancho, round(mascara.height * ancho / mascara.width)), Image.LANCZOS)
    imagen = Image.new("RGBA", mascara.size, (255, 255, 255, 0))
    imagen.putalpha(mascara)
    ruta = os.path.join(SALIDA, nombre + ".webp")
    imagen.save(ruta, "WEBP", quality=calidad, method=6, alpha_quality=calidad)
    print(f"{nombre:18} {mascara.width}x{mascara.height}  {os.path.getsize(ruta) / 1024:.1f} KB")


def pintura(ruta, nombre):
    """Recorta un plato pintado: fondo transparente, contorno de tiza conservado, cuadro parejo."""
    color = Image.open(ruta).convert("RGB")
    luz = color.convert("L")
    # Todo lo que queda dentro del contorno de tiza es opaco: funciona como sticker de borde negro.
    borde = luz.point(lambda v: 255 if v > 45 else 0).filter(ImageFilter.MaxFilter(15))
    lienzo = ImageOps.expand(borde, 20, 0)
    ImageDraw.floodfill(lienzo, (0, 0), 128)
    dentro = lienzo.point(lambda v: 0 if v == 128 else 255).filter(ImageFilter.MinFilter(13))
    dentro = dentro.crop((20, 20, 20 + color.width, 20 + color.height)).filter(ImageFilter.GaussianBlur(1))
    alfa_total = ImageChops.lighter(dentro, alfa(luz, 40, 170))
    pieza = color.convert("RGBA")
    pieza.putalpha(alfa_total)
    pieza = pieza.crop(alfa_total.point(lambda v: 255 if v > 60 else 0).getbbox())
    lado = max(pieza.size)
    cuadro = Image.new("RGBA", (lado, lado), (0, 0, 0, 0))
    cuadro.paste(pieza, ((lado - pieza.width) // 2, (lado - pieza.height) // 2))
    carpeta = os.path.join(SALIDA, "..", "pintura")
    os.makedirs(carpeta, exist_ok=True)
    for ancho, tope in ((360, 60), (720, 110)):
        copia = cuadro.resize((ancho, ancho), Image.LANCZOS)
        destino = os.path.join(carpeta, f"{nombre}-{ancho}.webp")
        for calidad in range(80, 34, -6):
            copia.save(destino, "WEBP", quality=calidad, alpha_quality=80, method=6)
            if os.path.getsize(destino) <= tope * 1024:
                break
        print(f"{nombre}-{ancho}  calidad {calidad}  {os.path.getsize(destino) / 1024:.1f} KB")


def principal(carpeta):
    os.makedirs(SALIDA, exist_ok=True)
    guardar(recortar(alfa(original(carpeta, "mancha_prueba"))), "mancha-ancha", 900)
    guardar(recortar(alfa(original(carpeta, "mancha_vertical"))), "mancha", 480)
    guardar(recortar(alfa(original(carpeta, "no_pintado"))), "no", 520)

    papel = alfa(original(carpeta, "papel_rasgado"))
    relleno = papel.point(lambda v: 255 if v > 128 else 0)
    alturas = [next(y for y in range(relleno.height) if relleno.getpixel((x, y))) for x in range(relleno.width)]
    guardar(papel.crop((0, min(alturas) - 3, papel.width, max(alturas) + 6)), "rasgado", 1344)

    hoja = alfa(original(carpeta, "garabatos_b"))
    ancho, alto = hoja.width / 4, hoja.height / 3
    for i, nombre in enumerate(GARABATOS):
        columna, fila = i % 4, i // 4
        celda = hoja.crop((round(columna * ancho), round(fila * alto),
                           round((columna + 1) * ancho), round((fila + 1) * alto)))
        guardar(recortar(celda, 4), nombre, 240)

    pintura(sorted(glob.glob(os.path.join(carpeta, "boceto_drop_*.*g")))[-1], "drop")

    # La pared va en color; un grano mínimo evita que el degradado se vea en bandas.
    pared = Image.open(sorted(glob.glob(os.path.join(carpeta, "pared_noche_*.*g")))[0]).convert("RGB")
    grano = Image.effect_noise(pared.size, 40).filter(ImageFilter.GaussianBlur(0.5))
    pared = Image.blend(pared, ImageOps.colorize(grano, "#000000", "#2a201c"), 0.12)
    ruta = os.path.join(SALIDA, "pared.webp")
    pared.save(ruta, "WEBP", quality=88, method=6)
    print(f"{'pared':18} {pared.width}x{pared.height}  {os.path.getsize(ruta) / 1024:.1f} KB")


if __name__ == "__main__":
    principal(sys.argv[1])
    for ruta in sorted(glob.glob(os.path.join(sys.argv[2], "*.jpg"))) if len(sys.argv) > 2 else []:
        pintura(ruta, os.path.splitext(os.path.basename(ruta))[0])
