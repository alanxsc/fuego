"""Titi de FUEGO. Comio la Emmy picante y no lo quiere admitir.

blender -b -P personajes/titi.py -- --salida resultados/titi/cuadros
Opciones: --pose portada|menu   --prueba (dos cuadros de 640 px por pose)
"""
import math
import os
import random
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import estilo  # noqa: E402
from estilo import contorno, material_tinta  # noqa: E402
from modelado import (colgar, correr, elipsoide, fundir, mechon, nuevo, pivote, tubo)  # noqa: E402

PELO = "#8E8862"       # gris oliva
PELO_OSCURO = "#66603F"
NARANJA = "#CF6228"
CREMA = "#F8E4BE"
OSCURO = "#1C100C"
ROJO = "#E4503A"
PAPEL = "#F7F1DF"
AGUA = "#7FD0F2"
POSES = {"portada": (10, 8), "menu": (8, 8)}  # cuadros, fps

OJO_X, OJO_Z, OJO_R = 0.46, 2.66, 0.385


# ---------- pintura de la cabeza (proyectada de frente, plano XZ) ----------
class Cara:
    def __init__(self):
        self.parametros = {}

    def valor(self, g, nombre, v):
        n = g.a.nodes.new("ShaderNodeValue")
        n.outputs[0].default_value = v
        self.parametros[nombre] = n.outputs[0]
        return n.outputs[0]

    def pintar(self, g, xyz, base):
        x, y, z = xyz[0], xyz[1], xyz[2]
        frente = g.mat("LESS_THAN", y, -0.15)

        def suma(a, b):
            return g.mat("ADD", a, b)

        def resta(a, b):
            return g.mat("SUBTRACT", a, b)

        def por(a, b):
            return g.mat("MULTIPLY", a, b)

        def o(a, b):
            return g.mat("MAXIMUM", a, b)

        def menor(a, b):
            return g.mat("LESS_THAN", a, b)

        def mayor(a, b):
            return g.mat("GREATER_THAN", a, b)

        def valabs(a):
            return g.mat("ABSOLUTE", a)

        def elipse(cx, cz, rx, rz):
            u = g.mat("DIVIDE", resta(x, cx), rx)
            v = g.mat("DIVIDE", resta(z, cz), rz)
            return menor(suma(por(u, u), por(v, v)), 1.0)

        def capa(col, masc, color):
            return g.color(por(masc, frente), col, color)

        def mascara(k):
            return o(o(elipse(-0.44, 2.68, 0.60 + k, 0.62 + k), elipse(0.44, 2.68, 0.60 + k, 0.62 + k)),
                     elipse(0.0, 2.24, 0.78 + k, 0.47 + k))

        col = base
        # barba y patillas naranjas, en punta
        dientes = por(valabs(resta(g.mat("FRACT", por(x, 3.4)), 0.5)), 0.16)
        barba = menor(z, suma(suma(1.90, por(por(x, x), 0.36)), dientes))
        col = g.color(barba, col, NARANJA)
        col = capa(col, mascara(0.04), estilo.mezcla(PELO, OSCURO, 0.5))
        col = capa(col, mascara(0.0), CREMA)
        g.limpio = por(o(mascara(0.0), elipse(0, 2.5, 0.9, 0.7)), frente)

        mx = self.valor(g, "mirada_x", 0.0)
        mz = self.valor(g, "mirada_z", 0.0)
        cerrado = {-1: self.valor(g, "cerrado_i", 0.0), 1: self.valor(g, "cerrado_d", 0.0)}
        orgullo = self.valor(g, "orgullo", 0.0)  # parpado a media asta
        agua = self.valor(g, "agua", 0.0)        # fase del brillo
        for s in (-1, 1):
            cx, cz, R = s * OJO_X, OJO_Z, OJO_R
            col = capa(col, elipse(cx, cz, R + 0.04, R + 0.045), OSCURO)
            ojo = elipse(cx, cz, R, R)
            col = capa(col, ojo, "#FFF9EA")

            def disco(px, pz, r, ex=mx, ez=mz):
                dx = resta(resta(x, px), ex)
                dz = resta(resta(z, pz), ez)
                return menor(suma(por(dx, dx), por(dz, dz)), r * r)

            px, pz = cx - s * 0.035, cz - 0.01
            col = capa(col, por(ojo, disco(px, pz, 0.305)), OSCURO)
            col = capa(col, por(ojo, por(disco(px, pz, 0.245), menor(resta(resta(z, pz), mz), -0.10))),
                       "#8A4A24")
            col = capa(col, por(ojo, disco(px - 0.10, pz + 0.11, 0.115)), "#FFFFFF")
            col = capa(col, por(ojo, disco(px + 0.12, pz - 0.10, 0.052)), "#FFFFFF")
            # agua juntada en el parpado de abajo, con onda
            dx = resta(x, cx)
            onda = por(g.mat("SINE", suma(por(dx, 17.0), agua)), 0.022)
            nivel = suma(cz - R * 0.66, onda)
            charco = por(ojo, menor(z, nivel))
            col = capa(col, charco, AGUA)
            col = capa(col, por(ojo, menor(valabs(resta(z, nivel)), 0.018)), "#FFFFFF")
            # parpado: baja por orgullo o se cierra en arco
            borde = suma(cz + R + 0.06, por(orgullo, -0.27))
            borde = suma(borde, por(por(dx, s * 0.22), orgullo))
            borde = suma(borde, por(cerrado[s], -0.9))
            arriba = o(mayor(z, borde), cerrado[s])
            tapa = por(elipse(cx, cz, R + 0.015, R + 0.015), arriba)
            col = capa(col, tapa, estilo.mezcla(CREMA, NARANJA, 0.16))
            filo = por(elipse(cx, cz, R + 0.02, R + 0.02),
                       por(menor(valabs(resta(z, borde)), 0.040), resta(1.0, cerrado[s])))
            col = capa(col, filo, OSCURO)
            # ojo apretado: arco hacia arriba, aguantando
            arco = suma(cz + 0.04, por(por(dx, dx), -1.7))
            raya = por(menor(valabs(resta(z, arco)), 0.048), menor(valabs(dx), 0.29))
            col = capa(col, por(raya, cerrado[s]), OSCURO)
            # ceja apenada: la punta de adentro sube
            ceja_z = suma(suma(cz + R + 0.17, por(dx, -s * 0.46)), por(por(dx, dx), -0.9))
            ceja = por(menor(valabs(resta(z, ceja_z)), 0.052), menor(valabs(dx), 0.26))
            col = capa(col, ceja, "#4A3A22")

        # cachetes picantes
        for s in (-1, 1):
            col = capa(col, elipse(s * 0.80, 2.21, 0.235, 0.135), "#F08A62")
            col = capa(col, elipse(s * 0.80, 2.21, 0.17, 0.092), ROJO)
            for k in (-1, 0, 1):
                raya = por(menor(valabs(resta(resta(x, s * 0.80 + k * 0.085), por(resta(z, 2.21), 0.5))), 0.014),
                           menor(valabs(resta(z, 2.21)), 0.055))
                col = capa(col, raya, "#A82A22")
        # boca apretada que tiembla
        fase = self.valor(g, "tiembla", 0.0)
        abre = self.valor(g, "abre", 0.0)
        linea = suma(2.075, suma(por(por(x, x), -1.45), por(g.mat("SINE", suma(por(x, 24.0), fase)), 0.030)))
        boca = por(menor(valabs(resta(z, linea)), 0.042), menor(valabs(x), 0.285))
        col = capa(col, boca, OSCURO)
        puchero = por(menor(valabs(resta(z, suma(1.945, por(por(x, x), -2.2)))), 0.020),
                      menor(valabs(x), 0.11))
        col = capa(col, puchero, "#A9663F")
        hueco = por(elipse(0.0, 2.05, 0.13, 0.085), mayor(abre, 0.5))
        col = capa(col, hueco, OSCURO)
        return col


