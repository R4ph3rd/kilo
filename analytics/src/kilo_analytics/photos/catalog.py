"""Photo catalogue: one spec per product type (key), keyword table and category fallback.

Specs are plain JSON-able dicts consumed by render.mjs / core.js. Nothing here is a real product or brand.
"""
from __future__ import annotations

import re
import unicodedata

GENERATOR_VERSION = "k-ana-011/1.0"


def _l(item, x, y, r, pal=None, **o):
    d = {"item": item, "x": x, "y": y, "r": r}
    if pal:
        d["pal"] = pal
    if o:
        d["o"] = o
    return d


def _produce(key, label, item, pal, r, arr="crate", rows=None, gap=None, opts=None, lst=None, **kw):
    s = {"key": key, "scene": "produce", "kind": "produce", "label": label, "item": item, "pal": pal, "r": r, "arr": arr}
    if rows:
        s["rows"] = rows
    if gap:
        s["gap"] = gap
    if opts:
        s["opts"] = opts
    if lst:
        s["list"] = lst
    s.update(kw)
    return s


def _bulk(key, label, container, pt, size, pal, sub=None, **kw):
    s = {"key": key, "scene": "bulk", "kind": "bulk", "label": label, "container": container, "pt": pt, "size": size, "pal": pal}
    if sub:
        s["sub"] = sub
    s.update(kw)
    return s


def _pack(key, label, shape, **kw):
    s = {"key": key, "scene": "pack", "kind": "packaged", "label": label, "shape": shape}
    s.update(kw)
    return s


RED, GRN, YEL = [355, 68, 38], [95, 50, 40], [50, 85, 55]

