"""Perezoso de FUEGO. Modelo desde cero y dos poses.

blender -b -P personajes/perezoso.py -- --salida resultados/perezoso/cuadros
Opciones: --pose portada|menu   --prueba (un cuadro de 640 px por pose)
"""
import math
import os
import sys

import bmesh
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import estilo  # noqa: E402
from estilo import contorno, material_tinta  # noqa: E402
from modelado import (colgar, correr, elipsoide, fundir, mechon, nuevo, pivote, tubo)  # noqa: E402

PELO = "#94603C"
PELO_PANZA = "#B88157"
CREMA = "#F4DEB4"
ANTIFAZ = "#4A2A1E"
OSCURO = "#1C100C"
UNA = "#FBEFD2"
POSES = {"portada": (10, 8), "menu": (8, 8)}  # cuadros, fps


# ---------- pintura de la cara (proyectada de frente, plano XZ) ----------
class Cara:
    def __init__(self):
        self.parametros = {}  # nodos Value que se animan

    def valor(self, g, nombre, v):
        n = g.a.nodes.new("ShaderNodeValue")
        n.outputs[0].default_value = v
        self.parametros[nombre] = n.outputs[0]
        return n.outputs[0]

    def pintar(self, g, xyz, base):
        x, y, z = xyz[0], xyz[1], xyz[2]
        frente = g.mat("LESS_THAN", y, -0.15)

        def elipse(cx, cz, rx, rz, ang=0.0):
            dx, dz = g.mat("SUBTRACT", x, cx), g.mat("SUBTRACT", z, cz)
            c, s = math.cos(ang), math.sin(ang)
            u = g.mat("ADD", g.mat("MULTIPLY", dx, c), g.mat("MULTIPLY", dz, s))
            v = g.mat("SUBTRACT", g.mat("MULTIPLY", dz, c), g.mat("MULTIPLY", dx, s))
            u, v = g.mat("DIVIDE", u, rx), g.mat("DIVIDE", v, rz)
            d = g.mat("ADD", g.mat("MULTIPLY", u, u), g.mat("MULTIPLY", v, v))
            return g.mat("LESS_THAN", d, 1.0)

        def capa(col, masc, color):
            return g.color(g.mat("MULTIPLY", masc, frente), col, color)

        def o(a, b):
            return g.mat("MAXIMUM", a, b)

        def y_(a, b):
            return g.mat("MULTIPLY", a, b)

        def no(a):
            return g.mat("SUBTRACT", 1.0, a)

        # mascara clara: dos lobulos de ojos y hocico
        def mascara(k):
            return o(o(elipse(-0.43, 2.76, 0.66 + k, 0.58 + k), elipse(0.43, 2.76, 0.66 + k, 0.58 + k)),
                     elipse(0.0, 2.46, 0.80 + k, 0.52 + k))

        col = base
        col = capa(col, mascara(0.035), estilo.mezcla(PELO, OSCURO, 0.45))
        col = capa(col, mascara(0.0), CREMA)
        # antifaz caido hacia los costados
        for s in (-1, 1):
            m = o(elipse(s * 0.50, 2.69, 0.33, 0.30, -s * 0.35),
                  elipse(s * 0.76, 2.50, 0.42, 0.18, -s * 0.62))
            col = capa(col, m, ANTIFAZ)
        g.limpio = y_(o(elipse(-0.45, 2.71, 0.40, 0.36), elipse(0.45, 2.71, 0.42, 0.38)), frente)
        # ojos con parpado pesado
        mx = self.valor(g, "mirada_x", 0.0)
        mz = self.valor(g, "mirada_z", 0.0)
        parp = self.valor(g, "parpado", 2.735)  # altura del borde del parpado
        cerrado = self.valor(g, "cerrado", 0.0)
        for s in (-1, 1):
            cx, cz = s * 0.43, 2.71
            ojo = elipse(cx, cz, 0.205, 0.205)
            col = capa(col, ojo, "#FFF6E0")

            def movil(px, pz, r):
                dx = g.mat("SUBTRACT", g.mat("SUBTRACT", x, px), mx)
                dz = g.mat("SUBTRACT", g.mat("SUBTRACT", z, pz), mz)
                d = g.mat("ADD", g.mat("MULTIPLY", dx, dx), g.mat("MULTIPLY", dz, dz))
                return g.mat("LESS_THAN", d, r * r)

            col = capa(col, y_(ojo, movil(cx - s * 0.015, cz - 0.045, 0.135)), OSCURO)
            col = capa(col, y_(ojo, movil(cx - 0.06, cz + 0.0, 0.042)), "#FFFFFF")
            # borde del parpado, apenas caido hacia afuera
            borde = g.mat("SUBTRACT", parp, g.mat("MULTIPLY", g.mat("SUBTRACT", x, cx), s * 0.16))
            # cerrado, el parpado se curva en una U contenta
            dx = g.mat("SUBTRACT", x, cx)
            curva = g.mat("SUBTRACT", g.mat("MULTIPLY", g.mat("MULTIPLY", dx, dx), 2.6), 0.05)
            borde = g.mat("ADD", borde, g.mat("MULTIPLY", curva, cerrado))
            arriba = o(g.mat("GREATER_THAN", z, borde), cerrado)
            tapa = y_(elipse(cx, cz, 0.228, 0.228), arriba)
            col = capa(col, tapa, estilo.mezcla(PELO, CREMA, 0.18))
            linea = y_(elipse(cx, cz, 0.255, 0.255),
                       g.mat("LESS_THAN", g.mat("ABSOLUTE", g.mat("SUBTRACT", z, borde)), 0.030))
            col = capa(col, linea, OSCURO)
        # sonrisa chica: arco de anillo
        boca = self.valor(g, "boca_z", 2.56)
        dz = g.mat("SUBTRACT", z, boca)
        bx = g.mat("SUBTRACT", x, self.valor(g, "boca_x", 0.0))
        d = g.mat("SQRT", g.mat("ADD", g.mat("MULTIPLY", bx, bx), g.mat("MULTIPLY", dz, dz)))
        anillo = g.mat("LESS_THAN", g.mat("ABSOLUTE", g.mat("SUBTRACT", d, 0.36)), 0.028)
        abajo = g.mat("LESS_THAN", dz, -0.265)
        col = capa(col, y_(anillo, abajo), OSCURO)
        abre = self.valor(g, "abre", 0.0)
        hueco = y_(elipse(0.02, 2.17, 0.17, 0.13), g.mat("GREATER_THAN", abre, 0.5))
        col = capa(col, hueco, OSCURO)
        # cachetes
        infla = self.valor(g, "infla", 0.0)
        for s in (-1, 1):
            col = capa(col, elipse(s * 0.76, 2.29, 0.14, 0.075), "#E59873")
            col = capa(col, y_(elipse(s * 0.82, 2.27, 0.21, 0.115), g.mat("GREATER_THAN", infla, 0.5)), "#E59873")
        return col


