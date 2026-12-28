"""Peta de FUEGO (tortuga de tierra del oriente boliviano). Modelo y dos poses.

blender -b -P personajes/peta.py -- --salida resultados/peta/cuadros
Opciones: --pose portada|menu   --prueba (dos cuadros de 640 px por pose)
"""
import math
import os
import sys

import bmesh
import bpy
from mathutils import Euler, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import estilo  # noqa: E402
from estilo import contorno, material_tinta  # noqa: E402
from modelado import (colgar, correr, elipsoide, fundir, nuevo, pivote, tubo)  # noqa: E402

PIEL = "#82963F"
PIEL_CLARA = "#B2BC68"
ROJA = "#D2492C"
AMARILLA = "#E6C55A"
PLACA = "#5A3620"
PLACA_CENTRO = "#B89448"
SURCO = "#22110A"
PANZA = "#E8D59C"
OSCURO = "#1C100C"
UNA = "#EAD9A8"
PAJA = "#EBC98F"
PAJA_OSC = "#BC8450"
CINTA = "#5B2A1C"
HOJA = "#6FBE3A"
NERVIO = "#D6EE9C"
POSES = {"portada": (10, 8), "menu": (8, 8)}  # cuadros, fps


class P:
    """Operaciones de pintura sobre coordenadas de objeto."""

    def __init__(self, g, xyz):
        self.g = g
        self.x, self.y, self.z = xyz[0], xyz[1], xyz[2]

    def elipse(self, cx, cz, rx, rz, ang=0.0):
        g = self.g
        dx, dz = g.mat("SUBTRACT", self.x, cx), g.mat("SUBTRACT", self.z, cz)
        c, s = math.cos(ang), math.sin(ang)
        u = g.mat("ADD", g.mat("MULTIPLY", dx, c), g.mat("MULTIPLY", dz, s))
        v = g.mat("SUBTRACT", g.mat("MULTIPLY", dz, c), g.mat("MULTIPLY", dx, s))
        u, v = g.mat("DIVIDE", u, rx), g.mat("DIVIDE", v, rz)
        return g.mat("LESS_THAN", g.mat("ADD", g.mat("MULTIPLY", u, u), g.mat("MULTIPLY", v, v)), 1.0)

    def y_(self, a, b):
        return self.g.mat("MULTIPLY", a, b)

    def o(self, a, b):
        return self.g.mat("MAXIMUM", a, b)

    def linea(self, valor, ref, grosor):
        g = self.g
        return g.mat("LESS_THAN", g.mat("ABSOLUTE", g.mat("SUBTRACT", valor, ref)), grosor)


def escamas(lista, y_max=0.0):
    """Manchas (x, z, rx, rz, color) con borde oscuro, proyectadas de frente."""
    def pintar(g, xyz, base):
        p = P(g, xyz)
        frente = g.mat("LESS_THAN", p.y, y_max)
        col = base
        for x, z, rx, rz, color in lista:
            col = g.color(p.y_(p.elipse(x, z, rx + 0.022, rz + 0.022), frente), col,
                          estilo.mezcla(PIEL, OSCURO, 0.55))
            col = g.color(p.y_(p.elipse(x, z, rx, rz), frente), col, color)
        return col
    return pintar


def placas(centros):
    """Placas tipo Voronoi en 3D: surco oscuro, centro amarillento y anillo."""
    def pintar(g, xyz, base):
        x, y, z = xyz[0], xyz[1], xyz[2]
        m1, m2 = 100.0, 100.0
        for cx, cy, cz in centros:
            d = None
            for eje, c in ((x, cx), (y, cy), (z, cz)):
                t = g.mat("SUBTRACT", eje, c)
                t = g.mat("MULTIPLY", t, t)
                d = t if d is None else g.mat("ADD", d, t)
            d = g.mat("SQRT", d)
            m2 = g.mat("MINIMUM", m2, g.mat("MAXIMUM", m1, d))
            m1 = g.mat("MINIMUM", m1, d)
        borde = g.mat("SUBTRACT", m2, m1)
        col = g.color(g.mat("LESS_THAN", m1, 0.23), base, "#80582E")
        col = g.color(g.mat("LESS_THAN", m1, 0.14), col, PLACA_CENTRO)
        col = g.color(g.mat("LESS_THAN", borde, 0.085), col, SURCO)
        return col
    return pintar


