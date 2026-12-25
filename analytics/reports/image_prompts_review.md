# Review sheet: AI image prompts (K-ANA-012)

30 prompts from the two synthetic pilot datasets: 26 products and 4 baskets (every pilot basket). Products are every featured one plus a draw with seed 2026. No image was generated: this sheet shows the text that would be sent, not what a provider returns.

Inputs match what the seeded pilot store sends today: the category is the internal name (for example `legumineuses_pk`), the pilot has no variety and no label words.

For each prompt, check: is the product unambiguous? Is the presentation right for it? Could the image mislead a customer (quantity, packaging, variety, origin)?

Regenerate: `cd analytics && uv run python -m kilo_analytics.image_prompts_vectors`

## 1. bulk prd-065 (featured)

```text
Photorealistic product photograph for the online shop of a French bulk grocer and greengrocer. The product names are in French.
Product: "Haricots blancs 1 kg".
Details (never written in the image): category: legumineuses_pk; origin: France.
Presentation: one item in plain unlabelled packaging, standing on a light wooden store shelf.
Show only this product.
Style: warm natural light, realistic textures and natural imperfections, shallow depth of field, light wood background.
Strict rules: no text, no letters, no numbers, no price tags, no labels, no logo, no watermark, no brand, no people, no hands.
```

## 2. bulk prd-072 (featured)

```text
Photorealistic product photograph for the online shop of a French bulk grocer and greengrocer. The product names are in French.
Product: "Quinoa 500 g".
Details (never written in the image): category: cereales_pk; origin: France.
Presentation: one item in plain unlabelled packaging, standing on a light wooden store shelf.
Show only this product.
Style: warm natural light, realistic textures and natural imperfections, shallow depth of field, light wood background.
Strict rules: no text, no letters, no numbers, no price tags, no labels, no logo, no watermark, no brand, no people, no hands.
```

## 3. bulk prd-098 (featured)

```text
Photorealistic product photograph for the online shop of a French bulk grocer and greengrocer. The product names are in French.
Product: "Macaroni Nature et Co complètes 500 g".
Details (never written in the image): category: pates_pk; origin: France.
Presentation: one item in plain unlabelled packaging, standing on a light wooden store shelf.
Show only this product.
Style: warm natural light, realistic textures and natural imperfections, shallow depth of field, light wood background.
Strict rules: no text, no letters, no numbers, no price tags, no labels, no logo, no watermark, no brand, no people, no hands.
```

## 4. bulk prd-190 (featured)

```text
Photorealistic product photograph for the online shop of a French bulk grocer and greengrocer. The product names are in French.
Product: "Infusion verveine Terroir".
Details (never written in the image): category: the_cafe; origin: France.
Presentation: one item in plain unlabelled packaging, standing on a light wooden store shelf.
Show only this product.
Style: warm natural light, realistic textures and natural imperfections, shallow depth of field, light wood background.
Strict rules: no text, no letters, no numbers, no price tags, no labels, no logo, no watermark, no brand, no people, no hands.
```

## 5. bulk prd-209 (featured)

```text
Photorealistic product photograph for the online shop of a French bulk grocer and greengrocer. The product names are in French.
Product: "Cidre doux Nature et Co 1 L".
Details (never written in the image): category: boissons; origin: France.
Presentation: one item in plain unlabelled packaging, standing on a light wooden store shelf.
Show only this product.
Style: warm natural light, realistic textures and natural imperfections, shallow depth of field, light wood background.
Strict rules: no text, no letters, no numbers, no price tags, no labels, no logo, no watermark, no brand, no people, no hands.
```

## 6. bulk prd-214 (featured)

```text
Photorealistic product photograph for the online shop of a French bulk grocer and greengrocer. The product names are in French.
Product: "Jus d'orange 25 cl".
Details (never written in the image): category: boissons; origin: France.
Presentation: one item in plain unlabelled packaging, standing on a light wooden store shelf.
Show only this product.
Style: warm natural light, realistic textures and natural imperfections, shallow depth of field, light wood background.
Strict rules: no text, no letters, no numbers, no price tags, no labels, no logo, no watermark, no brand, no people, no hands.
```

