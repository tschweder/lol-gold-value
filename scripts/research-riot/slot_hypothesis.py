#!/usr/bin/env python3
"""Test hypotheses about CHAMPION_KILL damage-breakdown entries.

H1: spellSlot 6..12 means "item in inventory slot (spellSlot-6)" (item0..item6).
    Checked on kills in the last 120 s of each game against end-of-game item{n}: for entries
    whose spellName names an item id ('3152active'), does item{spellSlot-6} equal that id?
H2: entries with spellName '' and spellSlot 6..12 are passive item procs; we list which
    end-of-game item sits in that slot (late kills only) to see what items they map to.
    RESULT (2,771 games, 16.1-16.16): REJECTED. Nameless entries only ever use spellSlot 7 among
    6..12 (never 6 or 8-12), so slot 7 on a nameless entry is some other code, not "inventory
    slot 1". The H2 table maps them onto items like Zhonya's Hourglass that deal no damage.
H3: 'burning' entries only appear after the source's team killed an Elder Dragon.

Usage: python3 -I slot_hypothesis.py <jsonl-with-match+timeline> <ddragon item.json>
"""
import collections
import json
import re
import sys


def main():
    names = {int(k): v["name"] for k, v in json.load(open(sys.argv[2]))["data"].items() if k.isdigit()}
    h1 = collections.Counter()
    h1_bad = []
    h2 = collections.Counter()
    h2_dmg = collections.defaultdict(lambda: [0, 0, 0])
    h3 = collections.Counter()
    for line in open(sys.argv[1], encoding="utf-8"):
        try:
            d = json.loads(line)
        except json.JSONDecodeError:
            continue
        info = d["match"]["info"]
        parts = {p["participantId"]: p for p in info["participants"]}
        end_ms = info["gameDuration"] * 1000
        elder_time = {}  # teamId -> first elder kill timestamp
        for fr in d["timeline"]["info"]["frames"]:
            for ev in fr["events"]:
                if ev["type"] == "ELITE_MONSTER_KILL" and ev.get("monsterSubType") == "ELDER_DRAGON":
                    elder_time.setdefault(ev.get("killerTeamId"), ev["timestamp"])
        for fr in d["timeline"]["info"]["frames"]:
            for ev in fr["events"]:
                if ev["type"] != "CHAMPION_KILL":
                    continue
                late = ev["timestamp"] >= end_ms - 120000
                for fld in ("victimDamageDealt", "victimDamageReceived"):
                    for e in ev.get(fld, []):
                        if e.get("type") != "OTHER":
                            continue
                        # Owner of the damaging spell: in victimDamageDealt the victim dealt it
                        # (entry.participantId is the *target*); in victimDamageReceived the
                        # entry.participantId is the *source*. Verified empirically, see riot-api.md.
                        src = parts.get(ev["victimId"]) if fld == "victimDamageDealt" else parts.get(e.get("participantId"))
                        if not src:
                            continue
                        sn, slot = e.get("spellName", ""), e.get("spellSlot")
                        if sn == "burning":
                            et = elder_time.get(src["teamId"])
                            h3["after_elder" if et is not None and ev["timestamp"] >= et else "no_elder_before"] += 1
                        if not (isinstance(slot, int) and 6 <= slot <= 12) or not late:
                            continue
                        inv = src.get(f"item{slot - 6}")
                        m = re.match(r"^(\d{4,6})", sn)
                        if m:
                            ok = inv == int(m.group(1))
                            h1["match" if ok else "mismatch"] += 1
                            if not ok and len(h1_bad) < 5:
                                h1_bad.append((sn, slot, inv, [src.get(f"item{i}") for i in range(7)]))
                        elif sn == "":
                            key = names.get(inv, inv)
                            h2[key] += 1
                            t = h2_dmg[key]
                            t[0] += e.get("physicalDamage", 0)
                            t[1] += e.get("magicDamage", 0)
                            t[2] += e.get("trueDamage", 0)
    print("H1 (named item entries, late kills): ", dict(h1))
    for b in h1_bad:
        print("   mismatch example:", b)
    print("\nH2 empty-name entries in item slots, late kills -> end-of-game item in that slot:")
    for k, c in h2.most_common(40):
        print(f"   {str(k):32s} {c:4d}  phys/magic/true={h2_dmg[k]}")
    print("\nH3 'burning' vs Elder Dragon:", dict(h3))


if __name__ == "__main__":
    main()