def pintar_panza(g, xyz, base):
    p = P(g, xyz)
    ax = g.mat("ABSOLUTE", p.x)
    col = base
    m = p.linea(p.x, 0.0, 0.020)
    for z0 in (1.48, 1.12, 0.76):
        curva = g.mat("ADD", z0, g.mat("MULTIPLY", ax, 0.20))
        m = p.o(m, p.linea(p.z, curva, 0.022))
    return g.color(m, col, "#8E6B38")


class Cara:
    def __init__(self):
        self.parametros = {}

    def valor(self, g, nombre, v):
        n = g.a.nodes.new("ShaderNodeValue")
        n.outputs[0].default_value = v
        self.parametros[nombre] = n.outputs[0]
        return n.outputs[0]

    def pintar(self, g, xyz, base):
        p = P(g, xyz)
        x, z = p.x, p.z
        frente = g.mat("LESS_THAN", p.y, -0.15)

        def capa(col, masc, color):
            return g.color(g.mat("MULTIPLY", masc, frente), col, color)

        # escamas rojas y amarillas en frente y cachetes
        col = escamas([(-0.90, 2.72, 0.15, 0.11, ROJA), (0.92, 2.72, 0.15, 0.11, ROJA),
                       (-0.83, 2.46, 0.11, 0.085, AMARILLA), (0.85, 2.46, 0.11, 0.085, AMARILLA),
                       (-1.04, 2.96, 0.09, 0.12, AMARILLA), (1.05, 2.96, 0.09, 0.12, AMARILLA),
                       (-0.13, 3.50, 0.12, 0.085, AMARILLA), (0.13, 3.51, 0.11, 0.08, ROJA)], -0.1)(g, xyz, base)
        # pico apenas marcado
        col = capa(col, p.elipse(0.0, 2.55, 0.54, 0.34), estilo.mezcla(PIEL, PIEL_CLARA, 0.75))
        for s in (-1, 1):
            col = capa(col, p.elipse(s * 0.11, 2.70, 0.034, 0.048, s * 0.5), OSCURO)
        g.limpio = p.y_(p.o(p.elipse(-0.45, 3.03, 0.34, 0.32), p.elipse(0.45, 3.03, 0.34, 0.32)), frente)
        g.limpio = p.o(g.limpio, p.y_(p.elipse(0.0, 2.55, 0.54, 0.34), frente))
        mx = self.valor(g, "mirada_x", 0.0)
        mz = self.valor(g, "mirada_z", 0.0)
        parp = self.valor(g, "parpado", 3.06)
        cerrado = self.valor(g, "cerrado", 0.0)
        ceja = self.valor(g, "ceja", 0.0)
        for s in (-1, 1):
            cx, cz = s * 0.45, 3.02
            ojo = p.elipse(cx, cz, 0.235, 0.235)
            col = capa(col, p.elipse(cx, cz, 0.275, 0.275), estilo.mezcla(PIEL, OSCURO, 0.6))
            col = capa(col, ojo, "#FFF6E0")

            def movil(px, pz, r):
                dx = g.mat("SUBTRACT", g.mat("SUBTRACT", x, px), mx)
                dz = g.mat("SUBTRACT", g.mat("SUBTRACT", z, pz), mz)
                d = g.mat("ADD", g.mat("MULTIPLY", dx, dx), g.mat("MULTIPLY", dz, dz))
                return g.mat("LESS_THAN", d, r * r)

            col = capa(col, p.y_(ojo, movil(cx, cz - 0.055, 0.14)), OSCURO)
            col = capa(col, p.y_(ojo, movil(cx - 0.055, cz - 0.02, 0.046)), "#FFFFFF")
            dx = g.mat("SUBTRACT", x, cx)
            borde = g.mat("ADD", parp, 0.0)
            curva = g.mat("SUBTRACT", g.mat("MULTIPLY", g.mat("MULTIPLY", dx, dx), -3.0), -0.0)
            # cerrado: arco feliz hacia arriba
            borde = g.mat("ADD", borde, g.mat("MULTIPLY", curva, cerrado))
            arriba = p.o(g.mat("GREATER_THAN", z, borde), cerrado)
            col = capa(col, p.y_(p.elipse(cx, cz, 0.25, 0.25), arriba), estilo.mezcla(PIEL, PIEL_CLARA, 0.45))
            col = capa(col, p.y_(p.elipse(cx, cz, 0.285, 0.285), p.linea(z, borde, 0.034)), OSCURO)
            # ceja: la derecha levantada y arqueada
            alta = 1 if s > 0 else 0
            zc = g.mat("ADD", 3.33 + 0.10 * alta, g.mat("MULTIPLY", g.mat("MULTIPLY", dx, dx), -1.6 if alta else -0.3))
            zc = g.mat("ADD", zc, g.mat("MULTIPLY", dx, 0.12 if alta else 0.0))
            zc = g.mat("ADD", zc, g.mat("MULTIPLY", ceja, 0.06 * alta))
            m = p.y_(p.linea(z, zc, 0.042), g.mat("LESS_THAN", g.mat("ABSOLUTE", dx), 0.24))
            col = capa(col, m, OSCURO)
        # sonrisita de superioridad: sube hacia un costado
        boca = self.valor(g, "boca_z", 2.41)
        bx = g.mat("SUBTRACT", x, self.valor(g, "boca_x", 0.0))
        zs = g.mat("ADD", boca, g.mat("MULTIPLY", g.mat("MULTIPLY", bx, bx), 0.55))
        zs = g.mat("ADD", zs, g.mat("MULTIPLY", bx, 0.13))
        m = p.y_(p.linea(z, zs, 0.028), g.mat("LESS_THAN", g.mat("ABSOLUTE", bx), 0.40))
        col = capa(col, m, OSCURO)
        col = capa(col, p.elipse(0.41, 2.55, 0.032, 0.075, -0.5), OSCURO)  # hoyuelo
        abre = self.valor(g, "abre", 0.0)
        hueco = p.y_(p.elipse(-0.08, 2.34, 0.22, 0.15), g.mat("GREATER_THAN", abre, 0.5))
        col = capa(col, hueco, OSCURO)
        lengua = p.y_(p.elipse(-0.08, 2.27, 0.13, 0.065), g.mat("GREATER_THAN", abre, 0.5))
        col = capa(col, lengua, "#C4524A")
        infla = self.valor(g, "infla", 0.0)
        for s in (-1, 1):
            col = capa(col, p.y_(p.elipse(s * 0.63, 2.45, 0.15, 0.085), g.mat("GREATER_THAN", infla, 0.5)), "#E59873")
        return col


