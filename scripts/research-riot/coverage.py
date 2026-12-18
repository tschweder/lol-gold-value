#!/usr/bin/env python3
"""How much of a player's damage to champions is visible in CHAMPION_KILL breakdowns?

For each participant: sum of physical+magic+true over victimDamageReceived entries whose
source (entry.participantId, type OTHER) is that participant, versus the match-detail
totalDamageDealtToChampions. Also: share of that captured damage whose entry is
identifiable as an item (spellName with an item id or 'item' prefix, or spellSlot 6..12).
Also checks whether a breakdown list ever repeats the same (participantId, spellName).

Usage: python3 -I coverage.py <jsonl-with-match+timeline>
"""
import json
import re
import statistics
import sys


def main():
    ratios, item_named, item_slot = [], [], []
    dup_lists = total_lists = 0
    for line in open(sys.argv[1], encoding="utf-8"):
        try:
            d = json.loads(line)
        except json.JSONDecodeError:
            continue
        parts = {p["participantId"]: p for p in d["match"]["info"]["participants"]}
        cap = {pid: 0 for pid in parts}
        named = {pid: 0 for pid in parts}
        slotted = {pid: 0 for pid in parts}
        for fr in d["timeline"]["info"]["frames"]:
            for ev in fr["events"]:
                if ev["type"] != "CHAMPION_KILL":
                    continue
                lst = ev.get("victimDamageReceived", [])
                total_lists += 1
                keys = [(e.get("participantId"), e.get("spellName"), e.get("spellSlot")) for e in lst]
                if len(keys) != len(set(keys)):
                    dup_lists += 1
                for e in lst:
                    pid = e.get("participantId")
                    if e.get("type") != "OTHER" or pid not in cap:
                        continue
                    dmg = e.get("physicalDamage", 0) + e.get("magicDamage", 0) + e.get("trueDamage", 0)
                    cap[pid] += dmg
                    sn, slot = e.get("spellName", ""), e.get("spellSlot")
                    if re.match(r"^\d{4,6}", sn) or sn.startswith("item"):
                        named[pid] += dmg
                    if isinstance(slot, int) and 6 <= slot <= 12:
                        slotted[pid] += dmg
        for pid, p in parts.items():
            tot = p.get("totalDamageDealtToChampions", 0)
            if tot > 0 and cap[pid] > 0:
                ratios.append(cap[pid] / tot)
                item_named.append(named[pid] / cap[pid])
                item_slot.append(slotted[pid] / cap[pid])
    q = lambda xs: (round(statistics.median(xs), 3), round(statistics.mean(xs), 3)) if xs else None
    print(f"participants: {len(ratios)}")
    print("captured / totalDamageDealtToChampions  (median, mean):", q(ratios))
    print("share of captured damage with item-named spellName (median, mean):", q(item_named))
    print("share of captured damage in spellSlot 6..12 (median, mean):", q(item_slot))
    print(f"kill breakdown lists with a repeated (participantId, spellName, spellSlot): {dup_lists}/{total_lists}")


if __name__ == "__main__":
    main()
