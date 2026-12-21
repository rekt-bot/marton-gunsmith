import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "src_data"

weapons_all = json.loads((DATA / "weapons_all.json").read_text(encoding="utf-8"))
weapons_idx = json.loads((DATA / "weapons_index.json").read_text(encoding="utf-8"))
items_all = json.loads((DATA / "items_all.json").read_text(encoding="utf-8"))
cards_all = json.loads((DATA / "cards.json").read_text(encoding="utf-8"))

print("=== 1. CARDS.JSON TOP-LEVEL KEYS ===")
if isinstance(cards_all, dict):
    print({k: (len(v) if hasattr(v, "__len__") else type(v).__name__) for k, v in cards_all.items()})
else:
    print(type(cards_all), len(cards_all))

print("\n=== 2. SHIELD & DEFENSIVE ITEMS AUDIT ===")
for sec in items_all["implant"]["sections"]:
    if sec["name"] == "Shields":
        print("-- Shields section --")
        for it in sec["items"]:
            print(json.dumps(it, ensure_ascii=False))

print("\n-- Defensive keywords in Implants / Cores / Consumables / Equipment / Boosts --")
keywords = ["shield", "health", "resist", "damage", "headshot", "precision", "skull", "armor", "ballistic", "volt"]
for cat in ["implant", "consumable", "equipment", "flash-boost", "runner-core"]:
    matches = []
    for sec in items_all[cat]["sections"]:
        for it in sec["items"]:
            blob = json.dumps(it, ensure_ascii=False).lower()
            if any(k in blob for k in ["shield slot", "reinforced", "ballistic resistance", "volt resistance", "thick skull", "overshield", "heal", "shield recharge", "precision damage taken"]):
                matches.append((sec["name"], it["name"], it["rarity"], it["card"].get("stats"), it["card"].get("perks")))
    print(f"[{cat}] {len(matches)} defensive matches:")
    for m in matches[:25]:
        print("  ", m)

print("\n=== 3. ALL 98 WEAPONS STAT & GAMEPLAY AUDIT ===")
stat_names = set()
for winfo in weapons_idx:
    slug = winfo["slug"]
    w = weapons_all[slug]
    sm = w["gear"]["stat_model"]
    for st in sm["stats"]:
        stat_names.add(st["name"])

print("All unique stat names across 98 weapons:", sorted(stat_names))

print("\nSample base weapons & special mechanics:")
for winfo in weapons_idx:
    if winfo.get("variant"):
        continue
    slug = winfo["slug"]
    w = weapons_all[slug]
    sm = w["gear"]["stat_model"]
    base_ratings = {r["rating_id"]: r["value"] for r in w["gear"].get("base_ratings", [])}
    # Compute base stats quickly
    stats = {}
    for st in sm["stats"]:
        vals = st["values"]
        if len(vals) == 1:
            v = vals[0]
        else:
            r = max(0.0, min(100.0, base_ratings.get(st.get("rating_id", ""), 0.0)))
            lo = int(r)
            hi = min(100, lo + 1)
            v = vals[lo] + (vals[hi] - vals[lo]) * (r - lo) if vals[lo] is not None and vals[hi] is not None else None
        for af_id, af_vals in (st.get("also_factors") or {}).items():
            r2 = max(0.0, min(100.0, base_ratings.get(af_id, 0.0)))
            lo2 = int(r2)
            hi2 = min(100, lo2 + 1)
            f2 = af_vals[lo2] + (af_vals[hi2] - af_vals[lo2]) * (r2 - lo2)
            v = v * f2 if v is not None else None
        if v is not None:
            stats[st["name"]] = round(v, 4)
    gp = w.get("gameplay") or {}
    charge = w.get("charge")
    print(
        f"- {w['name']} ({winfo['group']}, ammo={winfo.get('ammo')}, fp_factor={sm.get('firepower_factor')}): "
        f"Dmg={stats.get('Damage')}, Prec={stats.get('Precision')}, RPM={stats.get('Rate of Fire')}, "
        f"StartRPM={stats.get('Starting Rate of Fire')}, Burst={stats.get('Rounds per Burst')}, "
        f"ChargeT={stats.get('Charge Time')}, Range={stats.get('Range')}, FallEnd={stats.get('Damage Falloff End')}, "
        f"charge={charge}, rounds={gp.get('rounds')}, chargeLevels={gp.get('chargeLevels')}"
    )