def malla(nombre, bm, mats, linea):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    obj = nuevo(nombre, bm)
    for m in mats:
        obj.data.materials.append(m)
    contorno(obj, linea)
    return obj


def sombrero():
    """Sao: perfil de revolucion (copa y ala ancha) con trenzado en anillos."""
    perfil = [(0.02, 0.60), (0.35, 0.59), (0.60, 0.50), (0.72, 0.32), (0.76, 0.17), (0.78, 0.02),
              (1.02, -0.02), (1.20, -0.02), (1.27, -0.02), (1.50, 0.04), (1.52, -0.02),
              (1.20, -0.10), (0.70, -0.09), (0.02, -0.09)]
    seg = 56
    bm = bmesh.new()
    anillos = [[bm.verts.new((r * math.cos(2 * math.pi * i / seg), r * math.sin(2 * math.pi * i / seg), z))
                for i in range(seg)] for r, z in perfil]
    for k in range(len(perfil) - 1):
        for i in range(seg):
            j = (i + 1) % seg
            f = bm.faces.new((anillos[k][i], anillos[k][j], anillos[k + 1][j], anillos[k + 1][i]))
            f.material_index = 2 if k == 4 else 1 if k in (10, 11, 1) else 0
            f.smooth = True
    mats = [material_tinta("paja", PAJA), material_tinta("paja2", PAJA_OSC, sombra=False),
            material_tinta("cinta", CINTA)]
    return malla("sombrero", bm, mats, 0.045)


