import json
import re
import urllib.parse
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC_DATA = ROOT / "src_data"
REF_DIR = ROOT / "data" / "reference"
PUBLIC = ROOT / "public"
API_DIR = PUBLIC / "api"


def rewrite_urls(obj):
    if isinstance(obj, str):
        if obj.startswith("https://cdn.rhea.sarl/"):
            return "/cdn/" + obj[len("https://cdn.rhea.sarl/"):]
        if obj.startswith("https://rhea.sarl/_app/immutable/"):
            return obj[len("https://rhea.sarl"):]
        return obj
    if isinstance(obj, list):
        return [rewrite_urls(x) for x in obj]
    if isinstance(obj, dict):
        return {k: rewrite_urls(v) for k, v in obj.items()}
    return obj


def save_api(rel_path: str, obj):
    target = API_DIR / rel_path
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps(rewrite_urls(obj), ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


def save_api_pretty(rel_path: str, obj):
    target = API_DIR / rel_path
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps(rewrite_urls(obj), indent=2, ensure_ascii=False), encoding="utf-8")


def build_icons_manifest():
    js_text = (REF_DIR / "DgQ3qXcr.js").read_text(encoding="utf-8")
    # Parse varName -> asset filename
    var_to_file = {}
    for var_name, asset_rel in re.findall(r"([A-Za-z0-9_$]+)=new URL\(`\.\./assets/([^`]+)`", js_text):
        var_to_file[var_name] = f"/_app/immutable/assets/{asset_rel}"

    # Parse "./assets/icons/icon_<key>.png":varName and "./assets/icons/implants/<key>.png":varName
    icon_map = {}
    for key_path, var_name in re.findall(r'"\./assets/icons/(?:implants/)?([^"]+)\.png":([A-Za-z0-9_$]+)', js_text):
        if var_name in var_to_file:
            if key_path.startswith("icon_"):
                short_key = key_path[len("icon_"):]
                icon_map[short_key] = var_to_file[var_name]
            icon_map[key_path] = var_to_file[var_name]
    return icon_map


