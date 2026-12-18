"""Extract the hand-written |goldvalue= / |goldefficiency= parameters of {{Item info}} from item pages.

usage: python3 -I extract_cost_analysis.py <item_pages_api_dir> <out.json>

Brace-aware splitting of the top-level template parameters; nothing is evaluated.
"""
import glob
import json
import os
import re
import sys


def split_top_level_params(body):
    """body = text inside {{Item info ... }} ; returns list of raw 'k = v' param strings."""
    parts, depth_c, depth_s, cur = [], 0, 0, []
    i = 0
    while i < len(body):
        two = body[i:i + 2]
        if two == "{{":
            depth_c += 1; cur.append(two); i += 2; continue
        if two == "}}":
            depth_c -= 1; cur.append(two); i += 2; continue
        if two == "[[":
            depth_s += 1; cur.append(two); i += 2; continue
        if two == "]]":
            depth_s -= 1; cur.append(two); i += 2; continue
        ch = body[i]
        if ch == "|" and depth_c == 0 and depth_s == 0:
            parts.append("".join(cur)); cur = []
        else:
            cur.append(ch)
        i += 1
    parts.append("".join(cur))
    return parts


def find_item_info(text):
    m = re.search(r"\{\{\s*[Ii]tem[ _]info", text)
    if not m:
        return None
    i = m.start()
    depth = 0
    j = i
    while j < len(text):
        if text.startswith("{{", j):
            depth += 1; j += 2; continue
        if text.startswith("}}", j):
            depth -= 1; j += 2
            if depth == 0:
                return text[i + 2:j - 2]
            continue
        j += 1
    return text[i + 2:]


def main():
    out = {}
    for path in sorted(glob.glob(os.path.join(sys.argv[1], "item_pages_batch_*.json"))):
        d = json.load(open(path, encoding="utf-8"))
        for p in d["query"]["pages"]:
            title = p["title"]
            rev = p["revisions"][0]
            text = rev["slots"]["main"]["content"]
            body = find_item_info(text)
            rec = {"revid": rev["revid"], "timestamp": rev["timestamp"], "has_item_info": body is not None}
            if body is not None:
                params = {}
                for raw in split_top_level_params(body)[1:]:
                    if "=" in raw:
                        k, v = raw.split("=", 1)
                        params[k.strip()] = v.strip()
                for k in ("goldvalue", "goldefficiency", "goldvalue2", "goldefficiency2", "mgv",
                          "automaticgv", "automaticge", "strategy"):
                    if params.get(k):
                        rec[k] = params[k]
            out[title] = rec
    json.dump(out, open(sys.argv[2], "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    n_gv = sum(1 for r in out.values() if r.get("goldvalue"))
    n_ge = sum(1 for r in out.values() if r.get("goldefficiency"))
    print(len(out), "pages;", n_gv, "with goldvalue;", n_ge, "with goldefficiency;",
          sum(1 for r in out.values() if not r["has_item_info"]), "without Item info")


if __name__ == "__main__":
    main()
