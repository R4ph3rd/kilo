"""Storefront content for the pilot datasets (K-ANA-010). Synthetic, deterministic. Product photos are referenced by key (K-ANA-011, produce only since K-ANA-012).

Called by `pilot.build`; uses its own RNG so the rest of the dataset stays byte-identical.
Descriptions are generated from short original templates per illustration key (no copied text).
"""
from __future__ import annotations

import random

from .photos.catalog import match as match_photo

EURO = 1_000_000
ILLUSTRATION_KEYS = ["fruits", "legumes", "vrac-sucre", "vrac-sale", "epicerie", "boissons", "cremerie", "hygiene-maison", "autre"]

CATEGORY_KEY = {
    # bulk store
    "legumineuses": "vrac-sale", "cereales": "vrac-sale", "farines": "vrac-sale", "pates": "vrac-sale",
    "epices": "vrac-sale", "snacking_sale": "vrac-sale",
    "fruits_secs": "vrac-sucre", "epicerie_sucree": "vrac-sucre",
    "the_cafe": "boissons", "boissons": "boissons",
    "conserves": "epicerie", "huiles_vinaigres": "epicerie", "biscuits": "epicerie",
    "cereales_pk": "epicerie", "pates_pk": "epicerie", "legumineuses_pk": "epicerie", "epicerie_pk": "epicerie",
    "frais": "cremerie", "frais_pk": "cremerie",
    "droguerie": "hygiene-maison",
    # greengrocer
    "fruits": "fruits", "agrumes": "fruits", "fruits_exotiques": "fruits",
    "legumes": "legumes", "salades_herbes": "legumes", "champignons": "legumes",
}

DESCRIPTIONS = {  # gender- and number-neutral wording: {n} can be masculine, feminine or plural
    "fruits": ["{n} : la sélection de saison, du goût et de la fraîcheur. À croquer nature ou à glisser dans un dessert.",
               "{n} : choix du jour pour le goûter, la salade de fruits ou la compote. Maturité et saveur au rendez-vous.",
               "{n} : un plaisir de saison, juteux et parfumé. À retrouver en rayon et à déguster sans attendre."],
    "legumes": ["{n} : la fraîcheur du marché, à cuisiner en poêlée, en soupe ou à croquer cru.",
                "{n} : sélection de saison, croquante et pleine de saveur. Idéal pour des repas frais et colorés.",
                "{n} : simple à préparer et très gourmand. Un bon réflexe pour les plats mijotés comme pour les salades."],
    "vrac-sucre": ["{n} en vrac : prenez juste la quantité qu'il vous faut. Pour le petit-déjeuner, les gâteaux ou le goûter.",
                   "{n} : une douceur à doser comme vous voulez, sans emballage superflu. Parfait pour vos recettes sucrées.",
                   "{n} au poids : gourmandise et praticité, à picorer ou à cuisiner."],
    "vrac-sale": ["{n} en vrac : servez-vous à la juste dose, avec votre contenant. Un basique de cuisine du quotidien.",
                  "{n} : à cuisiner au fil des envies, sans gaspillage. Se conserve dans un bocal bien fermé.",
                  "{n} au poids : un ingrédient simple et polyvalent pour vos plats salés."],
    "epicerie": ["{n} : un classique du placard, pratique et savoureux. Utile pour tous vos repas.",
                 "{n} : sélection de l'épicerie, choisie pour sa qualité. Un bon allié pour cuisiner vite et bien.",
                 "{n} : une valeur sûre de l'épicerie, à garder sous la main."],
    "boissons": ["{n} : pour une pause chaleureuse ou un moment de fraîcheur. À savourer à toute heure.",
                 "{n} : une boisson choisie avec soin, à partager ou à garder pour soi.",
                 "{n} : de quoi bien commencer la journée, avec du goût et du caractère."],
    "cremerie": ["{n} : au rayon frais, tout en douceur. À déguster nature ou en cuisine.",
                 "{n} : un produit de la crémerie pour le petit-déjeuner ou le dessert.",
                 "{n} : gourmandise du rayon frais, à consommer avant la date indiquée sur l'étiquette."],
    "hygiene-maison": ["{n} : un geste pratique pour la maison, sans emballage inutile. Efficace au quotidien.",
                       "{n} : pour entretenir la maison simplement, avec la juste quantité.",
                       "{n} : un essentiel du ménage, à remplir dans votre flacon."],
    "autre": ["{n} : un produit de notre sélection, disponible en magasin. À découvrir en rayon."],
}

# Online ordering does not exist in this version (D2, D11): no storefront string may say an order is sent, prepared or held.
PICKUP_INSTRUCTIONS = ("Composez votre liste en ligne, retrouvez tout en rayon. "
                       "Le magasin vous accueille aux horaires d'ouverture indiqués, à cette adresse : {address}. "
                       "Pensez à apporter vos sacs et contenants.")


def _pick_by_cats(rng, items, cats, n, used=()):
    pool = [p for p in items if p["category"] in cats and p["ref"] not in used]
    rng.shuffle(pool)
    return pool[:n]