def papa_frita(origen):
    """Perfil 2D con mordisco, extruido: caras claras, cantos tostados."""
    largo, medio = 0.98, 0.125

    def torcida(u):
        return 0.07 * math.sin(math.pi * u / largo * 1.25)

    def p(u, w):
        return (u, w + torcida(u))

    abajo = [p(u, -medio) for u in (0.0, 0.2, 0.4, 0.6, 0.84, largo)]
    arriba = [p(largo, medio), p(0.84, medio)]
    # mordisco: dos dentelladas en el canto de arriba
    mordida = [p(0.78, medio), p(0.74, 0.03), p(0.67, -0.005), p(0.62, 0.05),
               p(0.57, -0.01), p(0.50, 0.025), p(0.46, medio)]
    arriba += mordida + [p(0.3, medio), p(0.15, medio), p(0.0, medio)]
    perfil = abajo + arriba
    giro = Matrix.Rotation(math.radians(-32), 3, "X")  # deja ver dos caras
    bm = bmesh.new()
    cara_a = [bm.verts.new(origen + giro @ Vector((u, -0.11, w))) for u, w in perfil]
    cara_b = [bm.verts.new(origen + giro @ Vector((u, 0.11, w))) for u, w in perfil]
    mats = ["#FFC93A", "#C9841B", "#FFEFAE", "#9C5714"]  # clara, canto, miga, tostado
    f = bm.faces.new(cara_a)
    f.material_index = 0
    bm.faces.new(list(reversed(cara_b))).material_index = 1
    n = len(perfil)
    for i in range(n):
        j = (i + 1) % n
        f = bm.faces.new((cara_a[j], cara_a[i], cara_b[i], cara_b[j]))
        (u1, w1), (u2, w2) = perfil[i], perfil[j]
        if perfil[i] in mordida and perfil[j] in mordida:
            f.material_index = 2
        elif u1 == u2 == largo:
            f.material_index = 2  # corte plano de la punta
        else:
            f.material_index = 1
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    # punta tostada: franja sobre las dos caras, apenas por delante
    for u1, u2 in ((0.87, largo), ):
        franja = [p(u1, -medio), p(u2, -medio), p(u2, -medio * 0.35), p(u1 + 0.04, -medio * 0.1)]
        vs = [bm.verts.new(origen + giro @ Vector((u, -0.113, w))) for u, w in franja]
        bm.faces.new(vs).material_index = 3
    obj = nuevo("papafrita", bm)
    for i, c in enumerate(mats):
        obj.data.materials.append(material_tinta("papa%d" % i, c, sombra=False))
    contorno(obj, 0.034)
    return obj


