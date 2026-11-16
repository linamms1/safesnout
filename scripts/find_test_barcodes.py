#!/usr/bin/env python3
"""
Find real pet food barcodes for SafeSnout testing.

Usage (run on your own computer, not in v0):
  1. Download the Open Pet Food Facts data export:
       https://static.openpetfoodfacts.org/data/openpetfoodfacts-products.jsonl.gz
  2. Put it in the same folder as this script, then run:
       python3 scripts/find_test_barcodes.py openpetfoodfacts-products.jsonl.gz

It streams the file (no need to unzip it) and prints:
  - products sold in the United States that list ingredients, split into
    "contains chicken" (for Pepper's allergen test) and "no chicken" (control).
Field names (code, product_name, brands, ingredients_text, countries_tags) follow
Open Food Facts' export format. If a field is missing in your copy, adjust below.
Data is from Open Pet Food Facts under the ODbL license; credit them if you share it.
"""
import gzip, json, sys

PER_GROUP = 8
path = sys.argv[1] if len(sys.argv) > 1 else "openpetfoodfacts-products.jsonl.gz"
chicken, no_chicken, scanned = [], [], 0

with gzip.open(path, "rt", encoding="utf-8") as f:
    for line in f:
        scanned += 1
        try:
            p = json.loads(line)
        except json.JSONDecodeError:
            continue
        code = str(p.get("code", "")).strip()
        ing = (p.get("ingredients_text") or p.get("ingredients_text_en") or "").strip()
        countries = p.get("countries_tags") or []
        if not code.isdigit() or len(code) not in (12, 13) or not ing:
            continue
        if "en:united-states" not in countries:
            continue
        row = (code, p.get("product_name") or "(no name)", p.get("brands") or "", ing[:90])
        if "chicken" in ing.lower():
            if len(chicken) < PER_GROUP: chicken.append(row)
        else:
            if len(no_chicken) < PER_GROUP: no_chicken.append(row)
        if len(chicken) >= PER_GROUP and len(no_chicken) >= PER_GROUP:
            break

def show(title, rows):
    print(f"\n=== {title} ===")
    for code, name, brand, ing in rows:
        print(f"{code}  |  {name}  |  {brand}\n      ingredients: {ing}...")

print(f"Scanned {scanned} records.")
show("US products that CONTAIN chicken (use for the Pepper allergen test)", chicken)
show("US products with NO chicken (use as the control)", no_chicken)
print("\nNext: open https://world.openpetfoodfacts.org/api/v3/product/<barcode>.json for 2 or 3 of these "
      "to confirm the live API returns ingredients, then paste the barcodes into seed_demo.json under "
      "test_inputs > barcode_checks.")