def build_storefront(kind: str, seed: int, products: list[dict], cur_price: dict[str, int], store: dict) -> dict:
    rng = random.Random(f"storefront-{kind}-{seed}")
    n = len(products)
    online = set(rng.sample([p["ref"] for p in products], round(n * 0.7)))
    by_ref = {p["ref"]: p for p in products}
    pub = [p for p in products if p["ref"] in online]

    featured = {p["ref"] for p in rng.sample(pub, 8)}
    plist = []
    for p in products:
        key = CATEGORY_KEY.get(p["category"], "autre")
        is_on = p["ref"] in online
        entry = {"product": p["ref"], "online": is_on,
                 "description": rng.choice(DESCRIPTIONS[key]).format(n=p["name"]) if is_on else None,
                 "featured": p["ref"] in featured}
        photo = match_photo(p["name"], p["category"])  # fresh produce only (K-ANA-012); every other product has no photo
        if photo:
            entry["photo"] = photo
        plist.append(entry)

    def basket(ref, title, desc, cats_spec, start, end, key):
        used: set[str] = set()
        items = []
        for cats, count in cats_spec:
            for p in _pick_by_cats(rng, pub, cats, count, used):
                used.add(p["ref"])
                q = rng.choice([250, 500, 500, 1000]) if p["sale_unit"] == "kg" else 1000 * rng.choice([1, 2])
                items.append({"product": p["ref"], "quantity": q})
        full = sum(cur_price[i["product"]] * i["quantity"] // 1000 for i in items)
        step = store["step"]
        price = -(-(full * 90 // 100) // step) * step  # 10 % under the sum, rounded up to the store step
        return {"ref": ref, "type": "basket", "title": title, "description": desc, "illustration_key": key,
                "items": items, "price_ttc_micros": price, "reference_total_ttc_micros": full,
                "start_offset_days": start, "end_offset_days": end}

    def percent(ref, title, desc, bps, cats, start, end, key):
        scope = sorted({p["category"] for p in pub if p["category"] in cats})
        return {"ref": ref, "type": "percent", "title": title, "description": desc, "illustration_key": key,
                "discount_bps": bps, "scope": {"type": "category", "categories": scope},
                "start_offset_days": start, "end_offset_days": end}

    if kind == "bulk":
        offers = [
            basket("off-001", "Panier de la semaine", "Légumineuses, céréales et épices pour cuisiner toute la semaine, 10 % moins cher que séparément.",
                   [({"legumineuses", "legumineuses_pk"}, 2), ({"cereales", "cereales_pk"}, 2), ({"epices"}, 1), ({"huiles_vinaigres"}, 1)], 0, 6, "vrac-sale"),
            basket("off-002", "Panier petit-déj", "Flocons, fruits secs et thé pour des matins gourmands, 10 % moins cher que séparément.",
                   [({"cereales", "cereales_pk"}, 1), ({"fruits_secs"}, 2), ({"the_cafe"}, 1), ({"epicerie_sucree"}, 1)], 0, 13, "vrac-sucre"),
            percent("off-003", "−20 % sur le vrac du petit-déjeuner", "20 % de remise sur les fruits secs et les douceurs en vrac.",
                    2000, {"fruits_secs", "epicerie_sucree"}, 0, 6, "vrac-sucre"),
            percent("off-004", "−10 % sur la droguerie en vrac", "10 % de remise sur les produits d'entretien à remplir soi-même.",
                    1000, {"droguerie"}, 1, 10, "hygiene-maison"),
        ]
        banners = [
            ("ban-001", "Nouveau : épices en vrac", "Une trentaine de références à doser au gramme", "Voir les épices", {"type": "category", "category": "epices"}, "vrac-sale", -3, 14),
            ("ban-002", "−20 % sur le vrac du petit-déjeuner", "Fruits secs et douceurs, jusqu'à dimanche", "J'en profite", {"type": "offer", "ref": "off-003"}, "vrac-sucre", 0, 6),
            ("ban-003", "Panier anti-gaspi du jour", "Des produits à consommer vite, à petit prix", "Voir le panier", {"type": "offer", "ref": "off-001"}, "epicerie", 0, 0),
        ]
    else:
        offers = [
            basket("off-001", "Panier de la semaine", "Fruits et légumes de saison pour toute la famille, 10 % moins cher que séparément.",
                   [({"legumes"}, 3), ({"fruits"}, 2), ({"salades_herbes"}, 1)], 0, 6, "legumes"),
            basket("off-002", "Panier petit-déj", "Fruits frais et produits laitiers pour bien démarrer la journée, 10 % moins cher que séparément.",
                   [({"fruits", "agrumes"}, 3), ({"frais_pk"}, 2), ({"epicerie_pk"}, 1)], 0, 13, "fruits"),
            percent("off-003", "−15 % sur les agrumes", "15 % de remise sur les agrumes de la saison.",
                    1500, {"agrumes"}, 0, 6, "fruits"),
        ]
        banners = [
            ("ban-001", "Arrivage de clémentines de Corse", "Juteuses et sans pépins, cette semaine seulement", "Voir les agrumes", {"type": "category", "category": "agrumes"}, "fruits", -2, 10),
            ("ban-002", "Le panier de la semaine", "Fruits et légumes de saison, à retrouver en rayon", "Voir le panier", {"type": "offer", "ref": "off-001"}, "legumes", 0, 6),
            ("ban-003", "Panier anti-gaspi du jour", "Des fruits bien mûrs à petit prix", "Voir le panier", {"type": "offer", "ref": "off-002"}, "fruits", 0, 0),
        ]
    return {
        "products": plist,
        "category_illustrations": {c: CATEGORY_KEY.get(c, "autre") for c in sorted({p["category"] for p in products})},
        "banners": [{"ref": r, "title": t, "subtitle": s, "cta_label": c, "target": tg, "illustration_key": k,
                     "start_offset_days": a, "end_offset_days": b} for r, t, s, c, tg, k, a, b in banners],
        "offers": offers,
        "pickup": {"store_name": store["name"], "address": store["address"], "phone": "04 00 00 00 00",
                   "opening_hours": {str(k): (None if v is None else list(v)) for k, v in store["hours"].items()},
                   "slot_minutes": 30, "min_prep_minutes": 120, "max_days_ahead": 3, "instructions": PICKUP_INSTRUCTIONS.format(address=store["address"])},
    }
