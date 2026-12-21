import concurrent.futures
import json
import os
import re
import time
import urllib.parse
import urllib.request
from pathlib import Path

BASE_URL = "https://rhea.sarl"
CDN_URL = "https://cdn.rhea.sarl"
ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / "data" / "raw"
DATA_DIR = ROOT / "src_data"
REF_DIR = ROOT / "data" / "reference"
PUBLIC_DIR = ROOT / "public"

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    "Accept": "*/*",
}

ITEM_TYPES = [
    "implant",
    "weapon-mod",
    "runner-core",
    "backpack",
    "consumable",
    "equipment",
    "flash-boost",
    "key",
    "salvage",
    "schema",
    "trinket",
    "valuable",
]

IMMUTABLE_RE = re.compile(
    r"/_app/immutable/(?:entry|nodes|chunks|assets)/[A-Za-z0-9._%\- ]+\.(?:js|css|webp|png|svg|woff2|jpg|jpeg|ico)"
)
REL_IMMUTABLE_RE = re.compile(
    r"""["'`](\.\.?/(?:chunks|nodes|entry|assets)/[A-Za-z0-9._%\- ]+\.(?:js|css|webp|png|svg|woff2|jpg|jpeg|ico))["'`]"""
)


def log(msg: str):
    print(msg, flush=True)


def fetch_bytes(url: str, retries: int = 3) -> bytes:
    for attempt in range(retries):
        try:
            req = urllib.request.Request(url, headers=HEADERS)
            with urllib.request.urlopen(req, timeout=12) as resp:
                return resp.read()
        except Exception:
            if attempt == retries - 1:
                raise
            time.sleep(0.4 * (attempt + 1))
    raise RuntimeError(f"Failed to fetch {url}")


def unflatten_devalue(arr):
    if not isinstance(arr, list) or len(arr) == 0:
        return arr

    memo = {}

    def hydrate(idx):
        if not isinstance(idx, int):
            return idx
        if idx == -1 or idx == -2:
            return None
        if idx == -3:
            return 1e308
        if idx == -4:
            return -1e308
        if idx == -5:
            return 0
        if idx in memo:
            return memo[idx]

        val = arr[idx]
        if val is None or isinstance(val, (str, int, float, bool)):
            memo[idx] = val
            return val

        if isinstance(val, list):
            if len(val) > 0 and isinstance(val[0], str):
                tag = val[0]
                if tag == "Date":
                    res = val[1]
                elif tag == "Set":
                    res = [hydrate(x) for x in val[1:]]
                elif tag == "Map":
                    res = {}
                    items = val[1:]
                    for k_i in range(0, len(items), 2):
                        k = hydrate(items[k_i])
                        v = hydrate(items[k_i + 1])
                        res[str(k)] = v
                elif tag == "BigInt":
                    res = int(val[1])
                elif tag == "RegExp":
                    res = {"pattern": val[1], "flags": val[2] if len(val) > 2 else ""}
                elif tag == "null":
                    res = (
                        {k: hydrate(v) for k, v in val[1].items()}
                        if len(val) > 1 and isinstance(val[1], dict)
                        else None
                    )
                else:
                    res = [tag] + [hydrate(x) for x in val[1:]]
                memo[idx] = res
                return res
            else:
                res = []
                memo[idx] = res
                for x in val:
                    res.append(hydrate(x))
                return res

        if isinstance(val, dict):
            res = {}
            memo[idx] = res
            for k, v in val.items():
                res[k] = hydrate(v)
            return res

        return val

    return hydrate(0)


def unpack_svelte_data(raw_json: dict):
    nodes = raw_json.get("nodes", [])
    unpacked_nodes = []
    for n in nodes:
        if n is None:
            unpacked_nodes.append(None)
        elif isinstance(n, dict) and n.get("type") == "data" and "data" in n:
            unpacked_nodes.append(unflatten_devalue(n["data"]))
        else:
            unpacked_nodes.append(n)
    return unpacked_nodes


def save_json(path: Path, obj):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(obj, indent=2, ensure_ascii=False), encoding="utf-8")


