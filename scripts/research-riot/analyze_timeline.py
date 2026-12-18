#!/usr/bin/env python3
"""Survey Match-V5 timelines for item-relevant structure.

Usage:
  python3 -I analyze_timeline.py <file> [<file> ...]
Each file is either a JSONL with {"match":..., "timeline":...} per line (pocketcookies HF
dataset layout), or a single timeline JSON ({"metadata":..., "info":{"frames":...}}).

Reports: frameInterval, championStats / damageStats keys, event type counts, keys of each
event type, and for CHAMPION_KILL damage breakdowns: the set of `type` values, how often
`spellName`/`name` look like items, and example entries per `type`.
"""
import collections
import json
import sys


def iter_timelines(path):
    with open(path, encoding="utf-8") as fh:
        head = fh.read(1)
        fh.seek(0)
        if head == "{" and path.endswith(".json"):
            d = json.load(fh)
            yield d.get("timeline", d)
            return
        for line in fh:
            line = line.strip()
            if not line:
                continue
            try:
                d = json.loads(line)
            except json.JSONDecodeError:
                continue  # truncated last line of a partial download
            yield d.get("timeline", d)


def main():
    intervals = collections.Counter()
    cs_keys, ds_keys, pf_keys = set(), set(), set()
    ev_types = collections.Counter()
    ev_keys = collections.defaultdict(set)
    dmg_types = collections.Counter()
    dmg_keys = set()
    examples = collections.defaultdict(list)
    spellnames = collections.Counter()
    names_by_type = collections.defaultdict(collections.Counter)
    slot_by_type = collections.defaultdict(collections.Counter)
    n = 0
    for path in sys.argv[1:]:
        for t in iter_timelines(path):
            n += 1
            info = t["info"]
            intervals[info.get("frameInterval")] += 1
            for fr in info["frames"]:
                for pf in (fr.get("participantFrames") or {}).values():
                    pf_keys.update(pf)
                    cs_keys.update(pf.get("championStats", {}))
                    ds_keys.update(pf.get("damageStats", {}))
                for ev in fr["events"]:
                    ty = ev["type"]
                    ev_types[ty] += 1
                    ev_keys[ty].update(ev)
                    for fld in ("victimDamageDealt", "victimDamageReceived"):
                        for e in ev.get(fld, []):
                            dmg_keys.update(e)
                            et = e.get("type")
                            dmg_types[(fld, et)] += 1
                            spellnames[e.get("spellName")] += 1
                            names_by_type[et][e.get("spellName")] += 1
                            slot_by_type[et][e.get("spellSlot")] += 1
                            if len(examples[(fld, et)]) < 3:
                                examples[(fld, et)].append(e)
    print(f"timelines: {n}")
    print("frameInterval:", dict(intervals))
    print("participantFrame keys:", sorted(pf_keys))
    print("championStats keys:", sorted(cs_keys))
    print("damageStats keys:", sorted(ds_keys))
    print("\nevent types:")
    for ty, c in ev_types.most_common():
        print(f"  {ty:28s} {c:7d}  keys={sorted(ev_keys[ty])}")
    print("\ndamage-breakdown entry keys:", sorted(dmg_keys))
    print("damage-breakdown (field,type) counts:", dict(dmg_types))
    print("\nspellSlot distribution by type:")
    for et, c in slot_by_type.items():
        print(f"  {et}: {dict(c.most_common(12))}")
    print("\nmost common spellName per type (top 40):")
    for et, c in names_by_type.items():
        print(f"  [{et}] {c.most_common(40)}")
    print("\nexamples:")
    for k, v in examples.items():
        for e in v:
            print(f"  {k}: {json.dumps(e)}")


if __name__ == "__main__":
    main()