SPECS: list[dict] = [
    # ---- fresh produce -------------------------------------------------------------------------------------
    _produce("pomme-rouge", "Pommes rouges", "apple", [[355, 68, 38], [8, 62, 46], [45, 60, 58]], 47, rows=[3, 4, 5, 5]),
    _produce("pomme-jaune", "Pommes jaunes", "apple", [[56, 62, 58], [48, 66, 58], [72, 50, 54]], 47, rows=[3, 4, 5, 5], tableCol=[30, 30, 46]),
    _produce("poire", "Poires", "pear", [[72, 50, 52], [60, 55, 56], [48, 45, 56]], 42, "board", rows=[3, 4, 3], gap=2.3),
    _produce("abricot", "Abricots", "stone", [[32, 82, 58], [26, 78, 56]], 38, rows=[4, 5, 6, 6], opts={"blush": [[8, 70, 50], [20, 80, 55]]}),
    _produce("cerise", "Cerises", "cherry", [[350, 75, 26]], 28, "list", lst=[_l("cherry", 190 + (i % 4) * 135, 330 + (i // 4) * 95 + (i % 2) * 20, 28) for i in range(8)]),
    _produce("figue", "Figues", "fig", [[290, 30, 24], [300, 28, 28]], 46, "board", rows=[3, 3], gap=2.4, rowStep=1.5),
    _produce("fraise", "Fraises", "strawberry", [[354, 80, 45], [352, 78, 40]], 34, rows=[4, 5, 6, 6], gap=1.95),
    _produce("kiwi", "Kiwis", "kiwi", [[32, 40, 36]], 46, "list", lst=[_l("kiwi", 200, 420, 48), _l("kiwi", 330, 450, 46), _l("kiwi", 470, 410, 48), _l("kiwi", 600, 450, 46), _l("kiwi", 280, 340, 52, half=True), _l("kiwi", 530, 330, 52, half=True)]),
    _produce("melon", "Melons", "melon", [[42, 40, 66]], 100, "list", lst=[_l("melon", 520, 440, 86), _l("melon", 300, 410, 112)]),
    _produce("pasteque", "Pastèques", "watermelon", [[128, 45, 24]], 110, "list", lst=[_l("watermelon", 270, 420, 118), _l("watermelonSlice", 560, 440, 95)]),
    _produce("peche", "Pêches", "stone", [[30, 78, 62], [22, 72, 60]], 42, rows=[3, 4, 5, 5], opts={"blush": [[8, 78, 50], [350, 70, 48]], "leaf": True}),
    _produce("prune", "Prunes", "stone", [[268, 35, 26], [278, 30, 22]], 36, rows=[4, 5, 6, 6], opts={"plum": True}),
    _produce("raisin-blanc", "Raisin blanc", "grapes", [[75, 50, 60], [68, 52, 64]], 21, "list", lst=[_l("grapes", 280, 420, 22), _l("grapes", 520, 440, 19)], surface="darkwood"),
    _produce("raisin-noir", "Raisin noir", "grapes", [[268, 36, 22], [280, 30, 26]], 21, "list", lst=[_l("grapes", 280, 420, 22), _l("grapes", 520, 440, 19)], surface="darkwood"),
    _produce("ananas", "Ananas", "pineapple", [[40, 78, 52]], 70, "list", lst=[_l("pineapple", 290, 440, 72), _l("pineapple", 520, 450, 66)]),
    _produce("avocat", "Avocats", "avocado", [[100, 40, 18]], 58, "list", lst=[_l("avocado", 230, 420, 58), _l("avocado", 370, 445, 56, rot=0.3), _l("avocado", 520, 410, 60, half=True, rot=-0.2), _l("avocado", 640, 450, 52, rot=0.5)]),
    _produce("banane", "Bananes", "banana", [[50, 85, 55]], 52, "list", lst=[_l("banana", 230, 275, 52, n=4)]),
    _produce("grenade", "Grenades", "pomegranate", [[352, 68, 40]], 56, "list", lst=[_l("pomegranate", 230, 440, 62), _l("pomegranate", 380, 460, 58), _l("pomegranate", 540, 420, 66, half=True)]),
    _produce("papaye", "Papayes", "pear", [[34, 85, 55], [42, 80, 56]], 70, "list", lst=[_l("pear", 300, 410, 74, tilt=0.5), _l("pear", 520, 440, 66, tilt=-0.4)]),
    _produce("citron", "Citrons", "citrus", [[52, 88, 55], [56, 85, 58]], 36, rows=[3, 4, 5, 5], gap=2.45, opts={"shape": "lemon"}),
    _produce("citron-vert", "Citrons verts", "citrus", [[92, 60, 40], [100, 55, 44]], 36, rows=[4, 5, 6, 6]),
    _produce("clementine", "Clémentines", "citrus", [[28, 92, 55], [24, 90, 52]], 38, rows=[4, 5, 6, 6]),
    _produce("orange", "Oranges", "citrus", [[30, 95, 52], [26, 92, 50]], 50, rows=[3, 4, 4, 4]),
    _produce("pamplemousse", "Pamplemousses", "citrus", [[44, 85, 62], [32, 80, 60]], 58, rows=[2, 3, 4, 4]),
    _produce("champignon", "Champignons de Paris", "mushroom", [[30, 22, 78], [28, 28, 70]], 42, rows=[4, 5, 5], surface="darkwood"),
    _produce("shiitake", "Shiitakés", "mushroom", [[28, 50, 28]], 56, "board", rows=[3, 3], gap=2.2, rowStep=1.4, opts={"shiitake": True}),
    _produce("aubergine", "Aubergines", "eggplant", [[285, 45, 18]], 44, "list", lst=[_l("eggplant", 150, 340, 46, ang=0.12), _l("eggplant", 200, 440, 46, ang=-0.05), _l("eggplant", 330, 500, 44, ang=0.1)]),
    _produce("betterave", "Betteraves", "beet", [[340, 62, 26], [335, 58, 30]], 46, rows=[3, 4, 4]),
    _produce("brocoli", "Brocolis", "cauli", [[140, 32, 30]], 80, "list", lst=[_l("cauli", 270, 440, 86, broc=True), _l("cauli", 540, 470, 60, broc=True)]),
    _produce("carotte", "Carottes", "carrot", [[25, 85, 50]], 30, "list", lst=[_l("carrot", 130, 300 + i * 52, 29, ang=0.12 - i * 0.05, greens=(i < 3)) for i in range(5)]),
    _produce("chou-fleur", "Choux-fleurs", "cauli", [[48, 30, 88]], 100, "list", lst=[_l("cauli", 290, 440, 106), _l("cauli", 540, 470, 82)]),
    _produce("concombre", "Concombres", "cucumber", [[110, 45, 30]], 36, "list", lst=[_l("cucumber", 130, 330, 38, ang=0.1), _l("cucumber", 160, 420, 38, ang=-0.04), _l("cucumber", 260, 500, 38, ang=0.06)]),
    _produce("courge", "Courges", "squash", [[34, 55, 62]], 90, "list", lst=[_l("squash", 300, 430, 100), _l("squash", 560, 470, 60, round=True, pal=[[24, 75, 48]])]),
    _produce("courgette", "Courgettes", "courgette", [[135, 45, 24]], 36, "list", lst=[_l("courgette", 130, 330, 38, ang=0.1), _l("courgette", 170, 420, 38, ang=-0.05), _l("courgette", 270, 500, 38, ang=0.08)]),
    _produce("celeri", "Céleris", "celery", [[88, 40, 62]], 36, "list", lst=[_l("celery", 150, 400, 38)]),
    _produce("fenouil", "Fenouil", "fennel", [[85, 25, 84]], 70, "list", lst=[_l("fennel", 270, 480, 72), _l("fennel", 520, 500, 64)]),
    _produce("haricots-verts", "Haricots verts", "bean", [[100, 55, 38], [95, 50, 42]], 30, "list", lst=[_l("bean", 140 + (i % 3) * 60, 290 + i * 24, 30, ang=[0.1, -0.15, 0.2, -0.05, 0.12][i % 5]) for i in range(10)]),
    _produce("navet", "Navets", "turnip", [[45, 15, 90]], 54, "board", rows=[3, 4], gap=2.2, rowStep=1.4),
    _produce("oignon", "Oignons", "onion", [[33, 62, 45], [30, 58, 40]], 44, rows=[3, 4, 5, 5]),
    _produce("poireau", "Poireaux", "leek", [[120, 38, 30]], 34, "list", lst=[_l("leek", 110, 330, 36, ang=-0.12), _l("leek", 130, 420, 36, ang=-0.1), _l("leek", 150, 510, 36, ang=-0.14)]),
    _produce("poivron", "Poivrons", "pepper", [[2, 78, 42], [48, 88, 52], [100, 55, 36]], 50, rows=[3, 4, 4]),
    _produce("pomme-de-terre", "Pommes de terre", "potato", [[35, 38, 56], [32, 35, 52]], 44, rows=[3, 4, 4, 5], gap=2.3),
    _produce("radis", "Radis", "radish", [[352, 68, 44]], 32, "board", rows=[5, 6, 5], gap=2.05, rowStep=1.5),
    _produce("tomate-cerise", "Tomates cerises", "tomato", [[5, 82, 46], [12, 80, 50]], 25, rows=[6, 7, 8, 8], gap=2.0),
    _produce("tomate-grappe", "Tomates grappe", "tomatoVine", [[6, 80, 44]], 46, "list", lst=[_l("tomatoVine", 400, 360, 44), _l("tomatoVine", 400, 470, 40)]),
    _produce("epinards-roquette", "Épinards et roquette", "herb", [[118, 45, 28]], 30, "list", lst=[_l("herb", 400, 380, 38, type="spinach"), _l("herb", 430, 480, 34, type="rocket")]),
    _produce("salade", "Salades", "salad", [[100, 48, 42]], 90, "list", lst=[_l("salad", 290, 430, 92), _l("salad", 540, 450, 74, pal=[[90, 50, 50]])]),
    _produce("basilic", "Basilic", "herb", [[120, 50, 30]], 28, "list", lst=[_l("herb", 420, 430, 52, type="basil"), _l("herb", 450, 520, 44, type="basil")]),
    _produce("menthe", "Menthe", "herb", [[130, 45, 32]], 28, "list", lst=[_l("herb", 420, 430, 52, type="mint"), _l("herb", 450, 520, 44, type="mint")]),
    _produce("persil", "Persil et coriandre", "herb", [[118, 48, 30]], 28, "list", lst=[_l("herb", 420, 430, 52, type="parsley"), _l("herb", 450, 520, 44, type="cilantro")]),
    _produce("ciboulette", "Ciboulette", "herb", [[100, 58, 44]], 28, "list", lst=[_l("herb", 395, 345, 50, type="chive"), _l("herb", 430, 500, 32, type="chive")]),
]


SPECS += [
    # ---- bulk goods ---------------------------------------------------------------------------------------
    _bulk("feves", "Fèves sèches", "bag", "bean", 9, [[48, 35, 55], [44, 38, 48], [52, 30, 60]], popts={"eye": [30, 30, 30]}),
    _bulk("haricots-blancs", "Haricots blancs", "jar", "bean", 6.2, [[45, 25, 92], [42, 22, 86], [48, 20, 95]], lid=[0, 0, 14]),
    _bulk("haricots-rouges", "Haricots rouges", "jar", "bean", 6.2, [[8, 65, 28], [5, 60, 22], [12, 62, 34]], lid=[40, 55, 42]),
    _bulk("lentilles-vertes", "Lentilles vertes", "jar", "lens", 5.6, [[85, 22, 36], [70, 28, 42], [95, 20, 32], [60, 30, 48]], lid=[40, 55, 42], popts={"gloss": 0.1}),
    _bulk("lentilles-corail", "Lentilles corail", "jar", "lens", 5.2, [[22, 85, 52], [18, 80, 46], [28, 88, 58]], lid=[0, 0, 14], popts={"gloss": 0.15}),
    _bulk("lentilles-blondes", "Lentilles blondes", "bowl", "lens", 8, [[38, 40, 58], [34, 42, 52], [42, 38, 64]], bowl=[200, 8, 90]),
    _bulk("pois-casses", "Pois cassés", "jar", "lens", 5.2, [[72, 60, 56], [66, 58, 50], [80, 55, 60]], lid=[0, 0, 14]),
    _bulk("pois-chiches", "Pois chiches", "bag", "round", 11, [[38, 55, 64], [40, 50, 58], [36, 55, 70]], popts={"beak": True, "wrinkle": True}),
    _bulk("boulgour", "Boulgour et semoule", "bowl", "grain", 3.6, [[38, 55, 56], [34, 58, 50], [42, 50, 62]], popts={"len": 1.6, "wid": 1.0}, bowl=[28, 45, 66]),
    _bulk("flocons-avoine", "Flocons d'avoine", "bag", "flake", 7.5, [[40, 35, 82], [38, 30, 76], [43, 28, 88]]),
    _bulk("millet", "Millet", "bowl", "round", 3.2, [[48, 85, 62], [45, 82, 56], [52, 80, 68]], bowl=[10, 10, 88], popts={"gloss": 0.35}),
    _bulk("quinoa", "Quinoa", "jar", "round", 3.4, [[42, 45, 72], [38, 42, 66], [46, 40, 78]], lid=[0, 0, 14], popts={"gloss": 0.15}),
    _bulk("riz-basmati", "Riz basmati", "jar", "grain", 3.2, [[45, 30, 88], [42, 28, 84], [48, 25, 90]], lid=[0, 0, 14], popts={"len": 3.6, "wid": 0.7}),
    _bulk("riz-complet", "Riz complet", "bag", "grain", 3.6, [[32, 45, 56], [28, 48, 50], [36, 40, 62]], popts={"len": 2.9, "wid": 0.85, "groove": True}),
    _bulk("sarrasin", "Sarrasin", "bowl", "tri", 6, [[28, 40, 24], [24, 36, 30], [32, 30, 20]], bowl=[200, 6, 80]),
    _bulk("epeautre", "Épeautre", "jar", "grain", 4.4, [[36, 58, 58], [32, 55, 52], [40, 52, 64]], lid=[38, 60, 40], popts={"len": 2.2, "wid": 0.9, "groove": True}),
    _bulk("amandes", "Amandes", "bowl", "almond", 14, [[28, 52, 42], [30, 50, 48], [26, 55, 38]], bowl=[200, 14, 86]),
    _bulk("noix", "Noix", "bowl", "walnut", 15, [[32, 42, 46], [28, 40, 40], [36, 38, 54]], bowl=[18, 40, 40]),
    _bulk("noisettes", "Noisettes", "jar", "round", 9, [[30, 55, 42], [26, 52, 36], [34, 50, 48]], lid=[0, 0, 14], popts={"gloss": 0.3}),
    _bulk("noix-cajou", "Noix de cajou", "bowl", "cashew", 13, [[40, 50, 72], [36, 48, 66], [44, 45, 78]], bowl=[0, 0, 24]),
    _bulk("pistaches", "Pistaches", "bowl", "pistachio", 11, [[40, 42, 70], [36, 40, 64], [44, 38, 76]], bowl=[205, 12, 84]),
    _bulk("cacahuetes", "Cacahuètes", "bag", "peanut", 11, [[34, 45, 62], [30, 42, 56], [38, 40, 68]]),
    _bulk("raisins-secs", "Raisins secs", "bowl", "raisin", 11, [[22, 45, 20], [18, 50, 26], [28, 40, 16]], bowl=[200, 14, 88]),
    _bulk("abricots-secs", "Abricots secs", "bowl", "apricot", 14, [[30, 80, 46], [26, 78, 40], [34, 75, 52]], bowl=[0, 0, 22]),
    _bulk("dattes", "Dattes", "bowl", "date", 12, [[22, 58, 24], [18, 55, 20], [26, 52, 30]], bowl=[34, 30, 74]),
    _bulk("cranberries", "Cranberries séchées", "jar", "round", 6.2, [[350, 70, 34], [346, 66, 28], [354, 68, 40]], lid=[0, 0, 14], popts={"gloss": 0.3, "wrinkle": True}),
    _bulk("cumin", "Cumin", "bowl", "grain", 3.4, [[36, 40, 38], [32, 42, 32], [40, 38, 44]], popts={"len": 3, "wid": 0.8, "groove": True}, bowl=[18, 50, 40]),
    _bulk("curcuma", "Curcuma", "bowl", "powder", 3, [[42, 92, 50]], bowl=[0, 0, 90]),
    _bulk("paprika", "Paprika", "bowl", "powder", 3, [[6, 78, 40]], bowl=[205, 14, 82]),
    _bulk("herbes-provence", "Herbes de Provence", "bowl", "herb", 6, [[90, 28, 40], [80, 25, 34], [100, 25, 46]], bowl=[18, 45, 38]),
    _bulk("farine-ble", "Farine de blé", "bag", "powder", 3, [[42, 25, 92]]),
    _bulk("farine-complete", "Farine complète", "bag", "powder", 3, [[34, 32, 74]]),
    _bulk("penne", "Penne et fusilli", "jar", "penne", 4.6, [[44, 70, 62], [42, 66, 56], [46, 68, 68]], lid=[38, 60, 40]),
    _bulk("macaroni", "Coquillettes et macaroni", "bowl", "macaroni", 5.5, [[44, 70, 62], [42, 66, 56], [46, 68, 68]], bowl=[210, 20, 80]),
    _bulk("spaghetti", "Spaghetti", "jar", "sticks", 4, [[44, 60, 68], [42, 55, 62], [46, 62, 72]], lidType="cork", level=0.9),
    _bulk("lasagnes", "Lasagnes", "jar", "sheet", 5, [[46, 60, 66], [44, 58, 60], [48, 62, 72]], lid=[0, 0, 14], popts={"upright": False}, pack=2.0),
    _bulk("tagliatelles", "Tagliatelles", "bowl", "nest", 12, [[44, 62, 68], [42, 58, 62]], bowl=[0, 0, 26], pack=3.3),
    _bulk("cafe-grains", "Café en grains", "bag", "coffee", 9, [[22, 55, 20], [20, 50, 14], [25, 55, 26]]),
    _bulk("the-noir", "Thé noir", "jar", "leaf", 3.2, [[25, 35, 18], [22, 30, 14], [30, 30, 24]], lid=[0, 0, 14], spill=True),
    _bulk("the-vert", "Thé vert", "jar", "leaf", 3.2, [[95, 35, 34], [85, 32, 28], [105, 30, 40]], lid=[40, 55, 42]),
    _bulk("tisane", "Tisanes", "bowl", "herb", 5.4, [[78, 30, 56], [66, 28, 50], [140, 22, 46], [50, 35, 70]], bowl=[205, 14, 86]),
    _bulk("chicoree", "Chicorée", "bowl", "leaf", 2.4, [[24, 50, 16], [20, 48, 12]], bowl=[34, 30, 74]),
    _bulk("chips", "Chips", "bag", "chip", 7, [[44, 80, 58], [40, 78, 52], [46, 75, 64]]),
    _bulk("crackers", "Crackers", "bowl", "cracker", 7, [[38, 60, 62], [34, 58, 56], [42, 55, 68]], bowl=[0, 0, 26]),
    _bulk("olives", "Olives", "bowl", "olive", 9, [[80, 35, 24], [72, 32, 20], [88, 30, 28]], bowl=[18, 50, 42]),
    # ---- packaged goods -----------------------------------------------------------------------------------
    _pack("conserve-tomates", "Tomates concassées", "can", sub="400 g", band=[6, 62, 38], accent=[48, 80, 70], motif=[5, 78, 45]),
    _pack("conserve-mais", "Maïs", "can", sub="400 g", band=[48, 75, 38], accent=[100, 40, 70], motif=[50, 90, 55], noleaf=False),
    _pack("conserve-legumineuses", "Légumineuses cuisinées", "can", sub="400 g", band=[28, 58, 32], accent=[48, 60, 75], motif=[8, 60, 36]),
    _pack("conserve-ratatouille", "Ratatouille", "can", sub="400 g", band=[285, 30, 30], accent=[48, 60, 75], motif=[2, 70, 45]),
    _pack("biscuits-sables", "Sablés", "box", sub="250 g", band=[30, 60, 42], accent=[45, 70, 80], motif=[35, 60, 60], cookies="sable", cookieCol=[38, 55, 64], noleaf=True),
    _pack("cookies", "Cookies", "box", sub="200 g", band=[20, 55, 30], accent=[45, 70, 80], motif=[28, 50, 40], cookies="cookie", cookieCol=[30, 55, 48], noleaf=True),
    _pack("galettes-riz", "Galettes de riz", "box", sub="130 g", band=[50, 50, 52], accent=[0, 0, 95], motif=[45, 40, 80], cookies="rice", cookieCol=[44, 38, 80], noleaf=True),
    _pack("barres-cereales", "Barres de céréales", "box", sub="6 x 25 g", band=[95, 35, 34], accent=[45, 70, 80], motif=[40, 60, 60], cookies="bar", cookieCol=[34, 48, 50], noleaf=True),
    _pack("jus-orange", "Jus d'orange", "bottle", sub="1 L", band=[28, 80, 48], accent=[0, 0, 95], motif=[30, 95, 52], liquid=[30, 92, 52], cap=[28, 85, 45], opts={"w": 150, "h": 330, "nw": 0.42, "nh": 50, "sh": 60}),
    _pack("jus-pomme", "Jus de pomme", "bottle", sub="1 L", band=[95, 45, 34], accent=[0, 0, 95], motif=[55, 70, 60], liquid=[46, 88, 56], cap=[96, 45, 32], opts={"w": 150, "h": 330, "nw": 0.42, "nh": 50, "sh": 60}),
    _pack("cidre", "Cidre doux", "bottle", sub="75 cl", band=[40, 55, 30], accent=[48, 70, 75], motif=[48, 70, 60], liquid=[42, 80, 54], cap=[44, 70, 50], opts={"w": 130, "h": 340, "nw": 0.32, "nh": 70, "sh": 90}),
    _pack("limonade", "Limonade", "bottle", sub="1 L", band=[55, 70, 48], accent=[0, 0, 95], motif=[56, 90, 60], liquid=[60, 60, 82], clear=True, cap=[56, 80, 50], opts={"w": 150, "h": 330, "nw": 0.42, "nh": 50, "sh": 60}),
    _pack("eau-petillante", "Eau pétillante", "bottle", sub="1 L", band=[205, 65, 40], accent=[0, 0, 95], motif=[200, 60, 60], liquid=[200, 30, 88], clear=True, cap=[210, 70, 40], opts={"w": 150, "h": 330, "nw": 0.42, "nh": 50, "sh": 60}),
    _pack("huile-olive", "Huile d'olive", "bottle", sub="50 cl", band=[95, 35, 28], accent=[48, 70, 70], motif=[75, 60, 45], liquid=[62, 85, 48], cap=[0, 0, 15], opts={"w": 110, "h": 340, "nw": 0.28, "nh": 70, "sh": 90}),
    _pack("huile-colza", "Huile de colza", "bottle", sub="75 cl", band=[48, 75, 40], accent=[100, 40, 70], motif=[52, 90, 56], liquid=[50, 92, 56], cap=[48, 80, 40], opts={"w": 120, "h": 330, "nw": 0.34, "nh": 60, "sh": 80}),
    _pack("vinaigre-balsamique", "Vinaigre balsamique", "bottle", sub="50 cl", band=[18, 40, 22], accent=[40, 60, 70], motif=[18, 50, 30], liquid=[20, 60, 12], cap=[0, 0, 12], opts={"w": 110, "h": 330, "nw": 0.3, "nh": 70, "sh": 80}),
    _pack("vinaigre-cidre", "Vinaigre de cidre", "bottle", sub="50 cl", band=[38, 50, 40], accent=[100, 35, 70], motif=[45, 60, 55], liquid=[38, 70, 52], cap=[100, 40, 30], opts={"w": 120, "h": 320, "nw": 0.32, "nh": 60, "sh": 80}),
    _pack("confiture-fraise", "Confiture de fraise", "jarpk", sub="370 g", band=[350, 50, 38], accent=[40, 60, 85], motif=[355, 75, 45], liquid=[352, 78, 28], chunks=True, gingham=True, lid=[0, 75, 45]),
    _pack("confiture-abricot", "Confiture d'abricot", "jarpk", sub="370 g", band=[28, 60, 40], accent=[40, 60, 85], motif=[30, 85, 55], liquid=[28, 90, 42], chunks=True, gingham=True, lid=[30, 80, 48]),
    _pack("miel", "Miel de fleurs", "jarpk", sub="500 g", band=[40, 65, 34], accent=[48, 70, 80], motif=[46, 85, 58], liquid=[40, 95, 50], lid=[40, 70, 38]),
    _pack("pate-tartiner", "Pâte à tartiner", "jarpk", sub="400 g", band=[22, 50, 26], accent=[40, 60, 85], motif=[25, 60, 30], liquid=[22, 55, 16], lid=[22, 40, 28]),
    _pack("puree-amandes", "Purée d'amandes", "jarpk", sub="250 g", band=[34, 45, 38], accent=[45, 40, 82], motif=[32, 50, 50], liquid=[36, 55, 54], lid=[38, 50, 34]),
    _pack("sirop-erable", "Sirop d'érable", "bottle", sub="33 cl", band=[18, 55, 32], accent=[40, 60, 80], motif=[24, 80, 45], liquid=[24, 90, 36], cap=[20, 60, 30], opts={"w": 105, "h": 270, "nw": 0.34, "nh": 50, "sh": 60}),
    _pack("compote-pommes", "Compote de pommes", "jarpk", sub="320 g", band=[95, 35, 38], accent=[45, 50, 85], motif=[55, 70, 62], liquid=[44, 70, 66], seeds=True, lid=[96, 40, 34]),
    _pack("chocolat", "Chocolat noir", "choc"),
    _pack("savon-marseille", "Savon de Marseille", "soap", block=[92, 32, 52]),
    _pack("brosse-dents", "Brosses à dents bambou", "toothbrush"),
    _pack("lessive", "Lessive écologique", "jug", sub="2 L", band=[165, 40, 38], accent=[0, 0, 95], motif=[160, 50, 50], jug=[0, 0, 95], cap=[165, 40, 32]),
    _pack("liquide-vaisselle", "Liquide vaisselle", "jug", sub="750 ml", band=[100, 50, 38], accent=[0, 0, 95], motif=[60, 80, 55], jug=[0, 0, 96], cap=[100, 50, 36]),
    _pack("eponge", "Éponges", "sponge"),
    _pack("cotons-lavables", "Cotons lavables", "cottons"),
    _pack("sacs-vrac-coton", "Sacs vrac en coton", "clothbag"),
    _pack("beurre", "Beurre doux", "butter"),
    _pack("fromage-chevre", "Fromage de chèvre", "cheese", surface="slate"),
    _pack("fromage-blanc", "Fromage blanc", "pot", sub="500 g", band=[100, 40, 40], accent=[0, 0, 95], motif=[48, 40, 88], lid=[0, 0, 92], noleaf=True),
    _pack("lait", "Lait", "milk", sub="1 L", band=[205, 60, 42], accent=[0, 0, 95], motif=[210, 50, 60], noleaf=True),
    _pack("oeufs", "Œufs", "eggs"),
    _pack("tofu", "Tofu", "tofu", block=[44, 35, 92]),
    _pack("yaourt", "Yaourt nature", "pot", sub="125 g", band=[205, 50, 45], accent=[0, 0, 95], motif=[50, 40, 90], noleaf=True),
    _pack("houmous", "Houmous", "dip", sub="250 g", band=[30, 55, 40], accent=[48, 60, 80], motif=[40, 60, 62], noleaf=True),
]


# ---- second pass (framing): bigger subjects, heaps and bunches, centred -------------------------------------------
import random as _random


def _scatter(item, n, r, x0, x1, y0, y1, ang=(0, 0), seed=1, **o):
    rng = _random.Random(seed)
    pts = sorted(((rng.uniform(x0, x1), rng.uniform(y0, y1), rng.uniform(*ang)) for _ in range(n)), key=lambda p: p[1])
    return [_l(item, round(x), round(y), r, ang=round(a, 2), **o) for x, y, a in pts]


def _grid(item, xs, ys, r, ang=0.08, **o):
    return [_l(item, x + (j % 2) * 24, y, r, ang=(ang if (i + j) % 2 else -ang), **o) for j, y in enumerate(ys) for i, x in enumerate(xs)]


_OV = {
    "cerise": dict(arr="list", list=[_l("cherry", 250 + c * 150 + (r % 2) * 40, 370 + r * 80, 34) for r in range(3) for c in range(3)]),
    "figue": dict(arr="board", r=58, rows=[3, 4, 4], gap=2.15, rowStep=1.05),
    "kiwi": dict(arr="board", r=50, rows=[3, 4, 4], gap=2.1, rowStep=1.0, extra=[_l("kiwi", 300, 520, 54, half=True), _l("kiwi", 500, 528, 54, half=True)]),
    "melon": dict(arr="list", item="cantaloupe", list=[_l("cantaloupe", 290, 400, 128), _l("cantaloupe", 540, 470, 120, half=True), _l("cantaloupe", 470, 340, 90)]),
    "pasteque": dict(arr="list", list=[_l("watermelon", 270, 420, 140), _l("watermelonSlice", 590, 410, 118), _l("watermelonSlice", 560, 520, 100)]),
    "raisin-blanc": dict(arr="list", list=[_l("grapes", 400, 245, 27), _l("grapes", 265, 285, 27), _l("grapes", 535, 285, 27)]),
    "raisin-noir": dict(arr="list", list=[_l("grapes", 400, 245, 27), _l("grapes", 265, 285, 27), _l("grapes", 535, 285, 27)]),
    "ananas": dict(arr="list", list=[_l("pineapple", 400, 420, 74), _l("pineapple", 235, 480, 80), _l("pineapple", 565, 480, 80)]),
    "avocat": dict(arr="list", list=[_l("avocado", 260, 380, 64), _l("avocado", 400, 360, 64, rot=0.3), _l("avocado", 540, 380, 64, rot=-0.3), _l("avocado", 190, 500, 66, rot=0.4), _l("avocado", 340, 500, 66, half=True, rot=-0.2), _l("avocado", 480, 505, 66, rot=0.1), _l("avocado", 620, 500, 62, half=True, rot=0.3)]),
    "banane": dict(arr="list", list=[_l("banana", 230, 245, 64, n=5)]),
    "grenade": dict(arr="board", r=62, rows=[3, 4, 3], gap=2.15, rowStep=1.05, extra=[_l("pomegranate", 400, 530, 66, half=True)]),
    "papaye": dict(arr="board", r=82, rows=[2, 3], gap=2.0, rowStep=1.1, item="pear"),
    "shiitake": dict(arr="board", r=62, rows=[3, 4, 3], gap=2.1, rowStep=1.0),
    "aubergine": dict(arr="list", list=_grid("eggplant", [150, 410], [320, 405, 490], 58)),
    "brocoli": dict(arr="list", list=[_l("cauli", 400, 320, 84, broc=True), _l("cauli", 270, 440, 96, broc=True), _l("cauli", 530, 450, 96, broc=True)]),
    "carotte": dict(arr="list", list=[_l("carrot", 200 + (i % 2) * 20, 262 + i * 44, 38, ang=0.06 - i * 0.03, greens=(i < 4)) for i in range(7)]),
    "chou-fleur": dict(arr="list", list=[_l("cauli", 400, 340, 96), _l("cauli", 270, 450, 112), _l("cauli", 530, 460, 108)]),
    "concombre": dict(arr="list", list=_grid("cucumber", [150, 410], [320, 405, 490], 46)),
    "courge": dict(arr="list", list=[_l("squash", 300, 420, 112), _l("squash", 560, 360, 72, round=True, pal=[[24, 75, 48]]), _l("squash", 560, 480, 76, round=True, pal=[[34, 70, 52]])]),
    "courgette": dict(arr="list", list=_grid("courgette", [150, 410], [320, 405, 490], 46)),
    "celeri": dict(arr="list", list=[_l("celery", 215, 330, 50), _l("celery", 230, 430, 50), _l("celery", 200, 520, 50)]),
    "fenouil": dict(arr="list", list=[_l("fennel", 400, 410, 82), _l("fennel", 240, 480, 86), _l("fennel", 560, 480, 86)]),
    "haricots-verts": dict(arr="list", list=_scatter("bean", 24, 40, 150, 520, 280, 520, (-0.6, 0.6), seed=4)),
    "poireau": dict(arr="list", list=[_l("leek", 140 + i * 12, 290 + i * 70, 44, ang=-0.12) for i in range(4)]),
    "tomate-grappe": dict(arr="list", list=[_l("tomatoVine", 400, 330, 58), _l("tomatoVine", 400, 470, 56)]),
    "epinards-roquette": dict(arr="list", list=[_l("herb", 395, 345, 50, type="spinach"), _l("herb", 405, 450, 48, type="rocket")]),
    "salade": dict(arr="list", list=[_l("salad", 280, 400, 120), _l("salad", 520, 430, 140, pal=[[92, 52, 48]])]),
    "basilic": dict(arr="list", list=[_l("herb", 395, 345, 50, type="basil"), _l("herb", 405, 450, 48, type="basil")]),
    "menthe": dict(arr="list", list=[_l("herb", 395, 345, 50, type="mint"), _l("herb", 405, 450, 48, type="mint")]),
    "persil": dict(arr="list", list=[_l("herb", 395, 345, 50, type="parsley"), _l("herb", 405, 450, 48, type="cilantro")]),
    "ciboulette": dict(arr="list", list=[_l("herb", 395, 345, 50, type="chive"), _l("herb", 405, 450, 48, type="chive")]),
    # lentils and split peas: bigger, lighter, distinct grains
    "lentilles-vertes": dict(size=8.2, pal=[[78, 26, 46], [60, 32, 52], [92, 22, 40], [40, 34, 50]], popts={"gloss": 0.3, "mark": True, "edge": 0.22}),
    "lentilles-corail": dict(size=7.6, popts={"gloss": 0.3, "mark": True, "edge": 0.2}),
    "pois-casses": dict(size=7.4, pal=[[66, 60, 62], [58, 62, 56], [76, 55, 68]], popts={"gloss": 0.3, "edge": 0.22}),
    "lentilles-blondes": dict(size=9.5, popts={"gloss": 0.3, "mark": True, "edge": 0.22}),
    # neutral emblems
    "huile-olive": dict(emblem="drop"), "huile-colza": dict(emblem="drop"), "vinaigre-balsamique": dict(emblem="drop"), "vinaigre-cidre": dict(emblem="drop"),
    "sirop-erable": dict(emblem="drop"), "lait": dict(emblem="drop"), "savon-marseille": dict(emblem="bubbles"),
    "lessive": dict(emblem="bubbles"), "liquide-vaisselle": dict(emblem="bubbles"), "eau-petillante": dict(emblem="bubbles"), "limonade": dict(emblem="bubbles"),
    "yaourt": dict(emblem="leaf"), "fromage-blanc": dict(emblem="leaf"), "houmous": dict(emblem="leaf"), "miel": dict(emblem="leaf"),
    "biscuits-sables": dict(emblem="leaf"), "cookies": dict(emblem="leaf"), "galettes-riz": dict(emblem="leaf"), "barres-cereales": dict(emblem="leaf"),
    "pate-tartiner": dict(emblem="leaf"), "puree-amandes": dict(emblem="leaf"),
}
for _s in SPECS:
    _s.update(_OV.get(_s["key"], {}))

SURFACES = ["wood", "wood", "darkwood", "linen", "marble", "palewood", "wood", "slate", "linen"]
WOODS = [[30, 30, 46], [26, 34, 36], [36, 24, 60], [20, 22, 40], [34, 38, 52]]
WALLS = [[32, 10, 74], [38, 12, 70], [28, 8, 76], [200, 6, 74], [20, 10, 72], [100, 8, 72]]


def finalize() -> list[dict]:
    from hashlib import sha256
    out = []
    for s in SPECS:
        s = dict(s)
        h = int(sha256(s["key"].encode()).hexdigest()[:8], 16)
        surf = s.get("surface") or SURFACES[h % len(SURFACES)]
        if s["kind"] == "produce" and s["arr"] != "crate" and surf in ("linen", "marble", "slate"):
            surf = "wood"  # the board prop is wood: keep a wooden table under it
        s["surface"] = surf
        if surf in ("wood", "palewood") and "tableCol" not in s:
            s["tableCol"] = WOODS[(h >> 8) % len(WOODS)]
        s.setdefault("wall", WALLS[(h >> 4) % len(WALLS)])
        out.append(s)
    return out


def alt_text(s: dict) -> str:
    lab = s["label"]
    if s["kind"] == "produce":
        return f"{lab} : photo d'illustration générée, sur un plan en bois"
    if s["kind"] == "bulk":
        cont = {"jar": "dans un bocal en verre", "bag": "dans un sac kraft", "bowl": "dans un bol en céramique"}[s["container"]]
        return f"{lab} en vrac {cont} : photo d'illustration générée"
    return f"{lab} : produit emballé sans marque, photo d'illustration générée"


# ---- matching ---------------------------------------------------------------------------------------------------
def norm(name: str) -> str:
    n = unicodedata.normalize("NFD", name.lower())
    return "".join(ch for ch in n if unicodedata.category(ch) != "Mn")


# (regex on normalised name, key); first match wins. Order matters: packaged words before bulk ones.
KEYWORDS: list[tuple[str, str]] = [
    (r"tomates concassees", "conserve-tomates"), (r"ratatouille", "conserve-ratatouille"), (r"^mais\b", "conserve-mais"),
    (r"(haricots rouges|lentilles|pois chiches) (cuits|cuisinees)", "conserve-legumineuses"),
    (r"^sables|^palets", "biscuits-sables"), (r"^cookies", "cookies"), (r"^galettes de riz", "galettes-riz"), (r"^barres de cereales", "barres-cereales"),
    (r"^biscuits avoine", "biscuits-sables"),
    (r"^jus d'orange", "jus-orange"), (r"^jus de pomme", "jus-pomme"), (r"^cidre", "cidre"), (r"^limonade", "limonade"), (r"^eau petillante", "eau-petillante"),
    (r"^huile d'olive", "huile-olive"), (r"^huile de (colza|tournesol|sesame)", "huile-colza"), (r"^vinaigre balsamique", "vinaigre-balsamique"), (r"^vinaigre de cidre", "vinaigre-cidre"),
    (r"^confiture de fraise", "confiture-fraise"), (r"^confiture d'abricot", "confiture-abricot"), (r"^miel", "miel"), (r"^pate a tartiner", "pate-tartiner"),
    (r"^puree d'amandes", "puree-amandes"), (r"^sirop d'erable", "sirop-erable"), (r"^compote", "compote-pommes"), (r"^chocolat", "chocolat"),
    (r"^savon", "savon-marseille"), (r"^brosse a dents", "brosse-dents"), (r"^lessive", "lessive"), (r"^liquide vaisselle", "liquide-vaisselle"),
    (r"^eponge", "eponge"), (r"^cotons", "cotons-lavables"), (r"^sacs vrac", "sacs-vrac-coton"),
    (r"^beurre", "beurre"), (r"^fromage de chevre", "fromage-chevre"), (r"^fromage blanc", "fromage-blanc"), (r"^lait\b", "lait"), (r"^oeufs", "oeufs"),
    (r"^tofu", "tofu"), (r"^yaourt", "yaourt"), (r"^houmous", "houmous"),
    # packaged cereals and pasta (_pk) reuse the bulk picture of the same nature
    (r"^semoule", "boulgour"), (r"^lasagnes", "lasagnes"), (r"^tagliatelles", "tagliatelles"), (r"^spaghetti", "spaghetti"),
    (r"^(macaroni|coquillettes)", "macaroni"), (r"^(penne|fusilli)", "penne"),
    (r"^feves", "feves"), (r"^haricots blancs", "haricots-blancs"), (r"^haricots rouges", "haricots-rouges"),
    (r"^lentilles (vertes)", "lentilles-vertes"), (r"^lentilles corail", "lentilles-corail"), (r"^lentilles blondes", "lentilles-blondes"),
    (r"^pois casses", "pois-casses"), (r"^pois chiches", "pois-chiches"), (r"^boulgour", "boulgour"), (r"^flocons d'avoine", "flocons-avoine"),
    (r"^millet", "millet"), (r"^quinoa", "quinoa"), (r"^riz basmati", "riz-basmati"), (r"^riz complet", "riz-complet"), (r"^sarrasin", "sarrasin"), (r"^epeautre", "epeautre"),
    (r"^amandes", "amandes"), (r"^noix de cajou", "noix-cajou"), (r"^noix", "noix"), (r"^noisettes", "noisettes"), (r"^pistaches", "pistaches"), (r"^cacahuetes", "cacahuetes"),
    (r"^raisins secs", "raisins-secs"), (r"^abricots secs", "abricots-secs"), (r"^dattes", "dattes"), (r"^cranberries", "cranberries"),
    (r"^cumin", "cumin"), (r"^curcuma", "curcuma"), (r"^paprika", "paprika"), (r"^herbes de provence", "herbes-provence"),
    (r"^farine de ble", "farine-ble"), (r"^farine", "farine-complete"),
    (r"^cafe", "cafe-grains"), (r"^the noir", "the-noir"), (r"^the vert", "the-vert"), (r"^(infusion|tisane)", "tisane"), (r"^chicoree", "chicoree"),
    (r"^chips", "chips"), (r"^crackers", "crackers"), (r"^olives", "olives"),
    # fresh produce
    (r"^pommes (gala|pink lady)", "pomme-rouge"), (r"^pommes golden", "pomme-jaune"), (r"^poires", "poire"), (r"^abricots", "abricot"), (r"^cerises", "cerise"),
    (r"^figues", "figue"), (r"^fraises", "fraise"), (r"^kiwis", "kiwi"), (r"^melon", "melon"), (r"^pasteque", "pasteque"), (r"^(peches|nectarines)", "peche"),
    (r"^prunes", "prune"), (r"^raisin blanc", "raisin-blanc"), (r"^raisin noir", "raisin-noir"), (r"^ananas", "ananas"), (r"^avocats", "avocat"), (r"^bananes", "banane"),
    (r"^grenades", "grenade"), (r"^papayes", "papaye"), (r"^citrons verts", "citron-vert"), (r"^citrons", "citron"), (r"^(clementines|mandarines)", "clementine"),
    (r"^oranges", "orange"), (r"^pamplemousses", "pamplemousse"), (r"^champignons", "champignon"), (r"^shiitakes", "shiitake"),
    (r"^aubergines", "aubergine"), (r"^betteraves", "betterave"), (r"^brocolis", "brocoli"), (r"^carottes", "carotte"), (r"^choux-fleurs", "chou-fleur"),
    (r"^concombres", "concombre"), (r"^courgettes", "courgette"), (r"^courges", "courge"), (r"^celeris", "celeri"), (r"^fenouil", "fenouil"),
    (r"^haricots verts", "haricots-verts"), (r"^navets", "navet"), (r"^oignons", "oignon"), (r"^poireaux", "poireau"), (r"^poivrons", "poivron"),
    (r"^pommes de terre", "pomme-de-terre"), (r"^radis", "radis"), (r"^tomates cerises", "tomate-cerise"), (r"^tomates grappe", "tomate-grappe"),
    (r"^epinards", "epinards-roquette"), (r"^roquette", "epinards-roquette"), (r"^(laitue|salade)", "salade"),
    (r"^basilic", "basilic"), (r"^menthe", "menthe"), (r"^(persil|coriandre)", "persil"), (r"^ciboulette", "ciboulette"),
]
_COMPILED = [(re.compile(p), k) for p, k in KEYWORDS]

# Category fallback: the picture of the most typical product of the category (only used when no keyword matches).
CATEGORY_FALLBACK = {
    "biscuits": "biscuits-sables", "boissons": "limonade", "cereales": "boulgour", "cereales_pk": "boulgour", "conserves": "conserve-tomates",
    "droguerie": "savon-marseille", "epicerie_sucree": "confiture-fraise", "epices": "cumin", "farines": "farine-complete", "frais": "yaourt",
    "fruits_secs": "raisins-secs", "huiles_vinaigres": "huile-olive", "legumineuses": "lentilles-vertes", "legumineuses_pk": "lentilles-vertes",
    "pates": "penne", "pates_pk": "penne", "snacking_sale": "chips", "the_cafe": "the-noir", "agrumes": "orange", "champignons": "champignon",
    "epicerie_pk": "confiture-fraise", "frais_pk": "yaourt", "fruits": "pomme-rouge", "fruits_exotiques": "banane", "legumes": "carotte", "salades_herbes": "salade",
}


def match(name: str, category: str) -> tuple[str, str]:
    """Return (photo key, how) with how in {'keyword', 'category'}."""
    n = norm(name)
    for rx, key in _COMPILED:
        if rx.search(n):
            return key, "keyword"
    return CATEGORY_FALLBACK[category], "category"
