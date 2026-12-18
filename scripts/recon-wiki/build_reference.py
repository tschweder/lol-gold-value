"""Build the data/reference/*.json deliverables from the raw wiki + Data Dragon downloads.

usage: python3 -I build_reference.py <project_root>

Inputs  (data/raw/wiki): gold_efficiency.html, modules/*.lua, ddragon_item_<ver>.json,
                         item_pages_api/*.json, item_pages_html/*.html
Outputs (data/reference): wiki-stat-gold-values.json, wiki-item-efficiency.json,
                          wiki-vs-recomputed.json, wiki-itemdata.json
(wiki-cost-analysis-samples.json is built by build_cost_analysis_samples.py)

Nothing downloaded is executed: Lua is parsed by lua_table_parser, HTML by html.parser.
"""
import json
import os
import re
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from lua_table_parser import parse_lua_data_module  # noqa: E402
from goldcalc import (lua_round2, parse_dd_stats_block, dd_stats_object,  # noqa: E402
                      resolve_wiki_stat, resolve_wiki_field, wiki_gold_value)

ROOT = sys.argv[1]
RAW = os.path.join(ROOT, "data", "raw", "wiki")
REF = os.path.join(ROOT, "data", "reference")
DD_VERSION = "16.23.1"
WIKI = "https://wiki.leagueoflegends.com/en-us/"


def load_lua(name):
    with open(os.path.join(RAW, "modules", name), encoding="utf-8") as f:
        return parse_lua_data_module(f.read())


def dump(name, obj):
    path = os.path.join(REF, name)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False, indent=1)
    return path


# ---------------------------------------------------------------- inputs
gold = load_lua("Gold_value__data.lua")
wiki_items = load_lua("ItemData__data.lua")
dd = json.load(open(os.path.join(RAW, f"ddragon_item_{DD_VERSION}.json"), encoding="utf-8"))
assert dd["version"] == DD_VERSION
dd_items = dd["data"]

os.makedirs(os.path.join(RAW, "_parsed"), exist_ok=True)
tmp_tables = os.path.join(RAW, "_parsed", "gold_efficiency.tables.json")
subprocess.run([sys.executable, "-I", os.path.join(HERE, "parse_gold_efficiency_html.py"),
                os.path.join(RAW, "gold_efficiency.html"), tmp_tables], check=True, capture_output=True)
page = json.load(open(tmp_tables, encoding="utf-8"))
tables = page["tables"]
basic_tbl = tables[0]
secondary_tbl = tables[1]
item_tbl = [t for t in tables if t["header"] and t["header"][:3] == ["Item", "Cost", "Amount"]][0]

html = open(os.path.join(RAW, "gold_efficiency.html"), encoding="utf-8").read()
m = re.search(r"its value per point is currently ([\d.]+)", re.sub(r"<[^>]+>", "", html))
PAGE_MS_VALUE = float(m.group(1).rstrip("."))


def rev_info(fname):
    d = json.load(open(os.path.join(RAW, fname), encoding="utf-8"))
    r = next(iter(d["query"]["pages"].values()))["revisions"][0]
    return {"revid": r["revid"], "timestamp": r["timestamp"], "user": r["user"], "comment": r.get("comment", "")}


REV = {
    "Gold_efficiency": rev_info("api_revisions_gold_efficiency.json"),
    "Module:Gold value/data": rev_info("api_revisions_Module_Gold_value_data.json"),
    "Module:ItemData/data": rev_info("api_revisions_Module_ItemData_data.json"),
    "Module:Item stat table": rev_info("api_revisions_Module_Item_stat_table.json"),
    "Module:Gold value": rev_info("api_revisions_Module_Gold_value.json"),
}


# ---------------------------------------------------------------- DD lookup helpers
def dd_by_name(name, sr_only=True):
    out = []
    for k, v in dd_items.items():
        if v["name"].lower() == name.lower() and (not sr_only or v["maps"].get("11")):
            out.append(k)
    return out


def dd_ref(name):
    """SR (map 11) Data Dragon entry for a reference item: cost + parsed stats."""
    ids = [i for i in dd_by_name(name) if dd_items[i]["gold"]["purchasable"]]
    ids.sort(key=int)
    i = ids[0]
    st, _ = parse_dd_stats_block(dd_items[i]["description"])
    return i, dd_items[i]["gold"]["total"], st


def wiki_ref(name):
    it = wiki_items[name]
    return it["id"], it["buy"], {k: resolve_wiki_stat(wiki_items, name, k) for k in it.get("stats", {})}


# ---------------------------------------------------------------- 1. stat gold values
STAT_UNITS = {
    "ad": "per 1 attack damage", "ah": "per 1 ability haste", "ap": "per 1 ability power",
    "armor": "per 1 armor", "mr": "per 1 magic resistance", "hp": "per 1 health", "mana": "per 1 mana",
    "hp5": "per 1% base health regeneration", "mp5": "per 1% base mana regeneration",
    "crit": "per 1% critical strike chance", "as": "per 1% bonus attack speed",
    "msflat": "per 1 flat movement speed", "ms": "per 1% movement speed",
    "armpen": "per 1% armor penetration", "hsp": "per 1% heal and shield power",
    "lethality": "per 1 lethality", "lifesteal": "per 1% life steal",
    "mpenflat": "per 1 flat magic penetration", "mpen": "per 1% magic penetration",
    "omnivamp": "per 1% omnivamp", "ohdmg": "per 1 on-hit damage", "tenacity": "per 1% tenacity",
    "cdr": "per 1% cooldown reduction", "hp5flat": "per 1 health per 5 seconds (flat)",
    "mp5flat": "per 1 mana per 5 seconds (flat)", "pvamp": "per 1% physical vamp",
    "spellvamp": "per 1% spell vamp", "critdamage": "per 1% critical strike damage",
}