def main():
    API_DIR.mkdir(parents=True, exist_ok=True)

    # 1. Icons manifest
    icon_map = build_icons_manifest()
    save_api_pretty("icons.json", icon_map)
    print(f"Saved icons.json with {len(icon_map)} icon mappings.")

    # Verify all icon files exist locally
    missing_icons = [v for v in set(icon_map.values()) if not (PUBLIC / urllib.parse.unquote(v.lstrip("/"))).exists()]
    print(f"Missing icon files: {len(missing_icons)}")

    # 2. Weapons index & cards
    weapons_index = json.loads((SRC_DATA / "weapons_index.json").read_text(encoding="utf-8"))
    save_api_pretty("weapons/index.json", weapons_index)

    weapon_cards = json.loads((SRC_DATA / "weapon_cards.json").read_text(encoding="utf-8"))
    save_api("weapons/cards.json", weapon_cards)

    # 3. Individual weapons
    weapons_all = json.loads((SRC_DATA / "weapons_all.json").read_text(encoding="utf-8"))
    for slug, wobj in weapons_all.items():
        save_api(f"weapons/{slug}.json", wobj)
    print(f"Saved {len(weapons_all)} individual weapon endpoints.")

    # 4. Weapon mods per weapon hash
    weapon_mods_all = json.loads((SRC_DATA / "weapon_mods_all.json").read_text(encoding="utf-8"))
    for whash, mobj in weapon_mods_all.items():
        save_api(f"weapon-mods/{whash}.json", mobj)
    print(f"Saved {len(weapon_mods_all)} per-weapon mod endpoints.")

    # 5. All 12 item categories
    items_all = json.loads((SRC_DATA / "items_all.json").read_text(encoding="utf-8"))
    for itype, ipayload in items_all.items():
        save_api(f"items/{itype}.json", ipayload)
    print(f"Saved {len(items_all)} item category endpoints.")

    # 6. Cards gallery
    cards_gallery = json.loads((SRC_DATA / "cards_gallery.json").read_text(encoding="utf-8"))
    if isinstance(cards_gallery, list) and len(cards_gallery) > 1 and isinstance(cards_gallery[1], dict):
        save_api("cards-gallery.json", cards_gallery[1])

    # 7. Curated PvP Shield & Runner Health Reference (derived from Rhea's Shields implants & Consumables)
    shields_ref = {
        "runnerBaseHp": 120,
        "shieldSlotHp": 20,
        "maxShieldSlots": 4,
        "patchNote": "Marathon Base Runner Health (120 HP, verified via Panacea Kit 120 Heal) + Modular Shield Slots (20 HP/slot, up to +80 Shield HP).",
        "tiers": [
            {
                "id": "none",
                "label": "No Shield",
                "shortLabel": "Unshielded",
                "subLabel": "Broken / 0 Slots",
                "rarity": "None",
                "color": "#717582",
                "baseHp": 120,
                "shieldHp": 0,
                "damageReduction": 0,
                "effectiveShieldHp": 0,
                "totalEhp": 120,
                "items": []
            },
            {
                "id": "standard",
                "label": "Base Shield",
                "shortLabel": "Base (White)",
                "subLabel": "1 Slot (+20)",
                "rarity": "Standard",
                "color": "#c5c5cb",
                "baseHp": 120,
                "shieldHp": 20,
                "damageReduction": 0,
                "effectiveShieldHp": 20,
                "totalEhp": 140,
                "items": ["Base Runner Shield (1 Slot)"]
            },
            {
                "id": "enhanced",
                "label": "Enhanced Shield",
                "shortLabel": "Enhanced (Green)",
                "subLabel": "2 Slots / Reinf. V1 (+40)",
                "rarity": "Enhanced",
                "color": "#01df83",
                "baseHp": 120,
                "shieldHp": 40,
                "damageReduction": 0,
                "effectiveShieldHp": 40,
                "totalEhp": 160,
                "items": ["Protector V1 (+1 Slot)", "Reinforced Shields V1 (20 @ 50% DR)"]
            },
            {
                "id": "deluxe",
                "label": "Deluxe Shield",
                "shortLabel": "Deluxe (Blue)",
                "subLabel": "3 Slots (+60)",
                "rarity": "Deluxe",
                "color": "#479ce8",
                "baseHp": 120,
                "shieldHp": 60,
                "damageReduction": 0,
                "effectiveShieldHp": 60,
                "totalEhp": 180,
                "items": ["Protector V2 (+2 Slots)"]
            },
            {
                "id": "superior",
                "label": "Superior Shield",
                "shortLabel": "Superior (Purple)",
                "subLabel": "4 Slots (+80)",
                "rarity": "Superior",
                "color": "#ae2aea",
                "baseHp": 120,
                "shieldHp": 80,
                "damageReduction": 0,
                "effectiveShieldHp": 80,
                "totalEhp": 200,
                "items": ["Protector V3 (+3 Slots)"]
            },
            {
                "id": "prestige",
                "label": "Prestige Shield",
                "shortLabel": "Prestige (Gold)",
                "subLabel": "Spectre / Reinf. V2 (+80)",
                "rarity": "Prestige",
                "color": "#efd806",
                "baseHp": 120,
                "shieldHp": 80,
                "damageReduction": 0,
                "effectiveShieldHp": 80,
                "totalEhp": 200,
                "items": ["Spectre Armor (+3 Slots, Invis on break)", "Reinforced Shields V2 (40 @ 50% DR)"]
            }
        ],
        "burstDelays": {
            "d54-battle-pistol": 0.137,
            "br33-volley-rifle": 0.228,
            "brrt-smg": 0.160,
            "twin-tap-hbr": 0.180
        }
    }
    save_api_pretty("pvp-shields.json", shields_ref)
    print("Saved pvp-shields.json.")


if __name__ == "__main__":
    main()
