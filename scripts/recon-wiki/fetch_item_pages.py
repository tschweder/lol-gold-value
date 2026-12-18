"""Fetch raw wikitext for every item in the wiki's base-efficiency table via the MediaWiki API.

usage: python3 -I fetch_item_pages.py <ge_tables.json> <out_dir>

Writes one JSON per batch (raw API response) into out_dir. Downloads are data only.
"""
import json
import os
import sys
import time
import subprocess
import urllib.parse

API = "https://wiki.leagueoflegends.com/en-us/api.php"
UA = "Mozilla/5.0"  # the wiki 403s urllib; curl with this UA works


def main():
    tables = json.load(open(sys.argv[1], encoding="utf-8"))["tables"]
    out_dir = sys.argv[2]
    os.makedirs(out_dir, exist_ok=True)
    big = [t for t in tables if t["header"] and t["header"][:3] == ["Item", "Cost", "Amount"]][0]
    names = [r[0]["text"] for r in big["rows"]]
    for i in range(0, len(names), 40):
        batch = names[i:i + 40]
        q = urllib.parse.urlencode({
            "action": "query", "prop": "revisions", "rvprop": "ids|timestamp|content", "rvslots": "main",
            "titles": "|".join(batch), "format": "json", "formatversion": "2", "redirects": "1",
        })
        body = subprocess.run(["curl", "-sS", "--fail", "-A", UA, API + "?" + q],
                              check=True, capture_output=True, timeout=120).stdout
        path = os.path.join(out_dir, f"item_pages_batch_{i // 40:02d}.json")
        with open(path, "wb") as f:
            f.write(body)
        d = json.loads(body)
        pages = d["query"]["pages"]
        print(path, len(batch), "requested", len(pages), "returned",
              sum(1 for p in pages if p.get("missing")), "missing", "continue" in d)
        time.sleep(1.0)


if __name__ == "__main__":
    main()