# (key, reference item, stat amount key in item stats or literal, [(other_stat_key)...] subtracted, kind)
BASIC = [("ad", "Long Sword"), ("ah", "Glowing Mote"), ("ap", "Amplifying Tome"), ("armor", "Cloth Armor"),
         ("mr", "Null-Magic Mantle"), ("hp", "Ruby Crystal"), ("mana", "Sapphire Crystal"),
         ("hp5", "Rejuvenation Bead"), ("mp5", "Faerie Charm"), ("crit", "Cloak of Agility"),
         ("as", "Dagger"), ("msflat", "Boots")]
SECONDARY = [("armpen", "Last Whisper", ["ad"]), ("hsp", "Forbidden Idol", ["mp5"]),
             ("lethality", "Serrated Dirk", ["ad"]), ("lifesteal", "Vampiric Scepter", ["ad"]),
             ("mpenflat", "Sorcerer's Shoes", ["msflat"]), ("mpen", "Blighting Jewel", ["ap"]),
             ("omnivamp", "Gluttonous Greaves", ["msflat"]), ("ohdmg", "Recurve Bow", ["as"]),
             ("tenacity", "Mercury's Treads", ["msflat", "mr"])]
MS_ITEMS = ["Aether Wisp", "Rectrix", "Winged Moonplate", "Zeal"]

NOTES = {
    "ad": "Cheapest basic item granting only AD. Pickaxe and B. F. Sword are shown on the page as cheaper per point (bulk discount) but are NOT the anchor.",
    "ah": "Glowing Mote is the only pure-AH basic item.",
    "ap": "Blasting Wand / Needlessly Large Rod are cheaper per AP but are not the anchor.",
    "armor": "Chain Vest is cheaper per armor but is not the anchor.",
    "mr": "Negatron Cloak is cheaper per MR but is not the anchor.",
    "hp": "Stored as 2.666667 (six decimals). Giant's Belt is cheaper per HP but is not the anchor.",
    "mana": "",
    "hp5": "Percent of BASE health regeneration: 1 point = +1% base HP regen. Value is therefore champion-independent in the wiki even though the stat's real yield scales with the champion's base regen.",
    "mp5": "Percent of BASE mana regeneration: 1 point = +1% base mana regen. Worth nothing on manaless champions but still counted.",
    "crit": "Linear price per 1% crit; the wiki does not model crit's interaction with AD / crit damage or the 100% cap.",
    "as": "Per 1% bonus attack speed (relative to the champion's attack-speed ratio), valued identically for every champion.",
    "msflat": "Boots give 25 flat MS for 300g. Used for every flat MS source (tier-2 boots, Fervor/Rage-style passives).",
    "ms": "No basic item grants %MS. Module comment: '[the AVERAGE of the total movement speed cost deducted from (Aether Wisp + Rectrix + Winged Moonplate + Zeal)] DIVIDED BY [the AVERAGE of the sum total % movement speed values among those items]'. Exact result is 65.104167; the module stores 65.105. Also used for 'msunique'.",
    "armpen": "Percent armor penetration. Derived by subtracting Last Whisper's AD at the Long Sword rate. Linear price for a multiplicative, target-dependent stat.",
    "hsp": "Derived by subtracting Forbidden Idol's base mana regen at the Faerie Charm rate. Also used for 'hspunique'.",
    "lethality": "Derived by subtracting Serrated Dirk's AD. Flat armor penetration; real value depends on target armor.",
    "lifesteal": "Derived by subtracting Vampiric Scepter's AD. Exact residual is 375/7 = 53.571429 but the module stores 53.55 (hand-typed; ~0.04% low). Reproduce the wiki with 53.55.",
    "mpenflat": "Derived from Sorcerer's Shoes after subtracting 45 flat MS at the Boots rate. The Gold_efficiency page lists this stat under secondary reference items.",
    "mpen": "Percent magic penetration from Blighting Jewel after subtracting its AP. Exact residual is 600/13 = 46.153846; module stores 46.15 (2 decimals).",
    "omnivamp": "Derived from Gluttonous Greaves AT FULL PASSIVE STACKS: 4% base + 6% from 10 Slay stacks = 10%. Because the anchor includes a conditional passive, every other omnivamp item is valued at a rate that assumes a fully stacked boot. In the per-item table the Greaves themselves only count their 4% base (224g) and show 69.45%. Changed 46 -> 56 on 2026-10-23 (edit summary '[[V26.21]]').",
    "ohdmg": "On-hit damage (flat, per attack). Derived from Recurve Bow's 15 on-hit passive after subtracting its 15% AS. NOT a key in ItemData stats, so it never enters the automatic per-item table; it is only used in hand-written cost analyses (Wit's End, Guinsoo's, Nashor's, Terminus, BotRK, Titanic Hydra, Muramana, Ardent Censer). Stored truncated as 21.666666. Physical and magic on-hit are priced identically.",
    "tenacity": "Derived from Mercury's Treads after subtracting 45 flat MS and 20 MR. Added 2026-05-01. Stored as 10.333334.",
    "cdr": "HISTORICAL (module comment: 'from Kindlegem'). No current item grants CDR; kept so removed-item pages still compute.",
    "hp5flat": "HISTORICAL anchor: 'from Rejuvenation Bead when it granted 5 Flat HP Regen for 180 Gold' (180/5 = 36). Still APPLIED to current items with flat regen in ItemData (Doran's Shield 4, Guardian's Horn 20) and in hand-written analyses (Doran's Ring, Warmog's Heart).",
    "mp5flat": "HISTORICAL anchor: 'from Faerie Charm when it granted 3 Flat Mana Regen for 180 Gold' (180/3 = 60). Used in hand-written analyses (Doran's Ring, Guardian's Orb, Elixir of Sorcery).",
    "pvamp": "HISTORICAL. Module comment: 'estimated as lying between lifesteal and omnivamp. Currently no item grants this as a statistic'. Stale: 38.58 no longer lies between life steal (53.55) and omnivamp (56).",
    "spellvamp": "HISTORICAL. Page trivia: valued at 27.5 'until Hextech Revolver spell vamp was removed in V6.9'.",
    "critdamage": "Explicit placeholder of 0. Module comment: 'assigning a real gold value to this makes no sense, but if i dont assign ANYTHING to this, my code doesnt work'. Infinity Edge's 30% crit damage is therefore worth 0 gold in the table.",
}