## 7. bulk prd-228 (featured)

```text
Photorealistic product photograph for the online shop of a French bulk grocer and greengrocer. The product names are in French.
Product: "Palets bretons".
Details (never written in the image): category: biscuits; origin: France.
Presentation: one item in plain unlabelled packaging, standing on a light wooden store shelf.
Show only this product.
Style: warm natural light, realistic textures and natural imperfections, shallow depth of field, light wood background.
Strict rules: no text, no letters, no numbers, no price tags, no labels, no logo, no watermark, no brand, no people, no hands.
```

## 8. bulk prd-252 (featured)

```text
Photorealistic product photograph for the online shop of a French bulk grocer and greengrocer. The product names are in French.
Product: "Pistaches".
Details (never written in the image): category: snacking_sale; origin: France.
Presentation: one item in plain unlabelled packaging, standing on a light wooden store shelf.
Show only this product.
Style: warm natural light, realistic textures and natural imperfections, shallow depth of field, light wood background.
Strict rules: no text, no letters, no numbers, no price tags, no labels, no logo, no watermark, no brand, no people, no hands.
```

## 9. greengrocer prd-010 (featured)

```text
Photorealistic product photograph for the online shop of a French bulk grocer and greengrocer. The product names are in French.
Product: "Pastèque bio".
Details (never written in the image): category: fruits; origin: Italie.
Presentation: fresh whole produce arranged in a light wooden crate, as on a store shelf.
Show only this product.
Style: warm natural light, realistic textures and natural imperfections, shallow depth of field, light wood background.
Strict rules: no text, no letters, no numbers, no price tags, no labels, no logo, no watermark, no brand, no people, no hands.
```

## 10. greengrocer prd-014 (featured)

```text
Photorealistic product photograph for the online shop of a French bulk grocer and greengrocer. The product names are in French.
Product: "Raisin noir".
Details (never written in the image): category: fruits; origin: Maroc.
Presentation: fresh whole produce arranged in a light wooden crate, as on a store shelf.
Show only this product.
Style: warm natural light, realistic textures and natural imperfections, shallow depth of field, light wood background.
Strict rules: no text, no letters, no numbers, no price tags, no labels, no logo, no watermark, no brand, no people, no hands.
```

## 11. greengrocer prd-017 (featured)

```text
Photorealistic product photograph for the online shop of a French bulk grocer and greengrocer. The product names are in French.
Product: "Poires Conférence".
Details (never written in the image): category: fruits; origin: Maroc.
Presentation: fresh whole produce arranged in a light wooden crate, as on a store shelf.
Show only this product.
Style: warm natural light, realistic textures and natural imperfections, shallow depth of field, light wood background.
Strict rules: no text, no letters, no numbers, no price tags, no labels, no logo, no watermark, no brand, no people, no hands.
```

## 12. greengrocer prd-020 (featured)

```text
Photorealistic product photograph for the online shop of a French bulk grocer and greengrocer. The product names are in French.
Product: "Pommes Golden".
Details (never written in the image): category: fruits; origin: Espagne.
Presentation: fresh whole produce arranged in a light wooden crate, as on a store shelf.
Show only this product.
Style: warm natural light, realistic textures and natural imperfections, shallow depth of field, light wood background.
Strict rules: no text, no letters, no numbers, no price tags, no labels, no logo, no watermark, no brand, no people, no hands.
```

## 13. greengrocer prd-032 (featured)

```text
Photorealistic product photograph for the online shop of a French bulk grocer and greengrocer. The product names are in French.
Product: "Oranges".
Details (never written in the image): category: agrumes; origin: France.
Presentation: fresh whole produce arranged in a light wooden crate, as on a store shelf.
Show only this product.
Style: warm natural light, realistic textures and natural imperfections, shallow depth of field, light wood background.
Strict rules: no text, no letters, no numbers, no price tags, no labels, no logo, no watermark, no brand, no people, no hands.
```

