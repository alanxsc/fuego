"""Jucumari (oso de anteojos) de FUEGO. Modelo desde cero y dos poses.

blender -b -P personajes/jucumari.py -- --salida resultados/jucumari/cuadros
Opciones: --pose portada|menu   --prueba (dos cuadros de 640 px por pose)
"""
import math
import os
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import estilo  # noqa: E402
from estilo import contorno, material_tinta  # noqa: E402
from modelado import (colgar, correr, elipsoide, fundir, nuevo, pivote, tubo, mechon)  # noqa: E402

PELO = "#4B414E"      # negro azulado, deja leer sombra y puntos
PELO_LUZ = "#665866"  # parpados y orejas por dentro
CREMA = "#F4DEB4"
HOCICO = "#E9C998"
OSCURO = "#160E10"
UNA = "#E9D9B8"
CACHETE = "#D9756B"
POSES = {"portada": (10, 8), "menu": (8, 8)}  # cuadros, fps


# ---------- pintura (proyectada de frente, plano XZ) ----------
def herramientas_pintura(g, xyz):
    x, y, z = xyz[0], xyz[1], xyz[2]
    # borde irregular de las manchas
    xi = g.mat("ADD", x, g.mat("MULTIPLY", g.mat("SINE", g.mat("MULTIPLY", z, 15.0)), 0.028))
    zi = g.mat("ADD", z, g.mat("MULTIPLY", g.mat("SINE", g.mat("MULTIPLY", x, 17.0)), 0.028))

    def elipse(cx, cz, rx, rz, ang=0.0, rugoso=False):
        dx = g.mat("SUBTRACT", xi if rugoso else x, cx)
        dz = g.mat("SUBTRACT", zi if rugoso else z, cz)
        c, s = math.cos(ang), math.sin(ang)
        u = g.mat("ADD", g.mat("MULTIPLY", dx, c), g.mat("MULTIPLY", dz, s))
        v = g.mat("SUBTRACT", g.mat("MULTIPLY", dz, c), g.mat("MULTIPLY", dx, s))
        u, v = g.mat("DIVIDE", u, rx), g.mat("DIVIDE", v, rz)
        d = g.mat("ADD", g.mat("MULTIPLY", u, u), g.mat("MULTIPLY", v, v))
        return g.mat("LESS_THAN", d, 1.0)

    def o(*a):
        r = a[0]
        for b in a[1:]:
            r = g.mat("MAXIMUM", r, b)
        return r

    frente = g.mat("LESS_THAN", y, -0.15)

    def capa(col, masc, color):
        return g.color(g.mat("MULTIPLY", masc, frente), col, color)

    return elipse, o, capa, frente


def pechera(g, xyz, base):
    elipse, o, capa, _ = herramientas_pintura(g, xyz)
    mancha = o(elipse(0.0, 1.78, 0.34, 0.50, 0.0, True),
               elipse(-0.20, 1.55, 0.50, 0.27, 0.35, True),
               elipse(0.24, 1.50, 0.34, 0.20, -0.5, True),
               elipse(-0.10, 1.25, 0.20, 0.30, -0.25, True))
    return capa(base, mancha, CREMA)