def page_value(key):
    """Value as rendered on the Gold_efficiency page tables, if shown."""
    name_by_item = {}
    for r in basic_tbl["rows"]:
        name_by_item[r[1]["text"]] = r[4]["text"].split("\n")[0].strip()
    for r in secondary_tbl["rows"]:
        name_by_item[r[1]["text"]] = r[4]["text"].split("\n")[0].strip()
    item = gold[key].get("item")
    if key == "ms":
        return PAGE_MS_VALUE
    if item in name_by_item:
        return float(name_by_item[item])
    return None


stats_out = []


def derive(key, item, subtract, source):
    """Return derivation dict using `source` ('ddragon' | 'wiki_itemdata') costs and stat amounts."""
    if source == "ddragon":
        iid, cost, st = dd_ref(item)
    else:
        iid, cost, st = wiki_ref(item)
    extra_note = None
    if key == "ohdmg":
        amount = 15  # Recurve Bow passive 'Sting': 15 bonus on-hit damage (in passive text, both sources)
        extra_note = "amount taken from the item's passive text (15 on-hit), not a stat field"
    elif key == "omnivamp":
        amount = st["omnivamp"] + 6  # +0.6% x 10 Slay stacks
        extra_note = f"{st['omnivamp']}% base + 6% from 10 stacks of the Slay passive"
    elif key == "msflat":
        amount = st["msflat"]
    else:
        amount = st[key]
    sub_terms, sub_total = [], 0.0
    for s in subtract:
        v = st[s] * gold[s]["val"]
        sub_terms.append({"stat": s, "amount": st[s], "gold_per_point": gold[s]["val"], "gold": v})
        sub_total += v
    exact = (cost - sub_total) / amount
    if subtract:
        arith = f"({cost} - " + " - ".join(f"{t['amount']}*{t['gold_per_point']}" for t in sub_terms) + f") / {amount}"
    else:
        arith = f"{cost} / {amount}"
    d = {"source": source, "item_id": iid, "item_cost": cost, "stat_amount": amount, "subtracted": sub_terms,
         "arithmetic": f"{arith} = {exact:.6f}", "exact": round(exact, 6)}
    if extra_note:
        d["amount_note"] = extra_note
    return d


def add_stat(key, tier, item=None, subtract=()):
    w = gold[key]
    rec = {
        "key": key,
        "wiki_name": w["name"],
        "gold_per_point": w["val"],
        "unit": STAT_UNITS[key],
        "tier": tier,
        "reference_item": item or w.get("item"),
        "value_shown_on_gold_efficiency_page": page_value(key),
        "used_by_automatic_item_table": None,
        "notes": NOTES.get(key, ""),
    }
    if item:
        dds = derive(key, item, subtract, "ddragon")
        wks = derive(key, item, subtract, "wiki_itemdata")
        rec["derivation"] = {"from_ddragon_" + DD_VERSION: dds, "from_wiki_itemdata": wks}
        diff = dds["exact"] - w["val"]
        rec["rederived_matches_wiki"] = abs(diff) < 5e-6 + 1e-6
        rec["rederived_minus_wiki"] = round(diff, 6)
        rec["sources_agree"] = abs(dds["exact"] - wks["exact"]) < 1e-9
    stats_out.append(rec)


for k, it in BASIC:
    add_stat(k, "basic_reference_item", it)
for k, it, sub in SECONDARY:
    add_stat(k, "secondary_reference_item (composite, other stats subtracted)", it, sub)

