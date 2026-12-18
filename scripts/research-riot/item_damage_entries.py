#!/usr/bin/env python3
"""Find item-sourced entries in CHAMPION_KILL damage breakdowns.

Usage: python3 -I item_damage_entries.py <jsonl-with-match+timeline> [item.json from Data Dragon]

For every victimDamageDealt/victimDamageReceived entry, classifies spellName:
  - 'numeric'  : starts with a 4-6 digit item id (e.g. '3152active', '3513_active')
  - 'item'     : contains 'item' (e.g. 'itemknightsvow')
  - 'empty'    : spellName == ''
  - 'other'    : anything else (champion spells, basic attacks, summoners, generic names)
Prints counts by class and spellSlot, the full list of numeric/item/generic names, and for
the generic names (e.g. 'burning') which end-of-game items the source participant owned,
to help infer what item they belong to.
"""
import collections
import json
import re
import sys


def main():
    path = sys.argv[1]
    names = {}
    if len(sys.argv) > 2:
        dd = json.load(open(sys.argv[2]))["data"]
        names = {int(k): v["name"] for k, v in dd.items() if k.isdigit()}
    cls_slot = collections.defaultdict(collections.Counter)
    by_name = collections.Counter()
    name_slots = collections.defaultdict(collections.Counter)
    name_dtype = collections.defaultdict(lambda: [0, 0, 0])
    empty_examples = []
    generic_owner_items = collections.defaultdict(collections.Counter)
    example_by_name = {}
    games = 0
    for line in open(path, encoding="utf-8"):
        try:
            d = json.loads(line)
        except json.JSONDecodeError:
            continue
        games += 1
        parts = {p["participantId"]: p for p in d["match"]["info"]["participants"]}
        for fr in d["timeline"]["info"]["frames"]:
            for ev in fr["events"]:
                if ev["type"] != "CHAMPION_KILL":
                    continue
                for fld in ("victimDamageDealt", "victimDamageReceived"):
                    for e in ev.get(fld, []):
                        sn = e.get("spellName", "")
                        if re.match(r"^\d{4,6}", sn):
                            c = "numeric"
                        elif "item" in sn:
                            c = "item"
                        elif sn == "":
                            c = "empty"
                        else:
                            c = "other"
                        cls_slot[c][e.get("spellSlot")] += 1
                        if c in ("numeric", "item") or sn in ("burning",) or c == "empty":
                            by_name[sn] += 1
                            name_slots[sn][e.get("spellSlot")] += 1
                            t = name_dtype[sn]
                            t[0] += e.get("physicalDamage", 0)
                            t[1] += e.get("magicDamage", 0)
                            t[2] += e.get("trueDamage", 0)
                            example_by_name.setdefault(sn, (fld, ev["timestamp"], e))
                        if c == "empty" and len(empty_examples) < 6 and e.get("type") == "OTHER":
                            empty_examples.append((fld, e))
                        if sn == "burning" and e.get("type") == "OTHER":
                            src = parts.get(e.get("participantId"))
                            if src:
                                for i in range(7):
                                    it = src.get(f"item{i}")
                                    if it:
                                        generic_owner_items[sn][it] += 1
    print(f"games: {games}")
    for c, s in cls_slot.items():
        print(f"class {c}: total={sum(s.values())} slots={dict(s.most_common(15))}")
    print("\nitem-like / generic / empty spellNames (count, slots, summed phys/magic/true):")
    for sn, c in by_name.most_common():
        m = re.match(r"^(\d{4,6})", sn)
        label = names.get(int(m.group(1)), "?") if (m and names) else ""
        print(f"  {sn!r:28s} {c:5d} {label:28s} slots={dict(name_slots[sn])} dmg={name_dtype[sn]}")
    print("\nexample entry per item-like name:")
    for sn, (fld, ts, e) in example_by_name.items():
        if sn:
            print(f"  t={ts} {fld}: {json.dumps(e)}")
    print("\nexamples with empty spellName (type OTHER):")
    for fld, e in empty_examples:
        print(f"  {fld}: {json.dumps(e)}")
    print("\nend-of-game items owned by sources of 'burning' entries (top 15):")
    for sn, c in generic_owner_items.items():
        print(f"  {sn}: {[(names.get(i, i), n) for i, n in c.most_common(15)]}")


if __name__ == "__main__":
    main()
