#!/usr/bin/env python3
"""Extract match-detail + timeline pairs from public JSONL dumps into fixture files.

Usage:
  python3 -I extract_fixtures.py <in.jsonl> <out_dir> <matchId> [<matchId> ...]

Supports both layouts seen in public Hugging Face datasets:
  - pocketcookies/leagueoflegends : {"match": MatchDto, "timeline": TimelineDto, "stratum": ...}
  - tryascentgg/lol-matches-15.2  : {"matchId", "platform", ..., "match": MatchDto, "timeline": TimelineDto}
Writes <out_dir>/<matchId>.match.json and <matchId>.timeline.json (the Riot DTOs exactly as
found, re-serialised with 1-space indent), and prints a summary line per match.
"""
import json
import os
import sys


def main():
    src, out = sys.argv[1], sys.argv[2]
    wanted = set(sys.argv[3:])
    os.makedirs(out, exist_ok=True)
    for line in open(src, encoding="utf-8"):
        if not wanted:
            break
        try:
            d = json.loads(line)
        except json.JSONDecodeError:
            continue
        m, t = d.get("match"), d.get("timeline")
        if not m or not t:
            continue
        mid = m["metadata"]["matchId"]
        if mid not in wanted:
            continue
        assert t["metadata"]["matchId"] == mid, "timeline/match id mismatch"
        wanted.discard(mid)
        for kind, obj in (("match", m), ("timeline", t)):
            with open(os.path.join(out, f"{mid}.{kind}.json"), "w", encoding="utf-8") as fh:
                json.dump(obj, fh, indent=1, ensure_ascii=False)
                fh.write("\n")
        i = m["info"]
        print(mid, i["gameVersion"], "queue", i["queueId"], "map", i["mapId"], "duration_s", i["gameDuration"],
              "frames", len(t["info"]["frames"]), "frameInterval", t["info"]["frameInterval"])
    if wanted:
        print("NOT FOUND:", sorted(wanted), file=sys.stderr)
        sys.exit(1)


if __name__ == "__main__":
    main()
