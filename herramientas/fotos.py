"""Convierte material/menu/<id>.* en img/menu/<id>-360.webp y -720.webp (máx. 80 KB)."""
import io
import json
import sys
from pathlib import Path

from PIL import Image, ImageOps

RAIZ = Path(__file__).resolve().parent.parent
ORIGEN = RAIZ / "material" / "menu"
DESTINO = RAIZ / "img" / "menu"
ANCHOS = (360, 720)
MAXIMO = 80 * 1024
EXTENSIONES = {".jpg", ".jpeg", ".png", ".webp", ".tif", ".tiff"}


def comprimir(imagen, ancho):
    """Baja la calidad y, si no alcanza, el tamaño hasta entrar en MAXIMO."""
    ancho = min(ancho, imagen.width)
    while True:
        alto = max(1, round(imagen.height * ancho / imagen.width))
        chica = imagen.resize((ancho, alto), Image.LANCZOS)
        for calidad in range(82, 39, -6):
            salida = io.BytesIO()
            chica.save(salida, "WEBP", quality=calidad, method=6)
            if salida.tell() <= MAXIMO:
                return salida.getvalue()
        ancho = int(ancho * 0.9)


def main():
    carta = json.loads((RAIZ / "datos" / "carta.json").read_text(encoding="utf-8"))
    ids = [carta["drop"]["id"]] + [p["id"] for p in carta["productos"]]
    faltan, errores = [], []
    for id_ in ids:
        fuentes = sorted(f for f in ORIGEN.glob(f"{id_}.*") if f.suffix.lower() in EXTENSIONES)
        if not fuentes:
            faltan.append(id_)
            continue
        try:
            with Image.open(fuentes[0]) as original:
                imagen = ImageOps.exif_transpose(original)
                imagen = imagen.convert("RGBA" if imagen.has_transparency_data else "RGB")
            DESTINO.mkdir(parents=True, exist_ok=True)
            for ancho in ANCHOS:
                (DESTINO / f"{id_}-{ancho}.webp").write_bytes(comprimir(imagen, ancho))
        except (OSError, ValueError) as error:
            errores.append(f"{id_}: {error}")
    print(f"Convertidas: {len(ids) - len(faltan) - len(errores)}")
    if faltan:
        print(f"Faltan en {ORIGEN.relative_to(RAIZ)}: {', '.join(faltan)}")
    for error in errores:
        print(f"Error en {error}", file=sys.stderr)
    return 1 if errores else 0


if __name__ == "__main__":
    sys.exit(main())
