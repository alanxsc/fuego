"""Geometria y ciclo de render que comparten los animales de FUEGO."""
import argparse
import json
import os
import sys

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector

from estilo import contorno, preparar_escena, render_pose


def nuevo(nombre, bm):
    me = bpy.data.meshes.new(nombre)
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new(nombre, me)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def elipsoide(bm, c, r, rot=(0, 0, 0)):
    m = Matrix.Translation(c) @ Euler(rot).to_matrix().to_4x4() @ Matrix.Diagonal((*r, 1))
    bmesh.ops.create_icosphere(bm, subdivisions=4, radius=1.0, matrix=m)


def tubo(bm, puntos, radios, seg=20):
    """Cadena de esferas entre puntos (capsula que se afina)."""
    for (a, ra), (b, rb) in zip(zip(puntos, radios), zip(puntos[1:], radios[1:])):
        a, b = Vector(a), Vector(b)
        n = max(2, int((b - a).length / (min(ra, rb) * 0.25)) + 1)
        for i in range(n + 1):
            t = i / n
            r = ra + (rb - ra) * t
            bmesh.ops.create_icosphere(bm, subdivisions=3, radius=r,
                                       matrix=Matrix.Translation(a.lerp(b, t)))


def fundir(nombre, bm, mat, voxel=0.028, suave=18, linea=0.052):
    obj = nuevo(nombre, bm)
    bpy.context.view_layer.objects.active = obj
    mod = obj.modifiers.new("remesh", "REMESH")
    mod.mode, mod.voxel_size = "VOXEL", voxel
    s = obj.modifiers.new("suave", "SMOOTH")
    s.factor, s.iterations = 0.6, suave
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(obj.evaluated_get(dg))
    obj.modifiers.clear()
    obj.data = me
    for p in me.polygons:
        p.use_smooth = True
    me.materials.clear()
    me.materials.append(mat)
    if linea:
        contorno(obj, linea)
    return obj


def colgar(obj, padre):
    obj.parent = padre
    obj.matrix_parent_inverse = Matrix.Translation(-padre.location)


def pivote(nombre, pos, padre=None):
    e = bpy.data.objects.new(nombre, None)
    e.location = pos
    bpy.context.scene.collection.objects.link(e)
    bpy.context.view_layer.update()
    if padre:
        colgar(e, padre)
    return e


def mechon(bm, raiz, punta, r):
    raiz, punta = Vector(raiz), Vector(punta)
    medio = raiz.lerp(punta, 0.5) + Vector((0, 0, 0.04))
    tubo(bm, [raiz, medio, punta], [r, r * 0.62, r * 0.18])


def correr(poses, modelar, cuadro, escala=4.9, centro=(0, 0, 2.08)):
    """Renderiza las poses {nombre: (cuadros, fps)} con --salida, --pose y --prueba."""
    ap = argparse.ArgumentParser()
    ap.add_argument("--salida", required=True)
    ap.add_argument("--pose", choices=list(poses))
    ap.add_argument("--prueba", action="store_true")
    a = ap.parse_args(sys.argv[sys.argv.index("--") + 1:])
    os.makedirs(a.salida, exist_ok=True)
    with open(os.path.join(a.salida, "poses.json"), "w") as f:
        json.dump({p: {"cuadros": n, "fps": fps} for p, (n, fps) in poses.items()}, f)
    for pose in [a.pose] if a.pose else poses:
        n = poses[pose][0]
        # (etiqueta, alto del render, puntos a lo alto)
        tamanos = [("prueba", 640, 56)] if a.prueba else [("240", 1120, 62), ("110", 520, 22)]
        for tam, alto, puntos in tamanos:
            preparar_escena(a.salida, alto=alto, escala=escala, centro=centro,
                            paso_puntos=alto / puntos, muestras=8 if a.prueba else 16,
                            puntos=(0.36, 0.75, 0.40) if tam == "110" else (0.20, 0.62, 0.34))
            r = modelar()
            idx = ([1, 3] if a.prueba else range(n))
            render_pose("%s-%s" % (pose, tam), [cuadro(r, pose, i, n) for i in idx])
    print("LISTO")
