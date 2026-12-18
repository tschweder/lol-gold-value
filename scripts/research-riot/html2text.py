#!/usr/bin/env python3
"""Crude HTML -> text converter (stdlib only) for reading fetched portal pages.

Usage: python3 -I html2text.py <in.html> > out.txt
Drops <script>/<style>, keeps block structure as newlines, table cells as ' | '.
"""
import html.parser
import re
import sys

BLOCK = {"p", "div", "br", "li", "tr", "h1", "h2", "h3", "h4", "h5", "h6", "section", "table", "ul", "ol", "pre", "dt", "dd"}


class P(html.parser.HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.out = []
        self.skip = 0

    def handle_starttag(self, tag, attrs):
        if tag in ("script", "style", "noscript"):
            self.skip += 1
        elif tag in BLOCK:
            self.out.append("\n")
            if tag.startswith("h"):
                self.out.append("#" * int(tag[1]) + " " if tag[1:].isdigit() else "")
            if tag == "li":
                self.out.append("- ")
        elif tag in ("td", "th"):
            self.out.append(" | ")

    def handle_endtag(self, tag):
        if tag in ("script", "style", "noscript"):
            self.skip = max(0, self.skip - 1)
        elif tag in BLOCK:
            self.out.append("\n")

    def handle_data(self, data):
        if not self.skip:
            self.out.append(data)


def main():
    p = P()
    p.feed(open(sys.argv[1], encoding="utf-8", errors="replace").read())
    text = "".join(p.out)
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r"\n\s*\n+", "\n\n", text)
    print(text.strip())


if __name__ == "__main__":
    main()