class Cara:
    def __init__(self):
        self.parametros = {}

    def valor(self, g, nombre, v):
        n = g.a.nodes.new("ShaderNodeValue")
        n.outputs[0].default_value = v
        self.parametros[nombre] = n.outputs[0]
        return n.outputs[0]

    def pintar(self, g, xyz, base):
        x, z = xyz[0], xyz[2]
        elipse, o, capa, frente = herramientas_pintura(g, xyz)

        def y_(a, b):
            return g.mat("MULTIPLY", a, b)

        col = base
        for s in (-1, 1):  # orejas por dentro
            col = capa(col, elipse(s * 1.02, 3.52, 0.19, 0.19), PELO_LUZ)
        # anteojos crema: izquierdo grueso con lengua a la frente, derecho fino y caido
        anteojos = o(
            elipse(-0.50, 2.85, 0.50, 0.48, 0.25, True),
            elipse(-0.22, 3.28, 0.13, 0.30, -0.55, True),
            elipse(0.51, 2.81, 0.43, 0.41, -0.2, True),
            elipse(0.82, 2.62, 0.28, 0.14, -0.7, True),
            # bajan por el hocico y la garganta hacia el pecho
            elipse(-0.36, 2.42, 0.34, 0.46, -0.25, True),
            elipse(0.35, 2.44, 0.28, 0.44, 0.25, True),
            elipse(0.0, 1.98, 0.44, 0.40, 0.0, True))
        col = capa(col, anteojos, CREMA)
        col = capa(col, o(elipse(-0.47, 2.83, 0.32, 0.31, 0.2, True),
                          elipse(0.48, 2.81, 0.31, 0.30, -0.2, True)), PELO)
        col = capa(col, elipse(0.0, 2.36, 0.52, 0.37), HOCICO)
        g.limpio = y_(o(elipse(-0.45, 2.82, 0.30, 0.30), elipse(0.46, 2.82, 0.30, 0.30),
                        elipse(0.0, 2.36, 0.42, 0.30)), frente)
        g.ojos = y_(o(elipse(-0.44, 2.83, 0.235, 0.235), elipse(0.44, 2.83, 0.235, 0.235)), frente)
        self.grafo = g
        mx = self.valor(g, "mirada_x", 0.0)
        mz = self.valor(g, "mirada_z", 0.0)
        parp = self.valor(g, "parpado", 2.89)
        cerrado = self.valor(g, "cerrado", 0.0)
        for s in (-1, 1):
            cx, cz = s * 0.44, 2.83
            ojo = elipse(cx, cz, 0.200, 0.200)
            col = capa(col, elipse(cx, cz, 0.232, 0.232), OSCURO)
            col = capa(col, ojo, "#FFF6E0")

            def movil(px, pz, r):
                dx = g.mat("SUBTRACT", g.mat("SUBTRACT", x, px), mx)
                dz = g.mat("SUBTRACT", g.mat("SUBTRACT", z, pz), mz)
                d = g.mat("ADD", g.mat("MULTIPLY", dx, dx), g.mat("MULTIPLY", dz, dz))
                return g.mat("LESS_THAN", d, r * r)

            col = capa(col, y_(ojo, movil(cx - s * 0.015, cz - 0.045, 0.132)), OSCURO)
            col = capa(col, y_(ojo, movil(cx - 0.06, cz + 0.0, 0.044)), "#FFFFFF")
            borde = g.mat("SUBTRACT", parp, g.mat("MULTIPLY", g.mat("SUBTRACT", x, cx), s * 0.10))
            dx = g.mat("SUBTRACT", x, cx)
            curva = g.mat("SUBTRACT", g.mat("MULTIPLY", g.mat("MULTIPLY", dx, dx), -3.0), -0.07)
            borde = g.mat("ADD", borde, g.mat("MULTIPLY", g.mat("SUBTRACT", curva, 0.0), cerrado))
            arriba = o(g.mat("GREATER_THAN", z, borde), cerrado)
            col = capa(col, y_(elipse(cx, cz, 0.224, 0.224), arriba), PELO_LUZ)
            # cerrado: arco contento en crema sobre el parpado
            raya = g.mat("LESS_THAN", g.mat("ABSOLUTE", g.mat("SUBTRACT", z, borde)), 0.034)
            raya = y_(elipse(cx, cz, 0.235, 0.235), raya)
            col = capa(col, raya, g.color(cerrado, OSCURO, CREMA))
        # media sonrisa: arco corrido hacia un lado y comisura levantada
        boca = self.valor(g, "boca_z", 2.50)
        bx = g.mat("SUBTRACT", x, 0.04)
        dz = g.mat("SUBTRACT", z, g.mat("ADD", boca, g.mat("MULTIPLY", bx, 0.22)))
        d = g.mat("SQRT", g.mat("ADD", g.mat("MULTIPLY", bx, bx), g.mat("MULTIPLY", dz, dz)))
        anillo = g.mat("LESS_THAN", g.mat("ABSOLUTE", g.mat("SUBTRACT", d, 0.34)), 0.030)
        col = capa(col, y_(anillo, g.mat("LESS_THAN", dz, -0.22)), OSCURO)
        col = capa(col, elipse(0.0, 2.37, 0.020, 0.13), OSCURO)
        for s in (-1, 1):
            col = capa(col, elipse(s * 0.79, 2.40, 0.19, 0.105), CACHETE)
        return col