# percent movement speed (averaged)
ms_rows = {"ddragon": [], "wiki_itemdata": []}
for src in ms_rows:
    for it in MS_ITEMS:
        iid, cost, st = dd_ref(it) if src == "ddragon" else wiki_ref(it)
        others = {k: v for k, v in st.items() if k != "ms"}
        other_gold = sum(v * gold[k]["val"] for k, v in others.items())
        ms_rows[src].append({"item": it, "item_id": iid, "cost": cost, "ms_percent": st["ms"],
                             "other_stats": others, "other_stats_gold": round(other_gold, 4),
                             "residual_gold": round(cost - other_gold, 4),
                             "residual_per_percent": round((cost - other_gold) / st["ms"], 4)})


def ms_exact(rows):
    return (sum(r["residual_gold"] for r in rows) / len(rows)) / (sum(r["ms_percent"] for r in rows) / len(rows))


ms_dd, ms_wk = ms_exact(ms_rows["ddragon"]), ms_exact(ms_rows["wiki_itemdata"])
stats_out.append({
    "key": "ms", "wiki_name": gold["ms"]["name"], "gold_per_point": gold["ms"]["val"], "unit": STAT_UNITS["ms"],
    "tier": "averaged_over_epic_items", "reference_item": MS_ITEMS,
    "value_shown_on_gold_efficiency_page": PAGE_MS_VALUE, "used_by_automatic_item_table": None,
    "notes": NOTES["ms"],
    "derivation": {
        "method": "mean(residual gold after subtracting the other stats) / mean(% MS) over the four epic items",
        "from_ddragon_" + DD_VERSION: {"rows": ms_rows["ddragon"],
                                       "arithmetic": "((" + " + ".join(str(r["residual_gold"]) for r in ms_rows["ddragon"]) + ") / 4) / 4 = %.6f" % ms_dd,
                                       "exact": round(ms_dd, 6)},
        "from_wiki_itemdata": {"rows": ms_rows["wiki_itemdata"], "exact": round(ms_wk, 6)},
    },
    "rederived_matches_wiki": abs(ms_dd - gold["ms"]["val"]) < 5e-6 + 1e-6,
    "rederived_minus_wiki": round(ms_dd - gold["ms"]["val"], 6),
    "sources_agree": abs(ms_dd - ms_wk) < 1e-9,
})

for k in ("hp5flat", "mp5flat", "cdr", "pvamp", "spellvamp"):
    add_stat(k, "historical (no current reference item)")
add_stat("critdamage", "placeholder (zero)")

# which keys does the automatic table actually exercise?
used_keys = {}
for name, it in wiki_items.items():
    for k in (it.get("stats") or {}):
        used_keys.setdefault(k.replace("unique", ""), 0)
        used_keys[k.replace("unique", "")] += 1
for rec in stats_out:
    rec["used_by_automatic_item_table"] = rec["key"] in used_keys
    rec["itemdata_items_with_this_stat"] = used_keys.get(rec["key"], 0)

not_valued = [
    {"stat": "gp10 (gold per 10 seconds)", "where": "ItemData stats key 'gp10' (World Atlas line, Doran's-style starters; 8 items)",
     "wiki_handling": "Explicitly excluded: costAnalysis skips k == 'gp10'; f.baseefficiency skips it because Gold value/data has no 'gp10' entry. Cull's page values gold generated 1:1 by hand (+1g of value per 1g earned)."},
    {"stat": "spec / spec2 (free-text special stats, e.g. '+{{adaptive|80}}', '+3 health on-hit')", "where": "ItemData stats key 'spec' (10 items, mostly Arena prismatics)",
     "wiki_handling": "Excluded (no numeric value). Swiftmarch's page values adaptive force by hand as 0.6 AD (21g) or 1 AP (20g) per point."},
    {"stat": "critical strike damage", "where": "ItemData stats key 'critdamage' (Infinity Edge +30%, 2 items)",
     "wiki_handling": "Has an entry with val = 0, so it contributes 0 gold."},
    {"stat": "ultimate haste / basic ability haste / summoner spell haste / item haste", "where": "Only inside effect description text (e.g. Ionian Boots of Lucidity summoner spell haste, Malignance-style ultimate haste)",
     "wiki_handling": "No gold value anywhere. Ionian Boots' cost analysis lists only 10 AH + 45 MS."},
    {"stat": "flat armor penetration other than lethality, armor/MR reduction (shred)", "where": "effect text (e.g. Black Cleaver Carve)",
     "wiki_handling": "No gold value."},
    {"stat": "damage procs, burns, shields, heals, damage amplification, damage reduction, crowd control, actives", "where": "effect text",
     "wiki_handling": "No gold value. The Gold_efficiency page: effects 'are only taken into account if they provide stats with a gold value'."},
    {"stat": "health per level / scaling stats, percent bonus stats (e.g. +30% AP)", "where": "effect text",
     "wiki_handling": "Not automatic. Some item pages convert them by hand to flat stats (Rabadon's 30% of its own 130 AP = 39 AP = 780g)."},
]