def collect_strings(obj, out: set):
    if isinstance(obj, str):
        out.add(obj)
    elif isinstance(obj, list):
        for x in obj:
            collect_strings(x, out)
    elif isinstance(obj, dict):
        for k, v in obj.items():
            collect_strings(k, out)
            collect_strings(v, out)


def norm_immutable_path(rel: str) -> str:
    unq = urllib.parse.unquote(rel.split("?")[0])
    return urllib.parse.quote(unq, safe="/:._-")


def main():
    for d in [RAW_DIR, DATA_DIR, REF_DIR, PUBLIC_DIR]:
        d.mkdir(parents=True, exist_ok=True)

    log("1. Fetching HTML pages & JS/CSS source chunks...")
    pages = ["/weapons", "/items", "/changelog", "/cards"]
    code_queue = []
    asset_urls = set()

    def enqueue_rel(rel: str):
        quoted = norm_immutable_path(rel)
        unquoted = urllib.parse.unquote(quoted).lstrip("/")
        if quoted.endswith((".js", ".css")):
            code_queue.append((quoted, unquoted))
        else:
            asset_urls.add((f"{BASE_URL}{quoted}", PUBLIC_DIR / unquoted))

    for p in pages:
        slug_name = p.strip("/") or "index"
        html_file = REF_DIR / f"{slug_name}.html"
        if html_file.exists():
            html_bytes = html_file.read_bytes()
        else:
            html_bytes = fetch_bytes(f"{BASE_URL}{p}")
            html_file.write_bytes(html_bytes)
        html_text = html_bytes.decode("utf-8", errors="replace")
        for m in IMMUTABLE_RE.findall(html_text):
            enqueue_rel(m)

    seen_code = set()
    while code_queue:
        quoted, unquoted = code_queue.pop()
        if quoted in seen_code:
            continue
        seen_code.add(quoted)
        pub_target = PUBLIC_DIR / unquoted
        ref_target = REF_DIR / Path(unquoted).name
        if pub_target.exists():
            b = pub_target.read_bytes()
        else:
            try:
                b = fetch_bytes(f"{BASE_URL}{quoted}")
                pub_target.parent.mkdir(parents=True, exist_ok=True)
                pub_target.write_bytes(b)
            except Exception as e:
                log(f"  [WARN] Could not fetch {quoted}: {e}")
                continue
        if not ref_target.exists():
            ref_target.write_bytes(b)

        txt = b.decode("utf-8", errors="replace")
        for m in IMMUTABLE_RE.findall(txt):
            enqueue_rel(m)
        base_dir = os.path.dirname(urllib.parse.unquote(quoted))
        for m in REL_IMMUTABLE_RE.findall(txt):
            resolved = os.path.normpath(os.path.join(base_dir, m)).replace("\\", "/")
            if resolved.startswith("/_app/immutable/"):
                enqueue_rel(resolved)
        for m in re.findall(r'url\(["\']?([^"\')]+)["\']?\)', txt):
            if m.startswith(("data:", "http")):
                continue
            resolved = os.path.normpath(os.path.join(base_dir, m)).replace("\\", "/")
            if resolved.startswith("/_app/immutable/"):
                enqueue_rel(resolved)

    log(f"  Processed {len(seen_code)} JS/CSS chunks ({len(asset_urls)} code-referenced assets queued).")

    log("2. Fetching master weapons list & cards.json...")
    cards_raw = json.loads(fetch_bytes(f"{BASE_URL}/weapons/cards.json").decode("utf-8"))
    save_json(DATA_DIR / "cards.json", cards_raw)

    weapons_root_raw = json.loads(fetch_bytes(f"{BASE_URL}/weapons/__data.json").decode("utf-8"))
    save_json(RAW_DIR / "weapons_root.json", weapons_root_raw)
    weapons_root_nodes = unpack_svelte_data(weapons_root_raw)
    weapons_list = None
    for node in weapons_root_nodes:
        if isinstance(node, dict) and "weapons" in node:
            weapons_list = node["weapons"]
            break
    if not weapons_list:
        raise RuntimeError("Could not find weapons list in /weapons/__data.json")
    save_json(DATA_DIR / "weapons_index.json", weapons_list)
    log(f"  Found {len(weapons_list)} weapons/variants.")

    log("3. Fetching all individual weapon stat models & per-weapon mod JSONs...")
    all_weapons_detail = {}
    weapon_hashes = {w["hash"] for w in weapons_list}

    def fetch_one_weapon(w):
        slug = w["slug"]
        url = f"{BASE_URL}/weapons/__data.json?id={urllib.parse.quote(slug)}"
        raw = json.loads(fetch_bytes(url).decode("utf-8"))
        nodes = unpack_svelte_data(raw)
        weapon_obj = None
        for node in nodes:
            if isinstance(node, dict) and "weapon" in node:
                weapon_obj = node["weapon"]
                break
        return slug, raw, weapon_obj

    with concurrent.futures.ThreadPoolExecutor(max_workers=14) as ex:
        futures = [ex.submit(fetch_one_weapon, w) for w in weapons_list]
        for f in concurrent.futures.as_completed(futures):
            slug, raw, weapon_obj = f.result()
            save_json(RAW_DIR / "weapons" / f"{slug}.json", raw)
            save_json(DATA_DIR / "weapons" / f"{slug}.json", weapon_obj)
            all_weapons_detail[slug] = weapon_obj
            if weapon_obj and weapon_obj.get("baseWeapon"):
                bw = weapon_obj["baseWeapon"]
                weapon_hashes.add(bw["hash"] if isinstance(bw, dict) else bw)
            if weapon_obj and weapon_obj.get("hash"):
                weapon_hashes.add(weapon_obj["hash"])

    save_json(DATA_DIR / "weapons_all.json", all_weapons_detail)
    log(f"  Saved {len(all_weapons_detail)} unpacked weapon models.")

    all_weapon_mods = {}

    def fetch_weapon_mod_file(whash):
        url = f"{BASE_URL}/weapons/{whash}.json"
        try:
            b = fetch_bytes(url, retries=2)
            return whash, json.loads(b.decode("utf-8"))
        except Exception:
            return whash, None

    with concurrent.futures.ThreadPoolExecutor(max_workers=14) as ex:
        futures = [ex.submit(fetch_weapon_mod_file, h) for h in sorted(weapon_hashes)]
        for f in concurrent.futures.as_completed(futures):
            whash, mod_data = f.result()
            if mod_data is not None:
                save_json(DATA_DIR / "weapon_mods" / f"{whash}.json", mod_data)
                all_weapon_mods[whash] = mod_data

    save_json(DATA_DIR / "weapon_mods_all.json", all_weapon_mods)
    log(f"  Saved {len(all_weapon_mods)} per-weapon mod compatibility payloads.")

    log("4. Fetching all 12 item categories, /changelog, and /cards...")
    all_items_by_type = {}

    def fetch_item_type(itype):
        url = f"{BASE_URL}/items/__data.json?type={urllib.parse.quote(itype)}"
        raw = json.loads(fetch_bytes(url).decode("utf-8"))
        nodes = unpack_svelte_data(raw)
        item_payload = None
        for node in nodes:
            if isinstance(node, dict) and "sections" in node:
                item_payload = node
                break
        return itype, raw, item_payload

    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as ex:
        futures = [ex.submit(fetch_item_type, t) for t in ITEM_TYPES]
        for f in concurrent.futures.as_completed(futures):
            itype, raw, item_payload = f.result()
            save_json(RAW_DIR / "items" / f"{itype}.json", raw)
            save_json(DATA_DIR / "items" / f"{itype}.json", item_payload)
            all_items_by_type[itype] = item_payload
            sec_count = sum(len(s.get("items", [])) for s in (item_payload or {}).get("sections", []))
            log(f"  - {itype}: {sec_count} items")

    # Preserve canonical ITEM_TYPES order
    ordered_items = {k: all_items_by_type[k] for k in ITEM_TYPES if k in all_items_by_type}
    save_json(DATA_DIR / "items_all.json", ordered_items)

    for extra_route in ["changelog", "cards"]:
        try:
            raw = json.loads(fetch_bytes(f"{BASE_URL}/{extra_route}/__data.json").decode("utf-8"))
            save_json(RAW_DIR / f"{extra_route}.json", raw)
            save_json(DATA_DIR / f"{extra_route}.json", unpack_svelte_data(raw))
        except Exception as e:
            log(f"  [INFO] /{extra_route}/__data.json: {e}")

    log("5. Discovering all image/icon/weapon-layer assets across all unpacked data...")
    all_strings = set()
    collect_strings(cards_raw, all_strings)
    collect_strings(weapons_list, all_strings)
    collect_strings(all_weapons_detail, all_strings)
    collect_strings(all_weapon_mods, all_strings)
    collect_strings(ordered_items, all_strings)

    for s in all_strings:
        if not isinstance(s, str):
            continue
        if s.startswith("/_app/immutable/"):
            quoted = norm_immutable_path(s)
            unq = urllib.parse.unquote(quoted).lstrip("/")
            asset_urls.add((f"{BASE_URL}{quoted}", PUBLIC_DIR / unq))
        elif s.startswith("https://rhea.sarl/_app/immutable/"):
            rel = s[len("https://rhea.sarl"):]
            quoted = norm_immutable_path(rel)
            unq = urllib.parse.unquote(quoted).lstrip("/")
            asset_urls.add((f"{BASE_URL}{quoted}", PUBLIC_DIR / unq))
        elif s.startswith("https://cdn.rhea.sarl/"):
            rel = s[len("https://cdn.rhea.sarl/"):]
            asset_urls.add((s, PUBLIC_DIR / "cdn" / urllib.parse.unquote(rel)))

    for slug, w in all_weapons_detail.items():
        if not isinstance(w, dict):
            continue
        for skin in w.get("skins") or []:
            layers = skin.get("layers") if isinstance(skin, dict) else None
            if not isinstance(layers, dict):
                continue
            lurl = (layers.get("url") or "").rstrip("/")
            if not lurl.startswith("https://cdn.rhea.sarl/"):
                continue
            rel_base = lurl[len("https://cdn.rhea.sarl/"):]
            files_to_grab = set()
            frame = layers.get("frame")
            if isinstance(frame, dict) and frame.get("file"):
                files_to_grab.add(frame["file"])
            anim = layers.get("anim")
            if isinstance(anim, dict):
                for k in ("file", "mask", "video"):
                    if anim.get(k):
                        files_to_grab.add(anim[k])
            for d in layers.get("defaults") or []:
                lyr = d.get("layer") if isinstance(d, dict) else None
                if isinstance(lyr, dict) and lyr.get("file"):
                    files_to_grab.add(lyr["file"])
            for mod_entries in (layers.get("mods") or {}).values():
                for d in mod_entries or []:
                    lyr = d.get("layer") if isinstance(d, dict) else None
                    if isinstance(lyr, dict) and lyr.get("file"):
                        files_to_grab.add(lyr["file"])
            for fname in files_to_grab:
                asset_urls.add((f"{lurl}/{fname}", PUBLIC_DIR / "cdn" / rel_base / fname))

    to_download = [(u, t) for (u, t) in asset_urls if not t.exists()]
    log(f"  Found {len(asset_urls)} total asset URLs ({len(to_download)} new to download)...")

    downloaded = 0
    failed = 0

    def dl_asset(pair):
        url, target = pair
        try:
            b = fetch_bytes(url, retries=2)
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(b)
            return True, url
        except Exception as e:
            return False, f"{url} ({e})"

    with concurrent.futures.ThreadPoolExecutor(max_workers=16) as ex:
        futures = [ex.submit(dl_asset, pair) for pair in to_download]
        for idx, f in enumerate(concurrent.futures.as_completed(futures), 1):
            ok, info = f.result()
            if ok:
                downloaded += 1
            else:
                failed += 1
                if failed <= 10:
                    log(f"    [MISS] {info}")
            if idx % 200 == 0:
                log(f"    Progress: {idx}/{len(to_download)} assets ({downloaded} ok, {failed} miss)")

    log(f"  Assets complete: {downloaded} downloaded, {failed} missed.")
    log("DONE!")


if __name__ == "__main__":
    main()
