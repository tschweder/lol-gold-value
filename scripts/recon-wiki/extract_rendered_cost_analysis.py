"""Extract the rendered "Cost Analysis" section of item pages as plain text lines.

usage: python3 -I extract_rendered_cost_analysis.py <item_pages_html_dir> <out.json>

Gold-efficiency hover tooltips (title="+141.67g") are inlined as " [+141.67g]".
"""
import glob
import json
import os
import re
import sys
from html.parser import HTMLParser

TOOLTIP_RE = re.compile(r"^[+-]?[\d.]+g$")


class Text(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.out = []
        self.depth_li = 0
        self.pending = []  # stack of (tag, tooltip or None)

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "li":
            self.depth_li += 1
            self.out.append("\n" + "  " * (self.depth_li - 1) + "- ")
        elif tag in ("p", "br", "div", "h2", "h3"):
            self.out.append("\n")
        if tag == "span":
            t = a.get("title") or ""
            self.pending.append(t if TOOLTIP_RE.match(t) else None)

    def handle_endtag(self, tag):
        if tag == "li":
            self.depth_li = max(0, self.depth_li - 1)
        if tag == "span" and self.pending:
            t = self.pending.pop()
            if t:
                self.out.append(f" [{t}]")

    def handle_data(self, data):
        self.out.append(data)


def section(html):
    i = html.find('id="Cost_Analysis"')
    if i < 0:
        return None
    j = html.find('<div class="mw-heading mw-heading2"', i + 10)
    k = html.find("<h2", i + 10)
    ends = [x for x in (j, k) if x > 0]
    end = min(ends) if ends else i + 60000
    return html[i:end]


def main():
    out = {}
    for path in sorted(glob.glob(os.path.join(sys.argv[1], "*.html"))):
        name = os.path.basename(path)[:-5].replace("_", " ")
        html = open(path, encoding="utf-8").read()
        sec = section(html)
        m = re.search(r"Cached time: (\d+)", html)
        rec = {"parser_cache_time": m.group(1) if m else None}
        if sec is None:
            rec["cost_analysis_lines"] = None
        else:
            sec = sec[sec.find(">") + 1:]
            p = Text()
            p.feed(sec)
            text = "".join(p.out).replace("\xa0", " ")
            lines = [re.sub(r"[ \t]+", " ", ln).rstrip() for ln in text.split("\n")]
            lines = [ln for ln in lines if ln.strip() and ln.strip() != "-"]
            rec["cost_analysis_lines"] = lines
        out[name] = rec
    json.dump(out, open(sys.argv[2], "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(len(out), "pages;", sum(1 for r in out.values() if r["cost_analysis_lines"]), "with a Cost Analysis section")


if __name__ == "__main__":
    main()