stat_values_doc = {
    "_meta": {
        "description": "Every stat the League of Legends wiki assigns a gold value to, with the reference item and arithmetic, re-derived from current data.",
        "generated_on": "2026-12-04",
        "live_patch": {"riot_data_dragon": DD_VERSION, "wiki_patch_name": "V26.23 (released 2026-11-18)"},
        "sources": {
            "gold_efficiency_page": WIKI + "Gold_efficiency",
            "gold_efficiency_page_revision": REV["Gold_efficiency"],
            "gold_efficiency_page_parser_cache_time_utc": page["cache_meta"].get("parser_cache_time"),
            "values_module": WIKI + "Module:Gold_value/data",
            "values_module_revision": REV["Module:Gold value/data"],
            "calculator_module": WIKI + "Module:Gold_value",
            "item_data_module": WIKI + "Module:ItemData/data",
            "item_data_module_revision": REV["Module:ItemData/data"],
            "data_dragon": f"https://ddragon.leagueoflegends.com/cdn/{DD_VERSION}/data/en_US/item.json",
        },
        "patch_the_wiki_says_it_reflects": {
            "gold_efficiency_page": "The article text states no patch. Values are injected at render time from Module:Gold value/data via {{#invoke:Gold value|wikivaluedefine}}; item costs/stats via {{cid|...}} from Module:ItemData/data.",
            "values_module_header_comment": "-- Last checked: V14.21  (stale comment; the module itself was last edited 2026-10-23 with edit summary '[[V26.21]]')",
            "item_data_module_last_edit_summary": REV["Module:ItemData/data"]["comment"],
            "conclusion": "Item costs/stats reflect V26.23 (= Data Dragon 16.23.1). The per-stat gold values are HARD-CODED constants last touched for V26.21, not recomputed from item data; all of them still re-derive correctly from 16.23.1 costs except the known hand-rounding cases flagged per stat.",
        },
        "formula": "gold_efficiency% = 100 * gold_value / item_price ; gold_value = sum over item stats of (amount * gold_per_point). Stats without an entry in Module:Gold value/data are skipped.",
        "anchor_rule_quote": "A stat's gold value is derived from the least expensive basic item that provides only that stat",
        "precision_note": "To reproduce wiki numbers exactly use the stored constants below (gold_per_point), not the exact re-derived fractions. Module comment: 'Recurring numbers should be expressed with six decimals (rounded)'.",
        "rederivation_tolerance": "rederived_matches_wiki is true when |exact - wiki| <= 6e-6 (six-decimal storage).",
    },
    "stats": stats_out,
    "not_valued_by_the_wiki": not_valued,
    "alternative_tables_on_other_modules": {
        "Module:OrnnGoldEfficiency": {
            "note": "Separate hard-coded per-stat rates used to distribute 1000g of Masterwork upgrade value; they differ from the gold-efficiency constants.",
            "values": {"ah": 31.25, "ap": 20, "ad": 35, "as": 30, "armor": 20, "mr": 18, "hp": "1/0.375 .. 1/0.36 depending on number of upgradeable stats"},
        }
    },
}
p1 = dump("wiki-stat-gold-values.json", stat_values_doc)

# ---------------------------------------------------------------- 2. per-item table (oracle)
reference_items = {}
for rec in stats_out:
    ri = rec["reference_item"]
    for it in (ri if isinstance(ri, list) else [ri]):
        if it:
            reference_items.setdefault(it, []).append(rec["key"])

ca_raw_path = os.path.join(RAW, "item_pages_api")
handwritten = {}
if os.path.isdir(ca_raw_path):
    tmp_ca = os.path.join(RAW, "_parsed", "item_pages_cost_analysis_params.json")
    subprocess.run([sys.executable, "-I", os.path.join(HERE, "extract_cost_analysis.py"), ca_raw_path, tmp_ca],
                   check=True, capture_output=True)
    handwritten = json.load(open(tmp_ca, encoding="utf-8"))

items_out, repro_fail = [], 0
for r in item_tbl["rows"]:
    name = r[0]["text"]
    cost = float(r[1]["text"])
    eff = float(r[2]["text"].rstrip("%"))
    delta = float(r[2]["titles"][0].rstrip("g"))
    w = wiki_items[name]
    stats = {k: resolve_wiki_stat(wiki_items, name, k) for k in (w.get("stats") or {})}
    total, breakdown, skipped = wiki_gold_value(stats, gold)
    buy = resolve_wiki_field(wiki_items, name, "buy")
    ok = (buy == cost and abs(lua_round2(total - buy) - delta) < 0.0101
          and abs(lua_round2(total / buy * 100) - eff) < 0.0101)
    repro_fail += 0 if ok else 1
    notes = []
    if name in reference_items:
        notes.append("Reference item for: " + ", ".join(reference_items[name]) + ".")
    if skipped:
        notes.append("Stats present but not valued by the table: " + ", ".join(f"{k}={stats[k]}" for k in skipped) + ".")
    if any(isinstance((w.get("stats") or {}).get(k), str) and (w["stats"][k]).startswith("=>") for k in (w.get("stats") or {})):
        notes.append("Some stats are inherited via '=>' from another item in ItemData.")
    if "critdamage" in stats:
        notes.append("Critical strike damage is valued at 0 gold.")
    hw = handwritten.get(name, {})
    if hw.get("goldvalue") or hw.get("goldefficiency"):
        redefines = bool(re.search(r"#vardefine(echo)?:total\|", hw.get("goldvalue", "")))
        notes.append("Item page has a hand-written cost analysis for its passive/active"
                     + (" that REDEFINES the page-level total (so the item page's 'base stats are N% gold efficient' line differs from this table)." if redefines else "."))
    items_out.append({
        "name": name,
        "wiki_item_id": w.get("id"),
        "cost": int(cost) if cost == int(cost) else cost,
        "stat_gold_value": round(cost + delta, 2),
        "gold_delta_vs_cost": delta,
        "efficiency_pct": eff,
        "availability": [s.strip() for s in r[3]["text"].split(",")],
        "wiki_stats": stats,
        "value_breakdown": breakdown,
        "unrounded_stat_gold_value_from_module": round(total, 6),
        "reproduced_exactly_from_wiki_modules": ok,
        "notes": " ".join(notes),
    })

