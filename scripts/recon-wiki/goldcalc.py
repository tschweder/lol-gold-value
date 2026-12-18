"""Shared helpers: wiki gold-value arithmetic and Data Dragon stat extraction.

Nothing here executes downloaded content; inputs are parsed as JSON / text only.
"""
from __future__ import annotations

import math
import re

# Data Dragon <stats> label -> wiki stat key. (label, is_percent) -> key
DD_LABELS = {
    ("Attack Damage", False): "ad",
    ("Ability Power", False): "ap",
    ("Ability Haste", False): "ah",
    ("Armor", False): "armor",
    ("Magic Resist", False): "mr",
    ("Health", False): "hp",
    ("Mana", False): "mana",
    ("Base Health Regen", True): "hp5",
    ("Base Mana Regen", True): "mp5",
    ("Attack Speed", True): "as",
    ("Critical Strike Chance", True): "crit",
    ("Critical Strike Damage", True): "critdamage",
    ("Move Speed", True): "ms",
    ("Move Speed", False): "msflat",
    ("Life Steal", True): "lifesteal",
    ("Omnivamp", True): "omnivamp",
    ("Lethality", False): "lethality",
    ("Armor Penetration", True): "armpen",
    ("Magic Penetration", True): "mpen",
    ("Magic Penetration", False): "mpenflat",
    ("Heal and Shield Power", True): "hsp",
    ("Tenacity", True): "tenacity",
    ("Gold Per 10 Seconds", False): "gp10",
    ("Health Regen per 5 seconds", False): "hp5flat",
    ("Mana Regen per 5 seconds", False): "mp5flat",
}

# Data Dragon machine `stats` object key -> (wiki key, multiplier)
DD_STATS_OBJ = {
    "FlatPhysicalDamageMod": ("ad", 1),
    "FlatMagicDamageMod": ("ap", 1),
    "FlatArmorMod": ("armor", 1),
    "FlatSpellBlockMod": ("mr", 1),
    "FlatHPPoolMod": ("hp", 1),
    "FlatMPPoolMod": ("mana", 1),
    "PercentAttackSpeedMod": ("as", 100),
    "FlatCritChanceMod": ("crit", 100),
    "PercentMovementSpeedMod": ("ms", 100),
    "FlatMovementSpeedMod": ("msflat", 1),
    "PercentLifeStealMod": ("lifesteal", 100),
    "FlatHPRegenMod": ("hp5flat", 5),  # DD stores per-second regen
}


def lua_round2(x: float) -> float:
    """floor(x*100+0.5)/100, as used by Module:Item stat table / Module:Gold value."""
    return math.floor(x * 100 + 0.5) / 100


def parse_dd_stats_block(description: str):
    """Parse the <stats>...</stats> block of a Data Dragon item description.

    Returns (stats: dict key->number, unknown: list of raw lines not mapped).
    """
    m = re.search(r"<stats>(.*?)</stats>", description, flags=re.S)
    stats, unknown = {}, []
    if not m:
        return stats, unknown
    for part in re.split(r"<br\s*/?>", m.group(1)):
        if not part.strip():
            continue
        mm = re.match(r"\s*<attention>\s*([-+]?[\d.]+)\s*(%?)\s*</attention>\s*(.*?)\s*$", part, flags=re.S)
        if not mm:
            unknown.append(part.strip())
            continue
        val = float(mm.group(1))
        pct = mm.group(2) == "%"
        label = re.sub(r"<[^>]+>", "", mm.group(3)).strip()
        key = DD_LABELS.get((label, pct))
        if key is None:
            unknown.append(part.strip())
            continue
        stats[key] = stats.get(key, 0) + val
    return stats, unknown


def dd_stats_object(stats_obj: dict):
    out = {}
    for k, v in stats_obj.items():
        if k in DD_STATS_OBJ and v:
            key, mul = DD_STATS_OBJ[k]
            out[key] = round(v * mul, 6)
    return out


def resolve_wiki_stat(items: dict, name: str, stat: str, _depth=0):
    """Follow the wiki's '=>Other Item' indirection for a stat value."""
    v = (items.get(name, {}).get("stats") or {}).get(stat)
    if isinstance(v, str) and v.startswith("=>") and _depth < 5:
        return resolve_wiki_stat(items, v[2:], stat, _depth + 1)
    return v


def resolve_wiki_field(items: dict, name: str, field: str, _depth=0):
    v = items.get(name, {}).get(field)
    if isinstance(v, str) and v.startswith("=>") and _depth < 5:
        return resolve_wiki_field(items, v[2:], field, _depth + 1)
    return v


def wiki_gold_value(stats: dict, gold: dict):
    """Replicates f.baseefficiency: sum over stats that have an entry in Gold value/data.

    `stats` values must already be numeric. Returns (total, breakdown, skipped_keys).
    """
    total, breakdown, skipped = 0.0, {}, []
    for k, v in stats.items():
        base = k.replace("unique", "")
        if base in gold and isinstance(v, (int, float)):
            g = gold[base]["val"] * v
            breakdown[k] = round(g, 4)
            total += g
        else:
            skipped.append(k)
    return total, breakdown, skipped