# ---------- objetos ----------
def cilindro(nombre, z0, z1, r0, r1, color, sombra=True, linea=0.0):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=48, radius1=r0, radius2=r1, depth=z1 - z0,
                          matrix=Matrix.Translation((0, 0, (z0 + z1) / 2)))
    obj = nuevo(nombre, bm)
    obj.data.materials.append(material_tinta(nombre, color, sombra=sombra))
    if linea:
        contorno(obj, linea)
    return obj


def chopp():
    """Chopp con el origen en el centro. Devuelve (pivote, pivote de la espuma)."""
    g = pivote("vaso", (0, 0, 0))
    partes = [
        cilindro("base", -0.50, -0.37, 0.335, 0.335, "#FFF1C4", linea=0.040),
        cilindro("cerveza", -0.37, 0.30, 0.315, 0.345, "#F3B529", linea=0.040),
        cilindro("vidrio", 0.30, 0.43, 0.345, 0.355, "#FFE7A0", linea=0.040),
    ]
    for x, ancho in ((-0.17, 0.038), (-0.07, 0.016)):
        bm = bmesh.new()
        elipsoide(bm, (x, -0.325, -0.04), (ancho, 0.03, 0.30))
        o = nuevo("reflejo", bm)
        o.data.materials.append(material_tinta("reflejo", "#FFF6D0", sombra=False))
        partes.append(o)
    bm = bmesh.new()  # asa gruesa de vidrio
    tubo(bm, [(0.30, 0, 0.25), (0.55, 0, 0.24), (0.61, 0, 0.0), (0.54, 0, -0.24), (0.30, 0, -0.27)],
         [0.075] * 5, seg=16)
    partes.append(fundir("asa", bm, material_tinta("asa", "#FFE7A0"), voxel=0.016, suave=4, linea=0.036))
    for p in partes:
        colgar(p, g)
    espuma_p = pivote("espuma", (0, 0, 0.43), g)
    bm = bmesh.new()
    for c, r in (((-0.22, -0.05, 0.50), 0.17), ((0.02, -0.08, 0.57), 0.21), ((0.23, -0.04, 0.50), 0.16),
                 ((0.0, 0.10, 0.52), 0.22), ((-0.08, -0.02, 0.45), 0.26), ((0.12, 0.0, 0.45), 0.25)):
        elipsoide(bm, c, (r, r, r * 0.92))
    # chorretes que rebalsan
    tubo(bm, [(-0.29, -0.20, 0.45), (-0.285, -0.26, 0.20)], [0.085, 0.060])
    tubo(bm, [(0.20, -0.29, 0.44), (0.20, -0.32, 0.31)], [0.075, 0.052])
    colgar(fundir("espuma", bm, material_tinta("espuma", "#FFF3D4"), voxel=0.018, suave=4, linea=0.038),
           espuma_p)
    return g, espuma_p