# ---------- personaje ----------
def modelar():
    pelo = material_tinta("pelo", PELO)
    panza = material_tinta("panza", PELO_PANZA)
    cara = Cara()
    piel = material_tinta("cabeza", PELO, pintura=cara.pintar)
    nariz_m = material_tinta("nariz", "#2A1712")
    una = material_tinta("una", UNA)

    raiz = pivote("raiz", (0, 0, 0))
    torso = pivote("torso", (0, 0, 0.45), raiz)
    cuello = pivote("cuello", (0, 0, 1.95), raiz)

    # tronco de huevo
    bm = bmesh.new()
    elipsoide(bm, (0, 0.02, 1.10), (0.86, 0.70, 0.82))
    elipsoide(bm, (0, 0.04, 1.55), (0.66, 0.58, 0.60))
    mechon(bm, (0.35, 0.45, 0.75), (0.62, 0.72, 0.50), 0.20)  # colita
    colgar(fundir("tronco", bm, pelo), torso)
    bm = bmesh.new()
    elipsoide(bm, (0, -0.44, 1.10), (0.55, 0.30, 0.62))
    barriga = pivote("barriga", (0, -0.40, 1.10), torso)
    colgar(fundir("panza", bm, panza, linea=0.022), barriga)
    # patas cortas
    for s in (-1, 1):
        bm = bmesh.new()
        tubo(bm, [(s * 0.40, 0.0, 0.75), (s * 0.48, -0.05, 0.28)], [0.33, 0.28])
        elipsoide(bm, (s * 0.52, -0.22, 0.20), (0.33, 0.42, 0.20))
        colgar(fundir("pata%d" % s, bm, pelo), raiz)
        for k in (-1, 0, 1):
            bm = bmesh.new()
            x = s * 0.52 + k * 0.205
            tubo(bm, [(x, -0.54, 0.20), (x + k * 0.02, -0.70, 0.15), (x + k * 0.025, -0.73, 0.07)],
                 [0.068, 0.054, 0.020])
            colgar(fundir("dedo%d%d" % (s, k), bm, una, voxel=0.014, suave=2, linea=0.030), raiz)
    # brazos largos con tres garras
    brazos = {}
    for s in (-1, 1):
        hombro = pivote("hombro%d" % s, (s * 0.60, -0.05, 1.68), torso)
        brazos[s] = hombro
        bm = bmesh.new()
        tubo(bm, [(s * 0.55, -0.02, 1.72), (s * 1.04, -0.18, 1.18), (s * 1.08, -0.42, 0.66)],
             [0.27, 0.235, 0.255])
        mechon(bm, (s * 1.02, -0.12, 1.22), (s * 1.48, -0.05, 1.02), 0.17)
        mechon(bm, (s * 1.05, -0.14, 1.06), (s * 1.38, -0.10, 0.78), 0.14)
        colgar(fundir("brazo%d" % s, bm, pelo), hombro)
        for k in (-1, 0, 1):
            bm = bmesh.new()
            x = s * 1.10 + k * 0.215
            tubo(bm, [(x, -0.55, 0.55), (x + k * 0.055, -0.69, 0.36),
                      (x + k * 0.075, -0.70, 0.17), (x + k * 0.07 - s * 0.03, -0.63, 0.08)],
                 [0.082, 0.070, 0.050, 0.018])
            colgar(fundir("garra%d%d" % (s, k), bm, una, voxel=0.014, suave=2, linea=0.032), hombro)
    # cabeza enorme, ancha y achatada
    bm = bmesh.new()
    elipsoide(bm, (0, 0, 2.70), (1.30, 0.98, 0.98))
    elipsoide(bm, (0, -0.02, 2.46), (1.34, 0.90, 0.70))
    elipsoide(bm, (0, -0.62, 2.40), (0.50, 0.42, 0.32))  # hocico
    for s in (-1, 1):  # mechones de mejilla
        mechon(bm, (s * 1.05, -0.15, 2.45), (s * 1.62, -0.12, 2.30), 0.24)
        mechon(bm, (s * 1.00, -0.15, 2.22), (s * 1.45, -0.12, 1.93), 0.22)
    # mechon despeinado
    mechon(bm, (-0.02, -0.20, 3.55), (0.42, -0.35, 4.08), 0.21)
    mechon(bm, (-0.12, -0.15, 3.55), (-0.22, -0.22, 4.02), 0.18)
    mechon(bm, (0.15, -0.20, 3.55), (0.70, -0.30, 3.80), 0.16)
    cabeza = fundir("cabeza", bm, piel, voxel=0.024, suave=26)
    colgar(cabeza, cuello)

    def frente(x, z):
        hit, p, _, _ = cabeza.ray_cast((x, -6, z), (0, 1, 0))
        return p.y if hit else -0.95

    ny = frente(0, 2.50)
    bm = bmesh.new()
    elipsoide(bm, (0, ny - 0.02, 2.50), (0.235, 0.15, 0.135))
    elipsoide(bm, (0, ny - 0.02, 2.43), (0.14, 0.13, 0.115))
    nariz = fundir("nariz", bm, nariz_m, voxel=0.014, suave=3, linea=0.020)
    colgar(nariz, cuello)
    bm = bmesh.new()
    elipsoide(bm, (-0.085, ny - 0.165, 2.545), (0.065, 0.02, 0.032), (0, -0.25, 0))
    brillo = nuevo("brillo", bm)
    brillo.data.materials.append(material_tinta("brillo", "#B99A8A", sombra=False))
    colgar(brillo, cuello)

    # papa frita: barra cuadrada, torcida, mordida, colgando de la comisura
    a = Vector((0.17, frente(0.17, 2.22) - 0.04, 2.22))
    papa_p = pivote("papa", a, cuello)
    colgar(papa_frita(a), papa_p)

    llave = cabeza.shape_key_add(name="base", from_mix=False)
    llave = cabeza.shape_key_add(name="masca", from_mix=False)
    llave.slider_min, llave.slider_max = -1.0, 1.0
    for v, k in zip(cabeza.data.vertices, llave.data):
        x, y, z = v.co
        bajo = max(0.0, min(1.0, (2.50 - z) / 0.55))
        cachete = math.exp(-(((abs(x) - 1.05) / 0.45) ** 2 + ((z - 2.28) / 0.32) ** 2))
        k.co = (x + math.copysign(0.13 * cachete, x), y, z - 0.15 * bajo)

    return {"alto_cuello": cuello.location.z, "raiz": raiz, "torso": torso, "cuello": cuello, "papa": papa_p, "base_papa": papa_p.location.copy(),
            "brazos": brazos, "barriga": barriga, "cabeza": cabeza,
            "base_hombro": {s: h.location.z for s, h in brazos.items()}, "cara": cara.parametros}