def pintar_oreja(g, xyz, base):
    x, z = xyz[0], xyz[2]
    ax = g.mat("ABSOLUTE", x)
    u = g.mat("DIVIDE", g.mat("SUBTRACT", ax, 1.34), 0.26)
    v = g.mat("DIVIDE", g.mat("SUBTRACT", z, 2.86), 0.29)
    dentro = g.mat("LESS_THAN", g.mat("ADD", g.mat("MULTIPLY", u, u), g.mat("MULTIPLY", v, v)), 1.0)
    frente = g.mat("LESS_THAN", xyz[1], -0.02)
    return g.color(g.mat("MULTIPLY", dentro, frente), base, "#E9A57C")


def gota(nombre, mat):
    """Lagrima: bola abajo y punta arriba; el origen queda en la punta."""
    bm = bmesh.new()
    tubo(bm, [(0, 0, -0.27), (0, 0, -0.14), (0, 0, 0.0)], [0.155, 0.105, 0.022])
    obj = fundir(nombre, bm, mat, voxel=0.012, suave=4, linea=0.030)
    bm = bmesh.new()
    elipsoide(bm, (-0.055, -0.150, -0.225), (0.042, 0.016, 0.062), (0, 0.5, 0))
    elipsoide(bm, (0.055, -0.150, -0.34), (0.022, 0.016, 0.022))
    luz = nuevo(nombre + "_luz", bm)
    luz.data.materials.append(material_tinta("luz_gota", "#FFFFFF", sombra=False))
    luz.parent = obj
    return obj