def brazo(nombre, pelo, una, puntos, radios, mano):
    """Brazo grueso que termina en la zarpa que agarra el asa. Devuelve sus piezas."""
    bm = bmesh.new()
    tubo(bm, puntos + [mano], radios)
    partes = [fundir("brazo" + nombre, bm, pelo)]
    m = Vector(mano)
    bm = bmesh.new()
    elipsoide(bm, m + Vector((0.04, -0.02, 0)), (0.23, 0.23, 0.25))
    partes.append(fundir("zarpa" + nombre, bm, pelo, suave=6, linea=0.042))
    for k in (-1, 0, 1):  # dedos que abrazan el asa, con garra corta
        a = m + Vector((0.03, -0.17, k * 0.14))
        bm = bmesh.new()
        tubo(bm, [a, a + Vector((-0.19, -0.09, 0))], [0.078, 0.066])
        partes.append(fundir("dedo%s%d" % (nombre, k), bm, pelo, voxel=0.014, suave=2, linea=0.028))
        bm = bmesh.new()
        tubo(bm, [a + Vector((-0.20, -0.11, 0)), a + Vector((-0.30, -0.10, -0.03))], [0.050, 0.014])
        partes.append(fundir("garra%s%d" % (nombre, k), bm, una, voxel=0.010, suave=1, linea=0.024))
    return partes


# Posiciones de la mano: centro del vaso, giro del vaso (grados), codo
GESTO = {
    "bajo": ((0.82, -1.12, 1.30), 4, (1.52, -0.30, 1.12)),
    "medio": ((1.22, -1.12, 1.68), 9, (1.66, -0.35, 1.25)),
    "alto": ((1.55, -0.95, 2.42), 17, (1.80, -0.30, 1.62)),
    "boca": ((0.42, -1.62, 2.02), -44, (1.50, -0.80, 1.40)),
}


def mano_de(clave):
    c, giro, _ = GESTO[clave]
    return Vector(c) + Matrix.Rotation(math.radians(giro), 3, "Y") @ Vector((0.60, 0.0, 0.0))


