"""Parse the rendered Gold_efficiency wiki page into plain tables.

usage: python3 -I parse_gold_efficiency_html.py <gold_efficiency.html> <out.json>

Output: {"tables": [ {"header": [...], "rows": [[cell, ...], ...]} ], "cache_meta": {...}}
Each cell is {"text": ..., "titles": [title attrs of hover spans], "sort": data-sort-value}.
Pure html.parser; nothing from the page is executed.
"""
import json
import re
import sys
from html.parser import HTMLParser


class TableGrabber(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.tables = []
        self.stack = []  # nested tables
        self.cell = None
        self.hidden_depth = 0
        self.tagstack = []

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "table":
            self.stack.append({"class": a.get("class", ""), "rows": []})
            return
        if not self.stack:
            return
        t = self.stack[-1]
        if tag == "tr":
            t["rows"].append([])
        elif tag in ("td", "th"):
            if not t["rows"]:
                t["rows"].append([])
            self.cell = {"text": "", "titles": [], "sort": a.get("data-sort-value"), "th": tag == "th"}
            t["rows"][-1].append(self.cell)
        elif self.cell is not None:
            if tag == "br":
                self.cell["text"] += "\n"
            if tag == "span" and "cursor:help" in a.get("style", "") and a.get("title"):
                self.cell["titles"].append(a["title"])
            if tag in ("span", "div", "a", "small", "b", "i"):
                hidden = "display:none" in a.get("style", "").replace(" ", "")
                self.tagstack.append((tag, hidden))
                if hidden:
                    self.hidden_depth += 1

    def handle_endtag(self, tag):
        if tag == "table" and self.stack:
            self.tables.append(self.stack.pop())
            self.cell = None
            return
        if tag in ("td", "th"):
            self.cell = None
            self.tagstack = []
            self.hidden_depth = 0
        elif self.cell is not None and tag in ("span", "div", "a", "small", "b", "i"):
            for i in range(len(self.tagstack) - 1, -1, -1):
                if self.tagstack[i][0] == tag:
                    if self.tagstack[i][1]:
                        self.hidden_depth -= 1
                    del self.tagstack[i]
                    break

    def handle_data(self, data):
        if self.cell is not None and self.hidden_depth == 0:
            self.cell["text"] += data


def clean(s):
    return re.sub(r"[ \t\xa0]+", " ", s).strip()


def main():
    html = open(sys.argv[1], encoding="utf-8").read()
    g = TableGrabber()
    g.feed(html)
    out = []
    for t in g.tables:
        rows = [[{"text": clean(c["text"]), "titles": c["titles"], "sort": c["sort"], "th": c["th"]} for c in r]
                for r in t["rows"] if r]
        if not rows:
            continue
        header = [c["text"] for c in rows[0]] if all(c["th"] for c in rows[0]) else None
        out.append({"class": t["class"], "header": header, "rows": rows[1:] if header else rows})
    meta = {}
    m = re.search(r"Cached time: (\d+)", html)
    if m:
        meta["parser_cache_time"] = m.group(1)
    m = re.search(r"revision id (\d+)", html)
    if m:
        meta["revision_id"] = int(m.group(1))
    json.dump({"cache_meta": meta, "tables": out}, open(sys.argv[2], "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    for i, t in enumerate(out):
        print(i, t["class"], t["header"], len(t["rows"]))


if __name__ == "__main__":
    main()