item_doc = {
    "_meta": {
        "description": "The wiki's 'Comparison of all items' efficiency' table (base stats only, no passives/actives). Regression-test oracle.",
        "source_url": WIKI + "Gold_efficiency#All_items_base_efficiency",
        "page_revision_id": page["cache_meta"].get("revision_id"),
        "parser_cache_time_utc": page["cache_meta"].get("parser_cache_time"),
        "reflects": "Module:ItemData/data rev %s (%s, summary %s) x Module:Gold value/data rev %s (%s)" % (
            REV["Module:ItemData/data"]["revid"], REV["Module:ItemData/data"]["timestamp"], REV["Module:ItemData/data"]["comment"],
            REV["Module:Gold value/data"]["revid"], REV["Module:Gold value/data"]["timestamp"]),
        "generated_by": "{{item stat table|baseefficiency}} -> Module:Item stat table, function f.baseefficiency",
        "wiki_columns": item_tbl["header"],
        "column_notes": {
            "Amount": "efficiency % = floor((total / buy * 100) * 100 + 0.5) / 100",
            "hover tooltip on Amount": "gold_delta_vs_cost = floor((total - buy) * 100 + 0.5) / 100, rendered like '+641.67g'",
            "stat_gold_value": "NOT a wiki column. Computed here as cost + tooltip delta (exact to 0.01g); unrounded module value also given.",
            "notes": "The wiki table has NO notes column. The 'notes' field here is our annotation (reference items, unvalued stats, hand-written item-page analyses).",
        },
        "inclusion_rules": [
            "Iterates Module:Do for every item: all keys of ItemData/data except types Minion, Turret, Basic Trinket and champion-specific items (field 'champion').",
            "Skips Arena-only items ('it doesn't make sense to talk about the gold efficiency of stats in arena based on basic items in SR').",
            "Requires buy > 0. Module:ItemData/getter p.buy returns `get(item, 'buy') or 0`, so items without a price (distributed/quest rewards) are skipped; priced items without valued stats appear with 0%.",
            "Items available in Arena AND another mode, ARAM-only and Nexus Blitz-only items ARE included (see availability).",
        ],
        "value_rule": "total = sum(goldData[stat_without_'unique']['val'] * getter[stat](item)) for stats that have an entry in Module:Gold value/data; gp10 and spec have no entry and are ignored; critdamage has val 0.",
        "row_count": len(items_out),
        "rows_reproduced_exactly_from_wiki_modules": len(items_out) - repro_fail,
    },
    "items": items_out,
}
p2 = dump("wiki-item-efficiency.json", item_doc)

# ---------------------------------------------------------------- 2b. recompute from Data Dragon
KNOWN_REASONS = {
    "Doran's Shield": ("stat_hidden_in_passive_text",
                       "Wiki counts 4 flat HP/5s (hp5flat, 36g each = 144g). Data Dragon has no such line in <stats>; it is in the passive text ('Restore 4 Health every 5 seconds') and in the machine stats object as FlatHPRegenMod 0.8/s. Merging FlatHPRegenMod x 5 from the stats object into the description stats reproduces the wiki value exactly (437.33)."),
    "Guardian's Horn": ("stat_hidden_in_passive_text",
                        "Wiki counts 20 flat HP/5s (720g). In Data Dragon it is only in the 'Recovery' passive text and as FlatHPRegenMod 4/s. Merging FlatHPRegenMod x 5 from the stats object reproduces the wiki value exactly (1120). ARAM/Arena item, not on Summoner's Rift."),
    "Redemption": ("wiki_cost_wrong",
                   "Stats agree (value 2250g both ways) but the wiki lists buy = 2250 while Data Dragon 16.1.1 through 16.23.1 lists 2300 (Fiendish Codex 850 + Forbidden Idol 600 + 850 combine). The wiki's own V26.01 patch note reads '... + 850 = 2250', which does not add up (its getter would derive a combine cost of 2250 - 850 - 600 = 800); wiki efficiency 100% vs 97.83% at the real price."),
    "Spectral Cutlass": ("id_maps_to_other_mode_variant",
                         "ItemData id 224004 is the Arena variant in Data Dragon (60 AD, 21 lethality, 2500g). The wiki row describes the ARAM/Nexus Blitz item, Data Dragon id 4004 (50 AD, 15 lethality, 4% MS, 2800g), which recomputes to the wiki value exactly."),
    "World Atlas": ("ddragon_description_empty",
                    "Data Dragon 3865 has an empty description and empty stats object, so nothing can be recomputed. Wiki counts 50% base HP regen (150g) + 25% base mana regen (100g); its 3 gold/10s is not valued."),
    "Veigar's Talisman of Ascension": ("placeholder_wiki_id",
                                       "ItemData uses placeholder id 999999; Data Dragon has it as 663064 (900g, no stats). Matched by name the recomputation agrees (0g, 0%)."),
}