# ---------- personaje ----------
def modelar():
    pelo = material_tinta("pelo", PELO)
    cara = Cara()
    piel = material_tinta("cabeza", PELO, pintura=cara.pintar)
    # sin brillo calido sobre los ojos: aclaraba las pupilas
    for nodo in piel.node_tree.nodes:
        if nodo.bl_idname == "ShaderNodeMix" and nodo.blend_type == "SCREEN":
            g = cara.grafo
            fuerza = nodo.inputs[0].links[0].from_socket
            piel.node_tree.links.new(g.mat("MULTIPLY", fuerza, g.mat("SUBTRACT", 1.0, g.ojos)), nodo.inputs[0])
    pecho = material_tinta("pecho", PELO, pintura=pechera)
    nariz_m = material_tinta("nariz", "#22151A")
    una = material_tinta("una", UNA)

    raiz = pivote("raiz", (0, 0, 0))
    torso = pivote("torso", (0, 0, 0.45), raiz)
    cuello = pivote("cuello", (0, 0, 1.95), raiz)

    # tronco de huevo, ancho: es el mas corpulento
    bm = bmesh.new()
    elipsoide(bm, (0, 0.02, 1.12), (1.10, 0.82, 0.86))
    elipsoide(bm, (0, 0.04, 1.62), (0.92, 0.68, 0.62))
    colgar(fundir("tronco", bm, pecho), torso)
    # patas cortas y gordas, con garras
    for s in (-1, 1):
        bm = bmesh.new()
        tubo(bm, [(s * 0.55, 0.0, 0.75), (s * 0.64, -0.08, 0.32)], [0.45, 0.37])
        elipsoide(bm, (s * 0.68, -0.30, 0.23), (0.43, 0.52, 0.23))
        colgar(fundir("pata%d" % s, bm, pelo), raiz)
        for k in (-1, 0, 1):
            bm = bmesh.new()
            x = s * 0.68 + k * 0.21
            tubo(bm, [(x, -0.73, 0.19), (x + k * 0.02, -0.88, 0.09)], [0.070, 0.022])
            colgar(fundir("una%d%d" % (s, k), bm, una, voxel=0.012, suave=1, linea=0.028), raiz)
    # brazo libre
    libre = pivote("libre", (-0.82, -0.05, 1.78), torso)
    bm = bmesh.new()
    tubo(bm, [(-0.76, -0.02, 1.80), (-1.30, -0.22, 1.28), (-1.34, -0.45, 0.82)], [0.33, 0.31, 0.29])
    colgar(fundir("brazo_libre", bm, pelo), libre)
    for k in (-1, 0, 1):
        bm = bmesh.new()
        x = -1.34 + k * 0.17
        tubo(bm, [(x, -0.68, 0.66), (x + k * 0.03, -0.76, 0.50)], [0.068, 0.022])
        colgar(fundir("garra_libre%d" % k, bm, una, voxel=0.012, suave=1, linea=0.028), libre)
    # brazo del chopp: una version por posicion, se muestra una sola
    brazos = {}
    for clave, (_, _, codo) in GESTO.items():
        p = pivote("brazo_" + clave, (0, 0, 0), raiz)
        partes = brazo(clave, pelo, una, [(0.76, -0.02, 1.80), codo], [0.34, 0.29, 0.22], tuple(mano_de(clave)))
        for o in partes:
            colgar(o, p)
        brazos[clave] = (p, partes)
    vaso, espuma = chopp()
    colgar(vaso, raiz)

    # cabeza enorme y redonda
    bm = bmesh.new()
    elipsoide(bm, (0, 0, 2.78), (1.24, 0.98, 1.00))
    elipsoide(bm, (0, -0.02, 2.50), (1.34, 0.92, 0.70))
    elipsoide(bm, (0, -0.68, 2.36), (0.54, 0.50, 0.38))  # hocico corto
    for s in (-1, 1):
        elipsoide(bm, (s * 1.02, -0.12, 3.52), (0.36, 0.22, 0.36))  # orejas redondas
        mechon(bm, (s * 1.05, -0.12, 2.35), (s * 1.50, -0.08, 2.14), 0.24)
    mechon(bm, (0.0, -0.25, 3.62), (0.24, -0.34, 3.98), 0.17)
    cabeza = fundir("cabeza", bm, piel, voxel=0.024, suave=18)
    colgar(cabeza, cuello)

    def frente(x, z):
        hit, p, _, _ = cabeza.ray_cast((x, -6, z), (0, 1, 0))
        return p.y if hit else -0.95

    ny = frente(0, 2.54)
    bm = bmesh.new()
    elipsoide(bm, (0, ny - 0.01, 2.55), (0.27, 0.16, 0.135))
    elipsoide(bm, (0, ny - 0.01, 2.48), (0.15, 0.14, 0.12))
    colgar(fundir("nariz", bm, nariz_m, voxel=0.014, suave=3, linea=0.020), cuello)
    bm = bmesh.new()
    elipsoide(bm, (-0.10, ny - 0.165, 2.60), (0.075, 0.02, 0.034), (0, -0.25, 0))
    brillo = nuevo("brillo", bm)
    brillo.data.materials.append(material_tinta("brillo", "#B7A2B0", sombra=False))
    colgar(brillo, cuello)
    # bigote de espuma
    bm = bmesh.new()
    for x, z, r in ((-0.33, 2.27, 0.075), (-0.23, 2.32, 0.11), (-0.09, 2.34, 0.12), (0.07, 2.34, 0.12),
                    (0.21, 2.32, 0.11), (0.32, 2.28, 0.075)):
        elipsoide(bm, (x, frente(x, z) - 0.02, z), (r, r * 0.8, r * 0.85))
    bigote = fundir("bigote", bm, material_tinta("bigote", "#FFF3D4"), voxel=0.014, suave=3, linea=0.028)
    colgar(bigote, cuello)

    return {"alto_cuello": cuello.location.z, "raiz": raiz, "torso": torso, "cuello": cuello,
            "libre": libre, "base_libre": libre.location.z, "brazos": brazos, "vaso": vaso,
            "espuma": espuma, "bigote": bigote, "cara": cara.parametros}


