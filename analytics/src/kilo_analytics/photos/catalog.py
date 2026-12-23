"""K-ANA-012 catalogue: one entry per fresh produce type (key, French label), keyword table and matching.

Only fresh fruit, vegetables and herbs have an image. `match` returns None for every other product.
The drawings themselves live in shapes.js under the same keys. Nothing here is a real product or brand.
"""
from __future__ import annotations

import re
import unicodedata

GENERATOR_VERSION = "k-ana-012/1.0"

# key -> label used in the French alt text ("<label>, illustration")
LABELS: dict[str, str] = {
    "pomme-rouge": "Pomme rouge", "pomme-jaune": "Pomme jaune", "poire": "Poire", "abricot": "Abricot", "peche": "Pêche",
    "prune": "Prune", "cerise": "Cerises", "figue": "Figue", "fraise": "Fraise", "kiwi": "Kiwi", "melon": "Melon",
    "pasteque": "Pastèque", "raisin-blanc": "Raisin blanc", "raisin-noir": "Raisin noir", "ananas": "Ananas", "avocat": "Avocat",
    "banane": "Bananes", "grenade": "Grenade", "papaye": "Papaye", "citron": "Citron", "citron-vert": "Citron vert",
    "clementine": "Clémentine", "orange": "Orange", "pamplemousse": "Pamplemousse", "tomate-cerise": "Tomates cerises",
    "tomate-grappe": "Tomates en grappe", "radis": "Radis", "navet": "Navet", "betterave": "Betterave", "pomme-de-terre": "Pommes de terre",
    "oignon": "Oignon", "carotte": "Carotte", "concombre": "Concombre", "courgette": "Courgette", "aubergine": "Aubergine",
    "poivron": "Poivron rouge", "poireau": "Poireau", "celeri": "Céleri branche", "fenouil": "Fenouil", "chou-fleur": "Chou-fleur",
    "brocoli": "Brocoli", "courge": "Courge", "haricots-verts": "Haricots verts", "epinards": "Épinards", "roquette": "Roquette",
    "salade": "Salade", "champignon": "Champignons de Paris", "shiitake": "Shiitaké", "basilic": "Basilic", "menthe": "Menthe",
    "persil": "Persil", "coriandre": "Coriandre", "ciboulette": "Ciboulette",
}
KEYS = list(LABELS)

# Fresh produce categories of the pilot datasets. A product outside these never gets an image,
# whatever its name says ("Abricots secs", "Jus d'orange", "Compote de pommes"...).
PRODUCE_CATEGORIES = {"fruits", "agrumes", "fruits_exotiques", "legumes", "salades_herbes", "champignons"}


def alt_text(key: str) -> str:
    return f"{LABELS[key]}, illustration"


def norm(name: str) -> str:
    n = unicodedata.normalize("NFD", name.lower())
    return "".join(ch for ch in n if unicodedata.category(ch) != "Mn")


# (regex on the normalised name, key); first match wins.
KEYWORDS: list[tuple[str, str]] = [
    (r"^pommes (gala|pink lady)", "pomme-rouge"), (r"^pommes golden", "pomme-jaune"), (r"^poires", "poire"), (r"^abricots", "abricot"),
    (r"^cerises", "cerise"), (r"^figues", "figue"), (r"^fraises", "fraise"), (r"^kiwis", "kiwi"), (r"^melon", "melon"),
    (r"^pasteque", "pasteque"), (r"^(peches|nectarines)", "peche"), (r"^prunes", "prune"), (r"^raisin blanc", "raisin-blanc"),
    (r"^raisin noir", "raisin-noir"), (r"^ananas", "ananas"), (r"^avocats", "avocat"), (r"^bananes", "banane"), (r"^grenades", "grenade"),
    (r"^papayes", "papaye"), (r"^citrons verts", "citron-vert"), (r"^citrons", "citron"), (r"^(clementines|mandarines)", "clementine"),
    (r"^oranges", "orange"), (r"^pamplemousses", "pamplemousse"), (r"^champignons", "champignon"), (r"^shiitakes", "shiitake"),
    (r"^aubergines", "aubergine"), (r"^betteraves", "betterave"), (r"^brocolis", "brocoli"), (r"^carottes", "carotte"),
    (r"^choux-fleurs", "chou-fleur"), (r"^concombres", "concombre"), (r"^courgettes", "courgette"), (r"^courges", "courge"),
    (r"^celeris", "celeri"), (r"^fenouil", "fenouil"), (r"^haricots verts", "haricots-verts"), (r"^navets", "navet"),
    (r"^oignons", "oignon"), (r"^poireaux", "poireau"), (r"^poivrons", "poivron"), (r"^pommes de terre", "pomme-de-terre"),
    (r"^radis", "radis"), (r"^tomates cerises", "tomate-cerise"), (r"^tomates grappe", "tomate-grappe"), (r"^epinards", "epinards"),
    (r"^roquette", "roquette"), (r"^(laitue|salade)", "salade"), (r"^basilic", "basilic"), (r"^menthe", "menthe"),
    (r"^persil", "persil"), (r"^coriandre", "coriandre"), (r"^ciboulette", "ciboulette"),
]
_COMPILED = [(re.compile(p), k) for p, k in KEYWORDS]
assert {k for _, k in KEYWORDS} == set(KEYS)


def match(name: str, category: str) -> str | None:
    """Image key of a fresh produce product, or None (no image) for every other product."""
    if category not in PRODUCE_CATEGORIES:
        return None
    n = norm(name)
    for rx, key in _COMPILED:
        if rx.search(n):
            return key
    return None