cmp_rows = []
for it in items_out:
    name = it["name"]
    wid = str(it["wiki_item_id"])
    wiki_only_arena = False
    row = {"name": name, "wiki_item_id": it["wiki_item_id"], "wiki_cost": it["cost"],
           "wiki_stat_gold_value": it["stat_gold_value"], "wiki_efficiency_pct": it["efficiency_pct"]}
    entry = dd_items.get(wid)
    alt_id = None
    if entry is None:
        ids = dd_by_name(name, sr_only=False)
        alt_id = ids[0] if ids else None
    row["ddragon_id_by_wiki_id"] = wid if entry is not None else None
    if entry is not None:
        st, unknown = parse_dd_stats_block(entry["description"])
        total, _, _ = wiki_gold_value(st, gold)
        obj_total, _, _ = wiki_gold_value(dd_stats_object(entry["stats"]), gold)
        row.update({
            "ddragon_name": entry["name"], "ddragon_cost": entry["gold"]["total"],
            "ddragon_stats_from_description": st,
            "ddragon_unparsed_stat_lines": unknown,
            "recomputed_stat_gold_value": round(total, 2),
            "recomputed_efficiency_pct": lua_round2(total / entry["gold"]["total"] * 100) if entry["gold"]["total"] else None,
            "value_diff": round(total - it["stat_gold_value"], 2),
            "cost_diff": entry["gold"]["total"] - it["cost"],
            "recomputed_from_machine_stats_object_only": round(obj_total, 2),
        })
        keys = set(st) | set(it["wiki_stats"])
        row["stat_differences"] = {k: {"wiki": it["wiki_stats"].get(k), "ddragon": st.get(k)}
                                   for k in sorted(keys) if it["wiki_stats"].get(k) != st.get(k)
                                   and not (it["wiki_stats"].get(k) == 0 and st.get(k) is None)}
        mismatch = abs(row["value_diff"]) > 1 or row["cost_diff"] != 0
    else:
        row.update({"ddragon_name": None, "ddragon_cost": None, "recomputed_stat_gold_value": None,
                    "value_diff": None, "cost_diff": None, "stat_differences": {}})
        mismatch = True
    row["status"] = "mismatch" if mismatch else "match"
    if mismatch:
        cat, why = KNOWN_REASONS.get(name, ("unclassified", "needs manual review"))
        row["reason_category"], row["likely_reason"] = cat, why
        # try a same-name alternative entry
        alts = [i for i in dd_by_name(name, sr_only=False) if i != wid]
        best = None
        for i in alts:
            st2, _ = parse_dd_stats_block(dd_items[i]["description"])
            t2, _, _ = wiki_gold_value(st2, gold)
            cand = {"ddragon_id": i, "ddragon_cost": dd_items[i]["gold"]["total"], "maps": [m for m, b in dd_items[i]["maps"].items() if b],
                    "recomputed_stat_gold_value": round(t2, 2),
                    "matches_wiki": abs(t2 - it["stat_gold_value"]) <= 1 and dd_items[i]["gold"]["total"] == it["cost"]}
            if cand["matches_wiki"] or best is None:
                best = cand
        if best:
            row["alternative_ddragon_entry_by_name"] = best
    cmp_rows.append(row)

mism = [r for r in cmp_rows if r["status"] == "mismatch"]
obj_only_bad = [r["name"] for r in cmp_rows if r.get("recomputed_from_machine_stats_object_only") is not None
                and abs(r["recomputed_from_machine_stats_object_only"] - r["wiki_stat_gold_value"]) > 1]
cosmetic = [{"name": r["name"], "stat_differences": r["stat_differences"]} for r in cmp_rows
            if r["status"] == "match" and r["stat_differences"]]
cmp_doc = {
    "_meta": {
        "description": "Independent recomputation of each wiki-table item's raw-stat gold value from Data Dragon, using the wiki's stat gold values.",
        "ddragon_version": DD_VERSION,
        "method": [
            "Join: wiki ItemData 'id' -> Data Dragon item key.",
            "Stats: parsed from the <stats>...</stats> block of the Data Dragon description (the machine 'stats' object omits ability haste, lethality, penetration, base-regen %, heal/shield power, omnivamp, tenacity).",
            "Value: sum(amount * wiki gold_per_point) with the stored wiki constants; gp10 not valued; critdamage = 0.",
            "Mismatch: |recomputed - wiki| > 1 gold, OR item cost differs, OR no Data Dragon entry for the wiki id.",
        ],
        "items_compared": len(cmp_rows),
        "matches": len(cmp_rows) - len(mism),
        "mismatches": len(mism),
        "mismatch_names": [r["name"] for r in mism],
        "mismatch_reason_counts": {c: sum(1 for r in mism if r["reason_category"] == c) for c in sorted({r["reason_category"] for r in mism})},
        "max_abs_value_diff_among_matches": max(abs(r["value_diff"]) for r in cmp_rows if r["status"] == "match"),
        "side_finding_machine_stats_object": {
            "note": "If one used ONLY Data Dragon's machine-readable 'stats' object (no description parsing), this many of the items would be off by more than 1 gold.",
            "count": len(obj_only_bad),
        },
        "matched_items_with_non_valued_stat_differences": cosmetic,
    },
    "items": cmp_rows,
}
p3 = dump("wiki-vs-recomputed.json", cmp_doc)