# ---------- poses ----------
def cuadro(r, pose, i, n):
    def aplicar():
        f = 2 * math.pi * i / n
        respira = 0.5 - 0.5 * math.cos(f)
        c = r["cara"]
        v = {"parpado": 2.718, "boca_z": 2.56, "boca_x": 0.0, "abre": 0.0, "infla": 0.0,
             "mirada_x": 0.0, "mirada_z": 0.0, "cerrado": 0.0}
        r["torso"].scale = (1 + 0.045 * respira, 1 + 0.03 * respira, 1 + 0.045 * respira)
        r["barriga"].scale = (1 + 0.13 * respira, 1 + 0.10 * respira, 1 + 0.08 * respira)
        for s, h in r["brazos"].items():
            h.location.z = r["base_hombro"][s] + 0.085 * respira
            h.rotation_euler = (0, math.radians(s * -3.5 * respira), 0)
        masca = 0.0
        if pose == "portada":
            r["raiz"].rotation_euler = (0, 0, math.radians(22))
            giro = math.sin(f)
            r["cuello"].location.z = r["alto_cuello"] - 0.13 + 0.09 * respira
            r["cuello"].rotation_euler = (math.radians(-31 - 3 * respira), math.radians(-9 + 4 * giro),
                                          math.radians(1 + 12 * giro))
            v.update(mirada_x=0.052, mirada_z=0.080, parpado=2.765)
            v["parpado"] = {5: 2.64, 6: 2.66, 7: 2.65}.get(i, v["parpado"])
            v["cerrado"] = 1.0 if i == 6 else 0.0
            r["papa"].rotation_euler = (math.radians(38), math.radians(58 + 7 * giro), 0)
        else:
            r["raiz"].rotation_euler = (0, 0, 0)
            masca = (0, 1, 0, -1)[i % 4]  # abre, centro, aprieta, centro
            lado = (0, 0, 1, 0, 0, 0, -1, 0)[i % 8]
            r["cuello"].location.z = r["alto_cuello"] + 0.05 * respira
            r["cuello"].rotation_euler = (math.radians(3.5 * max(masca, 0)),
                                          math.radians(5 + 3.5 * math.sin(f)), 0)
            v.update(boca_z=2.56 - 0.085 * max(masca, 0) + 0.035 * max(-masca, 0),
                     boca_x=0.07 * lado + (0.05 if masca < 0 else 0),
                     abre=1.0 if masca > 0 else 0.0, infla=1.0 if masca < 0 else 0.0)
            v["parpado"] = {4: 2.65, 5: 2.66, 6: 2.65}.get(i, v["parpado"])
            v["cerrado"] = 1.0 if i == 5 else 0.0
            r["papa"].rotation_euler = (0, math.radians(24 - 16 * masca), 0)
            r["papa"].location = r["base_papa"] + Vector((-0.04, 0, -0.06 * max(masca, 0)))
        r["cabeza"].data.shape_keys.key_blocks["masca"].value = float(masca) if masca >= 0 else -0.6
        for nombre, val in v.items():
            c[nombre].default_value = val
    return aplicar


correr(POSES, modelar, cuadro)