def servilleta(nombre, centro):
    """Servilleta estrujada: hoja con puntas sueltas y facetas de papel."""
    # contorno romo: una esquina cuadrada arriba y la cola de papel colgando
    borde = [(-0.06, 0.24), (0.10, 0.29), (0.31, 0.40), (0.33, 0.19), (0.29, 0.03), (0.34, -0.14),
             (0.17, -0.25), (0.09, -0.45), (-0.11, -0.39), (-0.18, -0.23), (-0.33, -0.14),
             (-0.29, 0.07), (-0.32, 0.22)]
    dentro = [(0.14, 0.14, -0.24), (0.15, -0.09, -0.11), (-0.04, -0.20, -0.25),
              (-0.17, -0.01, -0.10), (-0.06, 0.11, -0.24)]
    bm = bmesh.new()
    ext = [bm.verts.new((x, -0.03 if i % 2 else -0.09, z)) for i, (x, z) in enumerate(borde)]
    med = [bm.verts.new((x, y, z)) for x, z, y in dentro]
    eje = bm.verts.new((0.01, -0.13, -0.01))
    atras = bm.verts.new((0.0, 0.14, 0.0))
    n, k = len(ext), len(med)
    cerca = [min(range(k), key=lambda j: (ext[i].co - med[j].co).length) for i in range(n)]
    for i in range(n):
        j = (i + 1) % n
        a, b = cerca[i], cerca[j]
        bm.faces.new((ext[i], ext[j], med[a]))
        if a != b:
            bm.faces.new((ext[j], med[b], med[a]))
        bm.faces.new((ext[j], ext[i], atras))
    for j in range(k):
        bm.faces.new((med[j], med[(j + 1) % k], eje))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    obj = nuevo(nombre, bm)
    obj.location = centro
    obj.scale = (1.14, 1.14, 1.14)
    obj.data.materials.append(material_tinta(nombre + "_papel", PAPEL))
    contorno(obj, 0.034).use_even_offset = False
    # sombras de los pliegues, pintadas
    for i, f in enumerate(obj.data.polygons):
        f.use_smooth = False
    obj.data.materials.append(material_tinta(nombre + "_doblez", "#E2D3B2", sombra=False))
    caras = [f for f in obj.data.polygons if f.normal.y < -0.3]
    for f in caras[1::4]:
        f.material_index = len(obj.data.materials) - 1
    # pliegues dibujados
    bm = bmesh.new()
    for a, b in (((0.14, -0.27, 0.14), (0.31, -0.07, 0.40)), ((0.14, -0.27, 0.14), (-0.17, -0.14, -0.01)),
                 ((-0.04, -0.28, -0.20), (0.09, -0.11, -0.45))):
        a, b = Vector(a), Vector(b)
        tubo(bm, [a.lerp(b, 0.1), a.lerp(b, 0.75)], [0.013, 0.008], seg=8)
    pl = nuevo(nombre + "_pliegues", bm)
    pl.data.materials.append(material_tinta(nombre + "_pl", "#BCAD90", sombra=False))
    pl.parent = obj
    return obj


def visible(obj, si):
    for o in [obj] + list(obj.children_recursive):
        o.hide_render = not si