# ---------------------------------------------------------------- 3. ItemData as JSON
def flatten_wikitext(s):
    """Best-effort plain text for an effect description. Purely textual; no evaluation."""
    if not isinstance(s, str):
        return s
    s = re.sub(r"<!--.*?-->", "", s, flags=re.S)
    s = re.sub(r"\[\[(?:[^\]|]*\|)?([^\]]*)\]\]", r"\1", s)

    def repl(m):
        parts = m.group(1).split("|")
        name = parts[0].strip().lower()
        pos = [p for p in parts[1:] if not re.match(r"^\s*[A-Za-z_ ]+\s*=", p)]
        a = [p.strip() for p in pos]
        if name in ("as", "fd", "g", "ii", "ci", "si", "ri", "ui", "bi", "aug", "sti", "stil", "nie", "sbc", "tt", "ais", "iis"):
            return a[0] if a else ""
        if name == "tip":
            return a[-1] if a else ""
        if name in ("ai", "cai"):
            return (a[1] + "'s " + a[0]) if len(a) > 1 else (a[0] if a else "")
        if name == "rd":
            return f"{a[0]} (melee) / {a[1]} (ranged)" if len(a) > 1 else (a[0] if a else "")
        if name == "adaptive":
            return f"{a[0]} adaptive force" if a else "adaptive force"
        if name == "pp":
            return "[scaling: " + " | ".join(parts[1:]) + "]"
        if name in ("ap", "ft"):
            return "[" + name + ": " + " | ".join(parts[1:]) + "]"
        return "[" + " | ".join(parts) + "]"

    for _ in range(12):
        new = re.sub(r"\{\{([^{}]*)\}\}", repl, s)
        if new == s:
            break
        s = new
    s = s.replace("'''", "").replace("''", "")
    return re.sub(r"\s+", " ", s).strip()


derived = {}
n_eff = n_cd = n_named = n_tpl = 0
for name, it in wiki_items.items():
    eff = it.get("effects")
    if not isinstance(eff, dict):
        continue
    out = []
    for slot, e in eff.items():
        if isinstance(e, str):
            e = {"description": e}
        desc = " ".join(str(e[k]) for k in ("description", "description2", "description3", "description4", "description5") if e.get(k))
        plain = flatten_wikitext(desc)
        n_eff += 1
        n_cd += 1 if e.get("cd") else 0
        n_named += 1 if e.get("name") else 0
        n_tpl += 1 if "{{" in desc else 0
        out.append({"slot": slot, "kind": re.sub(r"\d+$", "", slot), "name": e.get("name"), "unique": e.get("unique"),
                    "cooldown": e.get("cd"), "recharge": e.get("recharge"), "charges": e.get("charges"), "range": e.get("range"),
                    "description_plain_best_effort": plain,
                    "numbers_in_text": re.findall(r"(?<![A-Za-z])\d+(?:\.\d+)?%?", plain)})
    derived[name] = out

itemdata_doc = {
    "_meta": {
        "description": "Module:ItemData/data converted from Lua to JSON with a non-executing literal parser (scripts/recon-wiki/lua_table_parser.py).",
        "source": WIKI + "Module:ItemData/data?action=raw",
        "source_revision": REV["Module:ItemData/data"],
        "companion_modules": {"removed_items": WIKI + "Module:ItemData/data/removed", "accessors": WIKI + "Module:ItemData/getter", "page_generator": WIKI + "Module:ItemData"},
        "item_count": len(wiki_items),
        "conventions": {
            "'=>Other Item' string values": "inherit that field from the named item (resolved by Module:ItemData/getter).",
            "stats keys": "ad ah ap armor armpen as crit critdamage gp10 hp hp5 hp5flat hsp lethality lifesteal mana mp5 mpen mpenflat mr ms msflat omnivamp tenacity spec (free text)",
            "effects keys": "pass, pass2..pass4 (passives), act (active), consume; each {name, unique, description, description2.., cd, recharge, charges, range}. cd/range/charges are STRINGS and may contain wikitext or level scalings.",
            "modes": "'classic sr 5v5', 'aram', 'nb' (Nexus Blitz), 'ar' (Arena)",
        },
        "effect_field_statistics": {"effects_total": n_eff, "with_name": n_named, "with_cd_field": n_cd, "description_contains_templates": n_tpl},
        "derived_effects_note": "derived_effects[item] is OUR best-effort flattening of the wikitext (templates stripped by simple textual rules inferred from usage). It is lossy: level scalings ({{pp}}) and inline expressions ({{ap}}) are left bracketed, and numbers_in_text is an unlabelled list.",
    },
    "items": wiki_items,
    "derived_effects": derived,
}
p4 = dump("wiki-itemdata.json", itemdata_doc)

print("stats valued:", len(stats_out), "| not re-derivable exactly:",
      [(s["key"], s["rederived_minus_wiki"]) for s in stats_out if s.get("rederived_matches_wiki") is False])
print("item table rows:", len(items_out), "reproduced from wiki modules:", len(items_out) - repro_fail)
print("ddragon comparison: matches", len(cmp_rows) - len(mism), "mismatches", len(mism), [r["name"] for r in mism])
print("machine-stats-object-only would be wrong for", len(obj_only_bad), "items")
print("itemdata items:", len(wiki_items), "effects:", n_eff, "with cd:", n_cd)
for p in (p1, p2, p3, p4):
    print("wrote", p)