## 14. greengrocer prd-058 (featured)

```text
Photorealistic product photograph for the online shop of a French bulk grocer and greengrocer. The product names are in French.
Product: "Épinards bio".
Details (never written in the image): category: legumes; origin: Italie.
Presentation: fresh whole produce arranged in a light wooden crate, as on a store shelf.
Show only this product.
Style: warm natural light, realistic textures and natural imperfections, shallow depth of field, light wood background.
Strict rules: no text, no letters, no numbers, no price tags, no labels, no logo, no watermark, no brand, no people, no hands.
```

## 15. greengrocer prd-094 (featured)

```text
Photorealistic product photograph for the online shop of a French bulk grocer and greengrocer. The product names are in French.
Product: "Champignons de Paris bio".
Details (never written in the image): category: champignons; origin: Maroc.
Presentation: fresh whole produce arranged in a light wooden crate, as on a store shelf.
Show only this product.
Style: warm natural light, realistic textures and natural imperfections, shallow depth of field, light wood background.
Strict rules: no text, no letters, no numbers, no price tags, no labels, no logo, no watermark, no brand, no people, no hands.
```

## 16. greengrocer prd-120 (featured)

```text
Photorealistic product photograph for the online shop of a French bulk grocer and greengrocer. The product names are in French.
Product: "Oeufs Nature et Co bio".
Details (never written in the image): category: frais_pk; origin: France.
Presentation: one item in plain unlabelled packaging, standing on a light wooden store shelf.
Show only this product.
Style: warm natural light, realistic textures and natural imperfections, shallow depth of field, light wood background.
Strict rules: no text, no letters, no numbers, no price tags, no labels, no logo, no watermark, no brand, no people, no hands.
```

## 17. bulk prd-014

```text
Photorealistic product photograph for the online shop of a French bulk grocer and greengrocer. The product names are in French.
Product: "Haricots rouges bio".
Details (never written in the image): category: legumineuses; origin: France.
Presentation: loose bulk goods in an open kraft paper bag, some spilling onto a light wooden shelf.
Show only this product.
Style: warm natural light, realistic textures and natural imperfections, shallow depth of field, light wood background.
Strict rules: no text, no letters, no numbers, no price tags, no labels, no logo, no watermark, no brand, no people, no hands.
```

## 18. bulk prd-017

```text
Photorealistic product photograph for the online shop of a French bulk grocer and greengrocer. The product names are in French.
Product: "Quinoa".
Details (never written in the image): category: cereales; origin: Allemagne.
Presentation: loose bulk goods in an open kraft paper bag, some spilling onto a light wooden shelf.
Show only this product.
Style: warm natural light, realistic textures and natural imperfections, shallow depth of field, light wood background.
Strict rules: no text, no letters, no numbers, no price tags, no labels, no logo, no watermark, no brand, no people, no hands.
```

## 19. bulk prd-049

```text
Photorealistic product photograph for the online shop of a French bulk grocer and greengrocer. The product names are in French.
Product: "Paprika".
Details (never written in the image): category: epices; origin: France.
Presentation: loose bulk goods in an open kraft paper bag, some spilling onto a light wooden shelf.
Show only this product.
Style: warm natural light, realistic textures and natural imperfections, shallow depth of field, light wood background.
Strict rules: no text, no letters, no numbers, no price tags, no labels, no logo, no watermark, no brand, no people, no hands.
```

## 20. bulk prd-060

```text
Photorealistic product photograph for the online shop of a French bulk grocer and greengrocer. The product names are in French.
Product: "Penne complètes".
Details (never written in the image): category: pates; origin: Espagne.
Presentation: loose bulk goods in an open kraft paper bag, some spilling onto a light wooden shelf.
Show only this product.
Style: warm natural light, realistic textures and natural imperfections, shallow depth of field, light wood background.
Strict rules: no text, no letters, no numbers, no price tags, no labels, no logo, no watermark, no brand, no people, no hands.
```

