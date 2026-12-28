"""Arma las tiras WebP de un personaje a partir de los cuadros de Blender.

python herramientas/sprites.py --entrada resultados/perezoso/cuadros --animal perezoso
Con --muestra <ruta.png> arma ademas una lamina de revision.
"""
import argparse
import io
import json
import math
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw

RAIZ = Path(__file__).resolve().parent.parent
PAPEL = (247, 247, 235)
NEGRO = (10, 8, 8)
BORDE = 6  # px reales: las tiras van al doble, se ven de 3 px
TAMANOS = {"110": (220, 60 * 1024), "240": (480, 140 * 1024)}  # alto real, peso max


def caja_comun(cuadros):
    """Caja que contiene a todos los cuadros, en fracciones de la imagen."""
    cajas = [c.getchannel("A").getbbox() for c in cuadros]
    w, h = cuadros[0].size
    return (min(c[0] for c in cajas) / w, min(c[1] for c in cajas) / h,
            max(c[2] for c in cajas) / w, max(c[3] for c in cajas) / h)


def dilatar(alfa, radio):
    salida = alfa
    for i in range(32):
        a = 2 * math.pi * i / 32
        corrido = Image.new("L", alfa.size, 0)
        corrido.paste(alfa, (round(radio * math.cos(a)), round(radio * math.sin(a))))
        salida = ImageChops.lighter(salida, corrido)
    return salida


def armar_cuadro(img, caja, ancho, alto):
    """Recorta, escala y pone el borde papel. Trabaja al doble para suavizar."""
    s = 2
    w, h = img.size
    img = img.crop((round(caja[0] * w), round(caja[1] * h), round(caja[2] * w), round(caja[3] * h)))
    margen = (BORDE + 1) * s
    interior = (ancho * s - 2 * margen, alto * s - 2 * margen)
    k = min(interior[0] / img.width, interior[1] / img.height)
    img = img.convert("RGBa").resize((round(img.width * k), round(img.height * k)),
                                     Image.LANCZOS).convert("RGBA")
    lienzo = Image.new("RGBA", (ancho * s, alto * s), (0, 0, 0, 0))
    lienzo.paste(img, ((lienzo.width - img.width) // 2, lienzo.height - margen - img.height))
    borde = dilatar(lienzo.getchannel("A"), BORDE * s)
    fondo = Image.new("RGBA", lienzo.size, PAPEL + (0,))
    fondo.putalpha(borde)
    fondo.alpha_composite(lienzo)
    return fondo.convert("RGBa").resize((ancho, alto), Image.LANCZOS).convert("RGBA")


def guardar(tira, ruta, limite):
    """Primero sin perdida con paleta (tinta plana); si no entra, con perdida."""
    intentos = []
    for colores in (128, 64, 40, 28):
        plana = tira.quantize(colores, method=Image.FASTOCTREE, dither=Image.Dither.NONE).convert("RGBA")
        intentos.append(("p%d" % colores, plana, {"lossless": True, "quality": 100}))
    intentos += [("q%d" % q, tira, {"quality": q, "alpha_quality": 80}) for q in range(86, 20, -4)]
    for etiqueta, img, opciones in intentos:
        buf = io.BytesIO()
        img.save(buf, "WEBP", method=6, **opciones)
        print("   %s %s %.0f KB" % (ruta.name, etiqueta, buf.tell() / 1024))
        if buf.tell() <= limite:
            ruta.write_bytes(buf.getvalue())
            return buf.tell(), etiqueta
    raise SystemExit("No entra en el limite: %s" % ruta)


def muestra(datos, carpeta, ruta):
    """Las dos poses a tamano de presentacion sobre negro y papel, mas las tiras."""
    poses = list(datos)
    tiras = {p: Image.open(carpeta / datos[p]["archivos"]["240"]) for p in poses}
    ancho = max(1200, max(t.width // 2 for t in tiras.values()) + 40)
    bloque = 240 + 110 + 60
    lam = Image.new("RGBA", (ancho, 2 * bloque + len(poses) * 270 + 20), PAPEL + (255,))
    for j, fondo in enumerate((NEGRO, PAPEL)):
        y = j * bloque
        ImageDraw.Draw(lam).rectangle((0, y, ancho, y + bloque), fill=fondo + (255,))
        x = 30
        for p in poses:
            for tam, yy in (("240", y + 20), ("110", y + 280)):
                d = datos[p]
                tira = Image.open(carpeta / d["archivos"][tam]).convert("RGBA")
                c = tira.crop((0, 0, tira.width // d["cuadros"], tira.height))
                c = c.resize((c.width // 2, c.height // 2), Image.LANCZOS)
                lam.alpha_composite(c, (x, yy))
            x += datos[p]["ancho"] + 60
    y = 2 * bloque
    ImageDraw.Draw(lam).rectangle((0, y, ancho, lam.height), fill=(70, 62, 58, 255))
    for p in poses:
        t = tiras[p].convert("RGBA")
        lam.alpha_composite(t.resize((t.width // 2, t.height // 2), Image.LANCZOS), (20, y + 15))
        y += 270
    ruta.parent.mkdir(parents=True, exist_ok=True)
    lam.convert("RGB").save(ruta)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--entrada", required=True, type=Path)
    ap.add_argument("--animal", required=True)
    ap.add_argument("--muestra", type=Path)
    a = ap.parse_args()
    destino = RAIZ / "img" / "personajes"
    destino.mkdir(parents=True, exist_ok=True)
    poses = json.loads((a.entrada / "poses.json").read_text())
    datos = {}
    for pose, info in poses.items():
        n = info["cuadros"]
        fuentes = {}
        for tam in TAMANOS:
            rutas = sorted((a.entrada / ("%s-%s" % (pose, tam))).glob("*.png"))
            if len(rutas) != n:
                raise SystemExit("%s-%s: hay %d cuadros, se esperaban %d" % (pose, tam, len(rutas), n))
            fuentes[tam] = [Image.open(r).convert("RGBA") for r in rutas]
        caja = caja_comun(fuentes["240"])
        w, h = fuentes["240"][0].size
        proporcion = (caja[2] - caja[0]) * w / ((caja[3] - caja[1]) * h)
        ancho240 = round((480 - 2 * (BORDE + 1)) * proporcion / 2) + BORDE + 1  # presentacion
        archivos = {}
        for tam, (alto, limite) in TAMANOS.items():
            ancho = ancho240 * 2 if tam == "240" else round(ancho240 * 110 / 240) * 2
            tira = Image.new("RGBA", (ancho * n, alto), (0, 0, 0, 0))
            for i, img in enumerate(fuentes[tam]):
                tira.paste(armar_cuadro(img, caja, ancho, alto), (i * ancho, 0))
            nombre = "%s-%s-%s.webp" % (a.animal, pose, tam)
            peso, calidad = guardar(tira, destino / nombre, limite)
            print("%s %dx%d %.1f KB %s" % (nombre, tira.width, tira.height, peso / 1024, calidad))
            archivos[tam] = nombre
        datos[pose] = {"archivos": archivos, "cuadros": n, "ancho": ancho240, "alto": 240,
                       "fps": info["fps"]}
    registro = RAIZ / "datos" / "personajes.json"
    todo = json.loads(registro.read_text(encoding="utf-8")) if registro.exists() else {}
    todo[a.animal] = datos
    registro.write_text(json.dumps(todo, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    if a.muestra:
        muestra(datos, destino, a.muestra)


main()
