"""Estilo comun de los personajes FUEGO: tinta plana, puntos, contorno y render.

No usa luces: el tono sale de la normal contra una direccion de luz fija,
asi los colores son exactos y funciona igual sin ventana.
"""
import math
import os

import bpy
from mathutils import Vector

# Luz calida desde arriba a la izquierda (la camara mira hacia +Y).
LUZ = Vector((-0.62, -0.55, 0.56)).normalized()
NEGRO = "#0E0A09"
_conf = {"salida": "resultados", "alto": 960, "paso": 16.0}


def lineal(hexa):
    """'#RRGGBB' a RGBA lineal."""
    c = [int(hexa[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c) + (1.0,)


def mezcla(a, b, t):
    pa = [int(a[i:i + 2], 16) for i in (1, 3, 5)]
    pb = [int(b[i:i + 2], 16) for i in (1, 3, 5)]
    return "#%02X%02X%02X" % tuple(round(x + (y - x) * t) for x, y in zip(pa, pb))


def preparar_escena(salida, alto=960, ancho=None, escala=4.6, centro=(0, 0, 2.0),
                    paso_puntos=None, muestras=16,
                    puntos=(0.20, 0.62, 0.34)):
    """Escena vacia, camara ortografica, fondo transparente, color Standard.

    escala: unidades de mundo que entran a lo alto. paso_puntos: px entre puntos.
    puntos: (umbral de luz donde empiezan, crecimiento, radio maximo en celdas).
    Una pintura puede fijar grafo.limpio (mascara) para dejar zonas sin sombra.
    """
    bpy.ops.wm.read_factory_settings(use_empty=True)
    esc = bpy.context.scene
    ancho = ancho or alto
    _conf.update(salida=salida, alto=alto, paso=paso_puntos or alto / 62, puntos=puntos)
    try:
        esc.render.engine = "BLENDER_EEVEE"
    except TypeError:
        esc.render.engine = "BLENDER_EEVEE_NEXT"
    esc.render.resolution_x, esc.render.resolution_y = ancho, alto
    esc.render.film_transparent = True
    esc.render.image_settings.file_format = "PNG"
    esc.render.image_settings.color_mode = "RGBA"
    esc.render.dither_intensity = 0.0
    esc.render.filter_size = 1.2
    esc.eevee.taa_render_samples = muestras
    esc.view_settings.view_transform = "Standard"
    cam = bpy.data.cameras.new("camara")
    cam.type = "ORTHO"
    cam.ortho_scale = escala * max(1.0, ancho / alto)
    obj = bpy.data.objects.new("camara", cam)
    elev = math.radians(6)
    obj.location = Vector(centro) + Vector((0, -math.cos(elev), math.sin(elev))) * 20
    obj.rotation_euler = (math.radians(90) - elev, 0, 0)
    esc.collection.objects.link(obj)
    esc.camera = obj
    return esc


class Grafo:
    """Atajo para armar nodos matematicos."""

    def __init__(self, arbol):
        self.a = arbol

    def mat(self, op, x, y=None):
        n = self.a.nodes.new("ShaderNodeMath")
        n.operation = op
        for i, v in enumerate((x, y)):
            if v is None:
                continue
            if isinstance(v, (int, float)):
                n.inputs[i].default_value = v
            else:
                self.a.links.new(v, n.inputs[i])
        return n.outputs[0]

    def color(self, fac, a, b):
        n = self.a.nodes.new("ShaderNodeMix")
        n.data_type = "RGBA"
        ent = [s for s in n.inputs if s.type == "RGBA"]
        if isinstance(fac, (int, float)):
            n.inputs[0].default_value = fac
        else:
            self.a.links.new(fac, n.inputs[0])
        for s, v in zip(ent, (a, b)):
            if isinstance(v, str):
                s.default_value = lineal(v)
            else:
                self.a.links.new(v, s)
        return next(s for s in n.outputs if s.type == "RGBA")


def material_tinta(nombre, color, pintura=None, sombra=True):
    """Material de 3 tonos planos con trama de puntos en el lado oscuro.

    pintura(grafo, xyz, color_socket_o_hex) permite dibujar encima del color base
    (antifaz, ojos, boca) antes de aplicar la luz. xyz son coordenadas de objeto.
    """
    m = bpy.data.materials.new(nombre)
    m.use_nodes = True
    arbol = m.node_tree
    arbol.nodes.clear()
    g = Grafo(arbol)
    base = color
    if pintura:
        tc = arbol.nodes.new("ShaderNodeTexCoord")
        sep = arbol.nodes.new("ShaderNodeSeparateXYZ")
        arbol.links.new(tc.outputs["Object"], sep.inputs[0])
        base = pintura(g, sep.outputs, color)
    if isinstance(base, str):
        rgb = arbol.nodes.new("ShaderNodeRGB")
        rgb.outputs[0].default_value = lineal(base)
        base = rgb.outputs[0]

    def tenir(col, tinte, fuerza):
        n = arbol.nodes.new("ShaderNodeMix")
        n.data_type, n.blend_type = "RGBA", "MULTIPLY"
        n.inputs[0].default_value = fuerza
        ent = [s for s in n.inputs if s.type == "RGBA"]
        arbol.links.new(col, ent[0])
        ent[1].default_value = lineal(tinte)
        return next(s for s in n.outputs if s.type == "RGBA")

    if sombra:
        geo = arbol.nodes.new("ShaderNodeNewGeometry")
        dot = arbol.nodes.new("ShaderNodeVectorMath")
        dot.operation = "DOT_PRODUCT"
        arbol.links.new(geo.outputs["Normal"], dot.inputs[0])
        dot.inputs[1].default_value = LUZ
        ndl = dot.outputs["Value"]
        if getattr(g, "limpio", None):
            ndl = g.mat("MAXIMUM", ndl, g.mat("SUBTRACT", g.mat("MULTIPLY", g.limpio, 2.0), 1.4))
        luz = g.mat("GREATER_THAN", ndl, 0.90)      # brillo calido
        osc = g.mat("LESS_THAN", ndl, 0.10)         # lado contrario
        col = base
        claro = arbol.nodes.new("ShaderNodeMix")
        claro.data_type, claro.blend_type = "RGBA", "SCREEN"
        arbol.links.new(g.mat("MULTIPLY", luz, 0.11), claro.inputs[0])
        ent = [s for s in claro.inputs if s.type == "RGBA"]
        arbol.links.new(col, ent[0])
        ent[1].default_value = lineal("#FFC982")
        col = next(s for s in claro.outputs if s.type == "RGBA")
        col = g.color(osc, col, tenir(col, "#BC8A80", 1.0))
        # puntos: grilla a 45 grados en pixeles de pantalla
        win = arbol.nodes.new("ShaderNodeTexCoord").outputs["Window"]
        sep = arbol.nodes.new("ShaderNodeSeparateXYZ")
        arbol.links.new(win, sep.inputs[0])
        esc = bpy.context.scene.render
        px = g.mat("MULTIPLY", sep.outputs[0], esc.resolution_x)
        py = g.mat("MULTIPLY", sep.outputs[1], esc.resolution_y)
        k = 0.7071 / _conf["paso"]
        u = g.mat("MULTIPLY", g.mat("ADD", px, py), k)
        v = g.mat("MULTIPLY", g.mat("SUBTRACT", px, py), k)
        du = g.mat("SUBTRACT", g.mat("FRACT", u), 0.5)
        dv = g.mat("SUBTRACT", g.mat("FRACT", v), 0.5)
        dist = g.mat("SQRT", g.mat("ADD", g.mat("MULTIPLY", du, du), g.mat("MULTIPLY", dv, dv)))
        # radio crece hacia lo oscuro
        rad = g.mat("MINIMUM", g.mat("MAXIMUM", g.mat("MULTIPLY", g.mat("SUBTRACT", _conf["puntos"][0], ndl), _conf["puntos"][1]), 0.0), _conf["puntos"][2])
        punto = g.mat("LESS_THAN", dist, rad)
        col = g.color(punto, col, tenir(col, "#7A4A48", 1.0))
    else:
        col = base
    em = arbol.nodes.new("ShaderNodeEmission")
    out = arbol.nodes.new("ShaderNodeOutputMaterial")
    arbol.links.new(col, em.inputs["Color"])
    arbol.links.new(em.outputs[0], out.inputs["Surface"])
    return m


def contorno(obj, grosor):
    """Contorno negro por casco invertido."""
    m = bpy.data.materials.get("contorno")
    if not m:
        m = material_tinta("contorno", NEGRO, sombra=False)
        m.use_backface_culling = True
        m.use_backface_culling_shadow = True
    obj.data.materials.append(m)
    mod = obj.modifiers.new("contorno", "SOLIDIFY")
    mod.thickness = grosor
    mod.offset = 1.0
    mod.use_flip_normals = True
    mod.use_rim = False
    mod.use_even_offset = True
    mod.material_offset = len(obj.data.materials) - 1
    return mod


def render_pose(nombre, cuadros):
    """cuadros: lista de funciones, cada una deja la escena en ese cuadro."""
    carpeta = os.path.abspath(os.path.join(_conf["salida"], nombre))
    os.makedirs(carpeta, exist_ok=True)
    for viejo in os.listdir(carpeta):
        if viejo.endswith(".png"):
            os.remove(os.path.join(carpeta, viejo))
    for i, aplicar in enumerate(cuadros):
        aplicar()
        bpy.context.view_layer.update()
        bpy.context.scene.render.filepath = os.path.join(carpeta, "%03d.png" % i)
        bpy.ops.render.render(write_still=True)
    return carpeta