## 21. bulk prd-112

```text
Photorealistic product photograph for the online shop of a French bulk grocer and greengrocer. The product names are in French.
Product: "Tomates concassées bio 400 g".
Details (never written in the image): category: conserves; origin: France.
Presentation: one item in plain unlabelled packaging, standing on a light wooden store shelf.
Show only this product.
Style: warm natural light, realistic textures and natural imperfections, shallow depth of field, light wood background.
Strict rules: no text, no letters, no numbers, no price tags, no labels, no logo, no watermark, no brand, no people, no hands.
```

## 22. bulk prd-167

```text
Photorealistic product photograph for the online shop of a French bulk grocer and greengrocer. The product names are in French.
Product: "Chocolat noir".
Details (never written in the image): category: epicerie_sucree; origin: France.
Presentation: one item in plain unlabelled packaging, standing on a light wooden store shelf.
Show only this product.
Style: warm natural light, realistic textures and natural imperfections, shallow depth of field, light wood background.
Strict rules: no text, no letters, no numbers, no price tags, no labels, no logo, no watermark, no brand, no people, no hands.
```

## 23. bulk prd-282

```text
Photorealistic product photograph for the online shop of a French bulk grocer and greengrocer. The product names are in French.
Product: "Lait bio".
Details (never written in the image): category: frais; origin: France.
Presentation: one item in plain unlabelled packaging, standing on a light wooden store shelf.
Show only this product.
Style: warm natural light, realistic textures and natural imperfections, shallow depth of field, light wood background.
Strict rules: no text, no letters, no numbers, no price tags, no labels, no logo, no watermark, no brand, no people, no hands.
```

## 24. greengrocer prd-045

```text
Photorealistic product photograph for the online shop of a French bulk grocer and greengrocer. The product names are in French.
Product: "Grenades".
Details (never written in the image): category: fruits_exotiques; origin: Maroc.
Presentation: fresh whole produce arranged in a light wooden crate, as on a store shelf.
Show only this product.
Style: warm natural light, realistic textures and natural imperfections, shallow depth of field, light wood background.
Strict rules: no text, no letters, no numbers, no price tags, no labels, no logo, no watermark, no brand, no people, no hands.
```

## 25. greengrocer prd-088

```text
Photorealistic product photograph for the online shop of a French bulk grocer and greengrocer. The product names are in French.
Product: "Coriandre bio (botte)".
Details (never written in the image): category: salades_herbes; origin: France.
Presentation: fresh whole produce arranged in a light wooden crate, as on a store shelf.
Show only this product.
Style: warm natural light, realistic textures and natural imperfections, shallow depth of field, light wood background.
Strict rules: no text, no letters, no numbers, no price tags, no labels, no logo, no watermark, no brand, no people, no hands.
```

## 26. greengrocer prd-110

```text
Photorealistic product photograph for the online shop of a French bulk grocer and greengrocer. The product names are in French.
Product: "Miel de fleurs bio".
Details (never written in the image): category: epicerie_pk; origin: France.
Presentation: one item in plain unlabelled packaging, standing on a light wooden store shelf.
Show only this product.
Style: warm natural light, realistic textures and natural imperfections, shallow depth of field, light wood background.
Strict rules: no text, no letters, no numbers, no price tags, no labels, no logo, no watermark, no brand, no people, no hands.
```

## 27. bulk off-001: Panier de la semaine