# ---------- personaje ----------
def modelar():
    pelo = material_tinta("pelo", PELO)
    oscuro = material_tinta("pelo_oscuro", PELO_OSCURO)
    naranja = material_tinta("naranja", NARANJA)
    oreja_m = material_tinta("oreja", PELO, pintura=pintar_oreja)
    cara = Cara()
    piel = material_tinta("cabeza", PELO, pintura=cara.pintar)
    nariz_m = material_tinta("nariz", "#C8402E")

    raiz = pivote("raiz", (0, 0, 0))
    torso = pivote("torso", (0, 0, 0.55), raiz)
    cuello = pivote("cuello", (0, 0, 1.72), raiz)

    # tronco de huevo, flaco
    bm = bmesh.new()
    elipsoide(bm, (0, 0.04, 1.08), (0.57, 0.48, 0.62))
    elipsoide(bm, (0, 0.04, 1.46), (0.42, 0.40, 0.45))
    colgar(fundir("tronco", bm, pelo), torso)
    bm = bmesh.new()
    elipsoide(bm, (0, -0.34, 1.22), (0.36, 0.20, 0.47))
    for s in (-1, 0, 1):
        mechon(bm, (s * 0.17, -0.42, 1.02), (s * 0.29, -0.50, 0.68 if s else 0.60), 0.13)
    colgar(fundir("pecho", bm, naranja, linea=0.024), torso)

    # cola gruesa en curva, por detras
    cola = pivote("cola", (0.1, 0.45, 0.70), raiz)
    camino = [(0.10, 0.42, 0.72), (0.62, 0.72, 0.40), (1.14, 0.74, 0.54), (1.38, 0.68, 1.02),
              (1.30, 0.62, 1.50), (0.98, 0.62, 1.62)]
    bm = bmesh.new()
    tubo(bm, camino, [0.17, 0.23, 0.26, 0.27, 0.25, 0.17])
    colgar(fundir("cola", bm, pelo), cola)
    # anillos oscuros de la cola
    for k, (a, b, r) in enumerate(((2, 3, 0.278), (4, 5, 0.242))):
        a, b = Vector(camino[a]), Vector(camino[b])
        bm = bmesh.new()
        tubo(bm, [a.lerp(b, 0.30), a.lerp(b, 0.55)], [r, r])
        colgar(fundir("anillo%d" % k, bm, oscuro, linea=0.012), cola)

    # patas cortas y finas, naranjas
    for s in (-1, 1):
        bm = bmesh.new()
        tubo(bm, [(s * 0.28, 0.0, 0.72), (s * 0.36, -0.06, 0.22)], [0.21, 0.145])
        elipsoide(bm, (s * 0.40, -0.20, 0.13), (0.23, 0.33, 0.13))
        for k in (-1, 0, 1):
            x = s * 0.40 + k * 0.145
            tubo(bm, [(x, -0.38, 0.13), (x + k * 0.04, -0.57, 0.08)], [0.082, 0.062])
        colgar(fundir("pata%d" % s, bm, naranja, voxel=0.018, suave=6, linea=0.042), raiz)

    def brazo(nombre, s, codo, mano):
        """Brazo oliva con antebrazo y mano naranjas."""
        hombro = Vector((s * 0.40, -0.02, 1.55))
        codo, mano = Vector(codo), Vector(mano)
        grupo = pivote(nombre, hombro, torso)
        bm = bmesh.new()
        tubo(bm, [hombro, codo], [0.19, 0.135])
        colgar(fundir(nombre + "_a", bm, pelo, linea=0.044), grupo)
        bm = bmesh.new()
        dedo = (mano - codo).normalized()
        tubo(bm, [codo, mano], [0.140, 0.13])
        elipsoide(bm, mano, (0.19, 0.17, 0.18))
        for k in (-1, 0, 1):
            d = mano + dedo * 0.22 + Vector((k * 0.13, -0.05, 0))
            tubo(bm, [mano, d], [0.080, 0.055])
        colgar(fundir(nombre + "_b", bm, naranja, voxel=0.016, suave=5, linea=0.040), grupo)
        return grupo

    # brazo libre: punio apretado al costado
    libre = brazo("libre", -1, (-0.80, -0.10, 1.12), (-0.82, -0.28, 0.70))
    # brazo con servilleta: pecho, a medio camino, secando el ojo
    variantes = {}
    for nombre, codo, mano, paño in (
            ("pecho", (0.86, -0.30, 1.04), (0.38, -0.78, 1.28), (0.22, -0.98, 1.38)),
            ("medio", (1.08, -0.40, 1.26), (0.78, -1.04, 1.76), (0.69, -1.18, 1.97)),
            ("ojo", (1.22, -0.45, 1.62), (0.86, -1.13, 2.26), (0.62, -1.27, 2.52))):
        grupo = brazo("brazo_" + nombre, 1, codo, mano)
        papel = servilleta("servilleta_" + nombre, Vector(paño))
        colgar(papel, grupo)
        variantes[nombre] = (grupo, papel)

    # orejas grandes con mechon
    orejas = {}
    for s in (-1, 1):
        p = pivote("oreja%d" % s, (s * 1.0, 0.05, 2.75), cuello)
        bm = bmesh.new()
        elipsoide(bm, (s * 1.32, 0.05, 2.86), (0.43, 0.17, 0.48), (0, s * 0.35, 0))
        mechon(bm, (s * 1.45, 0.05, 3.12), (s * 1.78, 0.02, 3.55), 0.17)
        mechon(bm, (s * 1.60, 0.05, 2.95), (s * 1.93, 0.02, 3.17), 0.13)
        colgar(fundir("oreja%d" % s, bm, oreja_m, voxel=0.02, suave=8), p)
        orejas[s] = p

    # cabeza enorme
    bm = bmesh.new()
    elipsoide(bm, (0, 0, 2.66), (1.19, 0.96, 1.02))
    elipsoide(bm, (0, -0.02, 2.36), (1.21, 0.90, 0.72))
    elipsoide(bm, (0, -0.60, 2.20), (0.48, 0.40, 0.33))  # hocico
    for s in (-1, 1):  # patillas y barba
        mechon(bm, (s * 0.95, -0.20, 2.15), (s * 1.52, -0.15, 1.98), 0.22)
        mechon(bm, (s * 0.80, -0.30, 1.95), (s * 1.18, -0.28, 1.60), 0.21)
        mechon(bm, (s * 0.30, -0.55, 1.88), (s * 0.40, -0.55, 1.48), 0.19)
    mechon(bm, (0.0, -0.55, 1.88), (0.02, -0.66, 1.40), 0.21)
    cabeza = fundir("cabeza", bm, piel, voxel=0.022, suave=20)
    colgar(cabeza, cuello)

    # corona parada y despeinada
    corona = pivote("corona", (0, -0.1, 3.50), cuello)
    bm = bmesh.new()
    for raiz_x, medio, punta, r in (  # despeinada: cada mechon dobla distinto
            (-0.58, (-0.80, 3.66), (-1.10, 3.62), 0.17),
            (-0.32, (-0.36, 3.90), (-0.72, 4.12), 0.19),
            (-0.04, (-0.14, 4.02), (0.10, 4.38), 0.21),
            (0.20, (0.40, 3.88), (0.58, 4.00), 0.16),
            (0.46, (0.70, 3.64), (1.04, 3.78), 0.15)):
        tubo(bm, [(raiz_x, -0.22, 3.40), (medio[0], -0.34, medio[1]), (punta[0], -0.36, punta[1])],
             [r * 1.15, r * 0.68, r * 0.12])
    colgar(fundir("corona", bm, oscuro, voxel=0.014, suave=3), corona)

    def frente(x, z):
        hit, p, _, _ = cabeza.ray_cast((x, -6, z), (0, 1, 0))
        return p.y if hit else -0.95

    ny = frente(0, 2.28)
    bm = bmesh.new()
    elipsoide(bm, (0, ny - 0.01, 2.285), (0.125, 0.09, 0.075))
    elipsoide(bm, (0, ny - 0.01, 2.245), (0.07, 0.08, 0.06))
    colgar(fundir("nariz", bm, nariz_m, voxel=0.012, suave=3, linea=0.020), cuello)
    bm = bmesh.new()
    elipsoide(bm, (-0.04, ny - 0.10, 2.31), (0.035, 0.014, 0.02))
    brillo = nuevo("brillo", bm)
    brillo.data.materials.append(material_tinta("brillo", "#FFC2AA", sombra=False))
    colgar(brillo, cuello)

    # lagrima gorda, colgando del ojo de la derecha
    lx, lz = 0.66, 2.36
    agua = material_tinta("agua", AGUA, sombra=False)
    origen = Vector((lx, frente(lx, lz - 0.15) - 0.15, lz))
    lagrima = gota("lagrima", agua)
    lagrima.location = origen
    colgar(lagrima, cuello)
    bpy.context.view_layer.update()

    return {"raiz": raiz, "torso": torso, "cuello": cuello, "cola": cola, "corona": corona,
            "orejas": orejas, "libre": libre, "brazos": variantes, "lagrima": lagrima,
            "origen": origen, "alto_cuello": cuello.location.z, "cara": cara.parametros}


