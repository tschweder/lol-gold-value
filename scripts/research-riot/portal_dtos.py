#!/usr/bin/env python3
"""Extract DTO field tables from a developer.riotgames.com /api-details/<api> response.

The portal endpoint returns JSON {"html": "..."}; each DTO is an <h5> heading followed by a
table of Name | Data Type | Description. Prints "DTO.field<TAB>type<TAB>description".

Usage: python3 -I portal_dtos.py <api-details file> [--compare openapi.json prefix]
With --compare, also prints fields present in riotapi-schema but absent from the official page
(i.e. "observed only" additions) and vice versa.
"""
import html.parser
import json
import re
import sys


class T(html.parser.HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.dto = None
        self.in_h = False
        self.rows = []  # (dto, [cells])
        self.row = None
        self.cell = None
        self.hbuf = ""

    def handle_starttag(self, tag, attrs):
        if tag in ("h5", "h4"):
            self.in_h = True
            self.hbuf = ""
        elif tag == "tr":
            self.row = []
        elif tag in ("td", "th") and self.row is not None:
            self.cell = ""

    def handle_endtag(self, tag):
        if tag in ("h5", "h4") and self.in_h:
            self.in_h = False
            h = self.hbuf.strip()
            if tag == "h5":
                self.dto = h.split()[0] if h else None
            elif h.startswith("Response Errors") or h.startswith("Path Parameters") or h.startswith("Query"):
                self.dto = None
        elif tag in ("td", "th") and self.cell is not None and self.row is not None:
            self.row.append(re.sub(r"\s+", " ", self.cell).strip())
            self.cell = None
        elif tag == "tr" and self.row is not None:
            if self.dto and len(self.row) >= 2 and self.row[0] != "Name":
                self.rows.append((self.dto, self.row))
            self.row = None

    def handle_data(self, data):
        if self.in_h:
            self.hbuf += data
        if self.cell is not None:
            self.cell += data


def main():
    raw = open(sys.argv[1], encoding="utf-8").read()
    try:
        raw = json.loads(raw)["html"]
    except Exception:
        pass
    t = T()
    t.feed(raw)
    seen = {}
    for dto, row in t.rows:
        key = (dto, row[0])
        if key in seen:
            continue
        seen[key] = row
        print(f"{dto}.{row[0]}\t{row[1]}\t{row[2] if len(row) > 2 else ''}")
    if "--compare" in sys.argv:
        i = sys.argv.index("--compare")
        spec = json.load(open(sys.argv[i + 1]))
        prefix = sys.argv[i + 2]
        schemas = spec["components"]["schemas"]
        official = {}
        for (dto, f) in seen:
            official.setdefault(dto, set()).add(f)
        print("\n### In riotapi-schema but NOT on the official page (observed-only):")
        for name, s in sorted(schemas.items()):
            if not name.startswith(prefix):
                continue
            short = name[len(prefix):]
            props = set(s.get("properties", {}))
            if short not in official:
                print(f"  whole DTO {short}: {sorted(props)}")
                continue
            extra = sorted(props - official[short])
            if extra:
                print(f"  {short}: {extra}")
        print("\n### On the official page but NOT in riotapi-schema:")
        for dto, fields in sorted(official.items()):
            s = schemas.get(prefix + dto)
            if not s:
                print(f"  whole DTO {dto}")
                continue
            missing = sorted(fields - set(s.get("properties", {})))
            if missing:
                print(f"  {dto}: {missing}")


if __name__ == "__main__":
    main()