```text
Photorealistic photograph of one grocery basket for the online shop of a French bulk grocer and greengrocer. The product names are in French.
Contents, all visible and recognisable, and nothing else (details are never written in the image):
- 250 g of "Boulgour bio" (category: cereales; origin: Espagne): loose in an open kraft paper bag.
- 2 pieces of "Semoule Nature et Co bio 1 kg" (category: cereales_pk; origin: France): in plain unlabelled packaging.
- 1 kg of "Curcuma bio" (category: epices; origin: France): loose in an open kraft paper bag.
- 2 pieces of "Huile de sésame Nature et Co 75 cl" (category: huiles_vinaigres; origin: France): in plain unlabelled packaging.
- 500 g of "Lentilles blondes" (category: legumineuses; origin: France): loose in an open kraft paper bag.
- 2 pieces of "Lentilles vertes 1 kg" (category: legumineuses_pk; origin: France): in plain unlabelled packaging.
Presentation: everything arranged together in one light wooden crate.
Style: warm natural light, realistic textures and natural imperfections, shallow depth of field, light wood background.
Strict rules: no text, no letters, no numbers, no price tags, no labels, no logo, no watermark, no brand, no people, no hands.
```

## 28. bulk off-002: Panier petit-déj

```text
Photorealistic photograph of one grocery basket for the online shop of a French bulk grocer and greengrocer. The product names are in French.
Contents, all visible and recognisable, and nothing else (details are never written in the image):
- 2 pieces of "Semoule bio 1 kg" (category: cereales_pk; origin: France): in plain unlabelled packaging.
- 2 pieces of "Miel de fleurs Nature et Co bio" (category: epicerie_sucree; origin: France): in plain unlabelled packaging.
- 500 g of "Amandes bio" (category: fruits_secs; origin: Turquie): loose in an open kraft paper bag.
- 500 g of "Dattes bio" (category: fruits_secs; origin: France): loose in an open kraft paper bag.
- 2 pieces of "Thé noir" (category: the_cafe; origin: France): in plain unlabelled packaging.
Presentation: everything arranged together in one light wooden crate.
Style: warm natural light, realistic textures and natural imperfections, shallow depth of field, light wood background.
Strict rules: no text, no letters, no numbers, no price tags, no labels, no logo, no watermark, no brand, no people, no hands.
```

## 29. greengrocer off-001: Panier de la semaine

```text
Photorealistic photograph of one grocery basket for the online shop of a French bulk grocer and greengrocer. The product names are in French.
Contents, all visible and recognisable, and nothing else (details are never written in the image):
- 250 g of "Abricots bio" (category: fruits; origin: Maroc): fresh whole produce.
- 500 g of "Prunes bio" (category: fruits; origin: Italie): fresh whole produce.
- 1 kg of "Pommes de terre bio" (category: legumes; origin: Italie): fresh whole produce.
- 500 g of "Tomates cerises bio" (category: legumes; origin: France): fresh whole produce.
- 250 g of "Tomates grappe bio" (category: legumes; origin: Maroc): fresh whole produce.
- 1 piece of "Salade batavia bio (botte)" (category: salades_herbes; origin: Italie): fresh whole produce.
Presentation: everything arranged together in one light wooden crate.
Style: warm natural light, realistic textures and natural imperfections, shallow depth of field, light wood background.
Strict rules: no text, no letters, no numbers, no price tags, no labels, no logo, no watermark, no brand, no people, no hands.
```

## 30. greengrocer off-002: Panier petit-déj

```text
Photorealistic photograph of one grocery basket for the online shop of a French bulk grocer and greengrocer. The product names are in French.
Contents, all visible and recognisable, and nothing else (details are never written in the image):
- 1 kg of "Oranges" (category: agrumes; origin: France): fresh whole produce.
- 1 piece of "Cidre doux Terroir" (category: epicerie_pk; origin: France): in plain unlabelled packaging.
- 2 pieces of "Oeufs Nature et Co bio" (category: frais_pk; origin: France): in plain unlabelled packaging.
- 1 piece of "Oeufs Nature et Co" (category: frais_pk; origin: France): in plain unlabelled packaging.
- 250 g of "Prunes bio" (category: fruits; origin: Italie): fresh whole produce.
- 250 g of "Pêches" (category: fruits; origin: Maroc): fresh whole produce.
Presentation: everything arranged together in one light wooden crate.
Style: warm natural light, realistic textures and natural imperfections, shallow depth of field, light wood background.
Strict rules: no text, no letters, no numbers, no price tags, no labels, no logo, no watermark, no brand, no people, no hands.
```