# ---------- poses ----------
# lagrima por cuadro: (caida, escala). Se estira, cae y vuelve a formarse.
GOTA_PORTADA = [(0.0, 1.0), (0.02, 1.08), (0.07, 1.16), (0.30, 1.08), (0.75, 0.92),
                (1.25, 0.72), (0.0, 0.0), (0.0, 0.40), (0.0, 0.62), (0.0, 0.84)]
GOTA_MENU = [(0.0, 1.0), (0.05, 1.12), (0.0, 0.0), (0.0, 0.0), (0.0, 0.0), (0.0, 0.0),
             (0.0, 0.45), (0.0, 0.75)]


def cuadro(r, pose, i, n):
    def aplicar():
        f = 2 * math.pi * i / n
        c = r["cara"]
        v = {"mirada_x": 0.0, "mirada_z": 0.0, "cerrado_i": 0.0, "cerrado_d": 0.0, "orgullo": 0.0,
             "agua": f * 2, "tiembla": (0.0, 1.6)[i % 2], "abre": 0.0}
        respira = 0.5 - 0.5 * math.cos(2 * f)  # cortito: dos por vuelta
        brazo = "pecho"
        hombro = 0.0
        caida, tam = (GOTA_PORTADA if pose == "portada" else GOTA_MENU)[i]
        if pose == "portada":
            r["raiz"].rotation_euler = (0, 0, math.radians(-24))
            giro = math.sin(f)
            r["cuello"].rotation_euler = (math.radians(-22 - 4 * respira), math.radians(7 - 3 * giro),
                                          math.radians(-8 - 7 * giro))
            v.update(mirada_x=-0.045, mirada_z=0.060)
            if i == 6:
                v.update(cerrado_i=1.0, cerrado_d=1.0)
            elif i in (5, 7):
                v["orgullo"] = 1.0
        else:
            r["raiz"].rotation_euler = (0, 0, 0)
            brazo = ("pecho", "medio", "ojo", "ojo", "ojo", "medio", "pecho", "pecho")[i]
            hombro = (0, 0, 0, 1, -1, 0, 0, 0)[i]
            incl = (0, 3, 10, 12, 9, 2, -4, -2)[i]
            menton = (0, 0, 3, 4, 3, -3, -13, -6)[i]  # al final: menton arriba, orgulloso
            r["cuello"].rotation_euler = (math.radians(menton), math.radians(incl), 0)
            if i in (2, 3, 4):
                v["cerrado_d"] = 1.0
                v["abre"] = 1.0 if i == 3 else 0.0
            if i == 5:
                v["orgullo"] = 0.5
            if i == 6:
                v.update(cerrado_i=1.0, cerrado_d=1.0, tiembla=0.0)
        r["cuello"].location.z = r["alto_cuello"] + 0.075 * respira
        r["torso"].scale = (1 + 0.06 * respira, 1 + 0.05 * respira, 1 + 0.05 * respira)
        r["libre"].rotation_euler = (0, math.radians(5 * respira), 0)
        r["cola"].rotation_euler = (0, math.radians(5 * math.sin(f)), 0)
        r["corona"].rotation_euler = (0, math.radians(5 * math.sin(f + 1.0)), 0)
        for s, p in r["orejas"].items():
            p.rotation_euler = (0, math.radians(s * 6 * respira), 0)
        for nombre, (grupo, papel) in r["brazos"].items():
            visible(grupo, nombre == brazo)
            grupo.rotation_euler = (0, math.radians(3.5 * hombro - 2 * respira), 0)
        lg = r["lagrima"]
        visible(lg, tam > 0)
        k = max(tam, 0.01)
        estira = 1.0 + min(caida, 0.3) * 0.6
        lg.scale = (k, k, k * estira)
        # la punta queda en el ojo; al caer baja y se adelanta para no hundirse
        lg.location = r["origen"] + Vector((0.05 * caida, -0.22 * min(caida, 1), -caida))
        for nombre, val in v.items():
            c[nombre].default_value = val
    return aplicar


correr(POSES, modelar, cuadro)