def lechuga(nombre, centro, ang, mordida):
    """Hoja rizada en el plano XZ; 'ang' apunta del tallo a la punta."""
    centro = Vector(centro)
    ca, sa = math.cos(ang), math.sin(ang)
    n = 120

    def punto(u, v, y):
        return centro + Vector((u * ca - v * sa, y, u * sa + v * ca))

    borde = []
    for i in range(n):
        t = 2 * math.pi * i / n
        k = 1 + (0.0 if mordida and math.cos(t) > 0.4 else 0.05 * math.sin(9 * t) + 0.02 * math.sin(17 * t))
        u, v = 0.56 * math.cos(t) * k, 0.42 * math.sin(t) * k
        if mordida:  # tres dentelladas en la punta
            k = 1.0
            while any(math.hypot(u * k - bu, v * k - bv) < br for bu, bv, br in
                      ((0.56, 0.13, 0.27), (0.54, -0.20, 0.22))):
                k -= 0.02
            u, v = u * k, v * k
        borde.append((u, v, 0.05 * math.sin(7 * t)))
    bm = bmesh.new()
    a = [bm.verts.new(punto(u, v, y - 0.04)) for u, v, y in borde]
    b = [bm.verts.new(punto(u, v, y + 0.04)) for u, v, y in borde]
    bm.faces.new(a)
    bm.faces.new(list(reversed(b)))
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((a[j], a[i], b[i], b[j]))
    hoja = malla(nombre, bm, [material_tinta(nombre + "h", HOJA, sombra=False)], 0.040)
    fin = 0.08 if mordida else 0.40
    bm = bmesh.new()
    nervios = [[(-0.46, 0.035), (fin, 0.0), (-0.46, -0.035)],
               [(-0.22, 0.02), (0.05, 0.21), (-0.14, 0.01)],
               [(-0.20, -0.02), (0.11, -0.22), (-0.11, -0.01)],
               [(-0.10, 0.015), (0.08, 0.13), (-0.02, 0.0)]]
    for tri in nervios:
        bm.faces.new([bm.verts.new(punto(u, v, -0.10)) for u, v in tri])
    nerv = nuevo(nombre + "n", bm)
    nerv.data.materials.append(material_tinta(nombre + "nm", NERVIO, sombra=False))
    return hoja, nerv


def brazo(nombre, s, puntos, mats_escamas):
    """Brazo grueso con mano redonda y tres unas."""
    bm = bmesh.new()
    tubo(bm, puntos, [0.25, 0.23, 0.22])
    mano = Vector(puntos[-1])
    elipsoide(bm, mano, (0.27, 0.25, 0.26))
    objs = [fundir(nombre, bm, mats_escamas, linea=0.048)]
    return objs, mano