# ---------- poses ----------
def cuadro(r, pose, i, n):
    def aplicar():
        f = 2 * math.pi * i / n
        respira = 0.5 - 0.5 * math.cos(f)
        v = {"parpado": 2.905, "boca_z": 2.50, "mirada_x": 0.0, "mirada_z": 0.0, "cerrado": 0.0}
        r["torso"].scale = (1 + 0.04 * respira, 1 + 0.03 * respira, 1 + 0.045 * respira)
        r["libre"].location.z = r["base_libre"] + 0.085 * respira
        r["libre"].rotation_euler = (0, math.radians(3.5 * respira), 0)
        bigote, espuma, sube, extra = False, (0.0, 1.0), 0.085 * respira, 0.0
        if pose == "portada":
            gesto = "bajo"
            # levanta apenas el vaso
            alza = (0, 0, 0.25, 0.65, 1.0, 1.0, 1.0, 0.65, 0.25, 0)[i % 10]
            sube += 0.27 * alza
            extra = 10 * alza
            espuma = (math.radians(6 * math.sin(2 * f)), 1.0 + 0.06 * alza)
            giro = math.sin(f)
            r["raiz"].rotation_euler = (0, 0, math.radians(-17))
            r["cuello"].location.z = r["alto_cuello"] - 0.05 + 0.09 * respira
            r["cuello"].rotation_euler = (math.radians(-24 - 4 * respira), math.radians(7 - 4 * giro),
                                          math.radians(-3 - 8 * giro))
            v.update(mirada_x=-0.055, mirada_z=0.070, parpado=2.945)
            v["parpado"] = {5: 2.81, 7: 2.82}.get(i, v["parpado"])
            v["cerrado"] = 1.0 if i == 6 else 0.0
        else:
            # brindis, sorbo, bigote
            gesto = ("bajo", "medio", "alto", "alto", "boca", "boca", "bajo", "bajo")[i % 8]
            espuma = [(0, 1.0), (-14, 1.05), (18, 1.22), (-12, 1.14), (0, 0.8), (0, 0.7),
                      (8, 0.85), (-4, 0.95)][i % 8]
            espuma = (math.radians(espuma[0]), espuma[1])
            bigote = i in (6, 7)
            r["raiz"].rotation_euler = (0, 0, 0)
            r["cuello"].location.z = r["alto_cuello"] + 0.05 * respira + (0.08 if i in (2, 3) else 0)
            inclina = (0, 2, 7, 8, -9, -12, 3, 4)[i % 8]
            r["cuello"].rotation_euler = (math.radians({4: -6, 5: -10}.get(i, 0)), math.radians(inclina),
                                          0)
            v["parpado"] = {1: 2.93, 2: 2.95, 3: 2.95}.get(i, v["parpado"])
            v["cerrado"] = 1.0 if i in (4, 5, 6) else 0.0
            if i in (2, 3):
                v["boca_z"] = 2.47
            if gesto != "bajo":
                sube = 0.04 if i == 3 else 0.0
        for clave, (p, partes) in r["brazos"].items():
            p.location.z = sube if clave == gesto else 0.0
            for o in partes:
                o.hide_render = clave != gesto
        centro, giro_v, _ = GESTO[gesto]
        r["vaso"].location = Vector(centro) + Vector((0, 0, sube))
        r["vaso"].rotation_euler = (0, math.radians(giro_v + (extra if pose == "portada" else 0)), 0)
        r["espuma"].rotation_euler = (0, espuma[0], 0)
        r["espuma"].scale = (1, 1, espuma[1])
        r["bigote"].hide_render = not bigote
        for nombre, val in v.items():
            r["cara"][nombre].default_value = val
    return aplicar


correr(POSES, modelar, cuadro, escala=5.1, centro=(0, 0, 2.05))