def modelar():
    piel = material_tinta("piel", PIEL)
    cara = Cara()
    cabeza_m = material_tinta("cabeza", PIEL, pintura=cara.pintar)

    raiz = pivote("raiz", (0, 0, 0))
    torso = pivote("torso", (0, 0, 0.45), raiz)
    cuello = pivote("cuello", (0, 0, 2.00), raiz)

    # caparazon abombado con placas
    c, r = Vector((0, 0.46, 1.36)), Vector((1.52, 0.84, 1.26))
    centros = []
    for rho, cuantos, fase in ((0.82, 13, 0.0), (0.46, 7, 0.5), (0.0, 1, 0.0)):
        for i in range(cuantos):
            a = 2 * math.pi * (i + fase) / cuantos
            fondo = r.y * math.sqrt(1 - rho * rho)
            for lado in (-1, 1):  # frente y espalda
                centros.append((c.x + r.x * rho * math.cos(a), c.y + lado * fondo,
                                c.z + r.z * rho * math.sin(a)))
    bm = bmesh.new()
    elipsoide(bm, c, r)
    colgar(fundir("caparazon", bm, material_tinta("caparazon", PLACA, pintura=placas(centros)),
                  voxel=0.030, suave=4, linea=0.060), torso)
    # reborde de placas marginales
    ocre = material_tinta("marginal", "#9A7034")
    n = 16
    for i in range(n):
        pts = []
        for k in (0.08, 0.5, 0.92):
            a = 2 * math.pi * (i + k) / n
            pts.append((1.47 * math.cos(a), 0.34, 1.36 + 1.21 * math.sin(a)))
        if pts[1][2] < 0.36:
            continue
        bm = bmesh.new()
        tubo(bm, pts, [0.10, 0.13, 0.10])
        colgar(fundir("marg%d" % i, bm, ocre, voxel=0.022, suave=4, linea=0.030), torso)

    bm = bmesh.new()
    elipsoide(bm, (0, -0.02, 1.12), (0.82, 0.62, 0.80))
    colgar(fundir("tronco", bm, piel), torso)
    bm = bmesh.new()
    elipsoide(bm, (0, -0.42, 1.12), (0.70, 0.34, 0.74))
    barriga = pivote("barriga", (0, -0.40, 1.12), torso)
    colgar(fundir("panza", bm, material_tinta("panza", PANZA, pintura=pintar_panza), suave=6,
                  linea=0.040), barriga)

    # cuello corto con pliegues
    bm = bmesh.new()
    tubo(bm, [(0, -0.08, 1.60), (0, -0.14, 2.35)], [0.46, 0.42])
    colgar(fundir("cogote", bm, piel, linea=0.045), raiz)
    for k, (z, rr) in enumerate(((1.83, 0.56), (2.02, 0.52))):
        bm = bmesh.new()
        elipsoide(bm, (0, -0.12, z), (rr, rr * 0.92, 0.11))
        colgar(fundir("pliegue%d" % k, bm, piel, voxel=0.022, suave=3, linea=0.032), raiz)

    # patas
    una = material_tinta("una", UNA)
    for s in (-1, 1):
        pm = material_tinta("pata%d" % s, PIEL, pintura=escamas([
            (s * 0.55, 0.56, 0.13, 0.085, ROJA), (s * 0.34, 0.37, 0.09, 0.07, AMARILLA),
            (s * 0.70, 0.35, 0.10, 0.075, AMARILLA)], -0.1))
        bm = bmesh.new()
        tubo(bm, [(s * 0.42, -0.02, 0.75), (s * 0.54, -0.10, 0.28)], [0.35, 0.33])
        elipsoide(bm, (s * 0.55, -0.22, 0.22), (0.39, 0.42, 0.23))
        colgar(fundir("pata%d" % s, bm, pm), raiz)
        for k in (-1, 0, 1):
            bm = bmesh.new()
            x = s * 0.55 + k * 0.22
            tubo(bm, [(x, -0.56, 0.16), (x + k * 0.02, -0.70, 0.08)], [0.095, 0.045])
            colgar(fundir("dedo%d%d" % (s, k), bm, una, voxel=0.014, suave=2, linea=0.030), raiz)

    def unas(mano, pref, padre):
        out = []
        for k in (-1, 0, 1):
            bm = bmesh.new()
            a = mano + Vector((k * 0.14, -0.22, -0.05))
            tubo(bm, [a, a + Vector((k * 0.02, -0.08, -0.05))], [0.065, 0.028])
            o = fundir("%su%d" % (pref, k), bm, una, voxel=0.012, suave=2, linea=0.024)
            colgar(o, padre)
            out.append(o)
        return out

    def piel_brazo(nombre, lista):
        return material_tinta(nombre, PIEL, pintura=escamas(lista, 0.0))

    hombros = {}
    for s in (-1, 1):
        hombros[s] = pivote("hombro%d" % s, (s * 0.68, -0.15, 1.66), torso)
    # brazo libre (derecha de la imagen): descansa sobre la panza
    pts = [(0.66, -0.12, 1.66), (1.10, -0.36, 1.26), (0.82, -0.80, 1.00)]
    objs, mano = brazo("brazo_libre", 1, pts, piel_brazo("pbl", [
        (1.04, 1.32, 0.10, 0.085, ROJA), (0.96, 1.08, 0.08, 0.065, AMARILLA)]))
    colgar(objs[0], hombros[1])
    unas(mano, "libre", hombros[1])

    # brazo de la lechuga: tres alturas, se muestra una sola
    gestos = {}
    for nombre, pts, hoja_c, ang in (
            ("bajo", [(-0.66, -0.12, 1.66), (-1.20, -0.45, 1.20), (-1.20, -0.90, 1.45)],
             (-1.28, -1.20, 1.87), math.radians(100)),
            ("medio", [(-0.66, -0.12, 1.66), (-1.25, -0.55, 1.35), (-0.98, -1.12, 1.80)],
             (-0.98, -1.40, 2.12), math.radians(55)),
            ("boca", [(-0.66, -0.12, 1.66), (-1.30, -0.60, 1.55), (-1.08, -1.22, 2.02)],
             (-0.86, -1.42, 2.20), math.radians(24))):
        for mordida in (False, True):
            clave = (nombre, mordida)
            pref = nombre + str(int(mordida))
            objs, mano = brazo(pref, -1, pts, piel_brazo(pref + "p", [
                (-1.14, pts[1][2] + 0.05, 0.10, 0.085, ROJA), (-1.07, pts[1][2] + 0.27, 0.08, 0.065, AMARILLA)]))
            colgar(objs[0], hombros[-1])
            lista = objs + unas(mano, pref, hombros[-1])
            for o in lechuga(pref + "l", hoja_c, ang, mordida):
                colgar(o, hombros[-1])
                lista.append(o)
            gestos[clave] = lista

    # cabeza grande y redonda
    bm = bmesh.new()
    elipsoide(bm, (0, -0.06, 2.93), (1.17, 0.98, 0.90))
    elipsoide(bm, (0, -0.10, 2.70), (1.14, 0.90, 0.68))
    elipsoide(bm, (0, -0.62, 2.54), (0.62, 0.46, 0.38))  # hocico romo
    cabeza = fundir("cabeza", bm, cabeza_m, voxel=0.024, suave=22)
    colgar(cabeza, cuello)

    # sombrero ladeado, echado hacia atras
    s = sombrero()
    s.location = (0.10, 0.08, 3.77)
    s.rotation_euler = Euler((math.radians(-3), math.radians(13), 0))
    bpy.context.view_layer.update()
    mundo = s.matrix_world.copy()
    s.data.transform(mundo)
    s.location, s.rotation_euler = (0, 0, 0), (0, 0, 0)
    colgar(s, cuello)

    return {"alto_cuello": cuello.location.z, "raiz": raiz, "torso": torso, "cuello": cuello,
            "barriga": barriga, "hombros": hombros, "gestos": gestos,
            "base_hombro": {s: h.location.z for s, h in hombros.items()}, "cara": cara.parametros}


def cuadro(r, pose, i, n):
    def aplicar():
        f = 2 * math.pi * i / n
        respira = 0.5 - 0.5 * math.cos(f)
        v = {"parpado": 3.07, "boca_z": 2.41, "boca_x": 0.0, "abre": 0.0, "infla": 0.0,
             "mirada_x": 0.0, "mirada_z": 0.0, "cerrado": 0.0, "ceja": 0.0}
        r["torso"].scale = (1 + 0.035 * respira, 1 + 0.025 * respira, 1 + 0.040 * respira)
        r["barriga"].scale = (1 + 0.07 * respira, 1 + 0.08 * respira, 1 + 0.05 * respira)
        for s, h in r["hombros"].items():
            h.location.z = r["base_hombro"][s] + 0.07 * respira
        gesto = ("bajo", False)
        if pose == "portada":
            r["raiz"].rotation_euler = (0, 0, math.radians(26))
            # estira apenas el cuello
            r["cuello"].location.z = r["alto_cuello"] - 0.07 + 0.24 * respira
            r["cuello"].rotation_euler = (math.radians(-19 - 7 * respira), math.radians(-7 + 5 * math.sin(f)),
                                          math.radians(7 + 10 * math.sin(f)))
            v.update(mirada_x=0.055, mirada_z=0.060, parpado=3.075, ceja=respira)
            v["parpado"] = {5: 2.98, 6: 2.90, 7: 2.98}.get(i, v["parpado"])
            v["cerrado"] = 1.0 if i == 6 else 0.0
        else:
            r["raiz"].rotation_euler = (0, 0, 0)
            # sube la hoja, muerde, baja y mastica
            alto, mordida, abre, masca, feliz = [
                ("bajo", False, 0, 0, 0), ("medio", False, 0, 0, 0), ("boca", False, 1, 0, 0),
                ("boca", True, 0, -1, 1), ("medio", True, 0, 1, 1), ("bajo", True, 0, -1, 1),
                ("bajo", True, 0, 1, 1), ("bajo", True, 0, 0, 0)][i % 8]
            gesto = (alto, mordida)
            r["cuello"].location.z = r["alto_cuello"] + 0.04 * respira - 0.05 * max(masca, 0)
            r["cuello"].rotation_euler = (math.radians(-6 + 4 * abre + 3 * max(masca, 0)),
                                          math.radians(-4 - 5 * feliz - 3 * masca), 0)
            v.update(abre=float(abre), infla=1.0 if masca else 0.0, cerrado=float(feliz),
                     boca_x=0.09 * masca, boca_z=2.41 - 0.06 * max(masca, 0) + 0.03 * max(-masca, 0),
                     ceja=1.0 if i == 1 else 0.0)
            if feliz:
                v["parpado"] = 3.03
            if abre:
                v["parpado"] = 3.12
        for clave, objs in r["gestos"].items():
            for o in objs:
                o.hide_render = o.hide_viewport = clave != gesto
        for nombre, val in v.items():
            r["cara"][nombre].default_value = val
    return aplicar


correr(POSES, modelar, cuadro)
