"""Safe, non-executing parser for Lua *data* modules of the form `return { ... }`.

Only a literal subset of Lua is accepted: tables, strings (quoted and long-bracket),
numbers, booleans, nil, unary minus and `..` concatenation of string literals.
Anything else (function calls, identifiers used as values, arithmetic) raises
LuaParseError, so nothing from the downloaded file is ever evaluated.

Tables are converted to:
  * list  - if every entry is positional
  * dict  - if every entry is keyed (insertion order preserved)
  * dict with integer-string keys for positional entries if mixed
"""
from __future__ import annotations

import re


class LuaParseError(ValueError):
    pass


_NUM_RE = re.compile(r"0[xX][0-9a-fA-F]+|\d+\.?\d*(?:[eE][+-]?\d+)?|\.\d+(?:[eE][+-]?\d+)?")
_NAME_RE = re.compile(r"[A-Za-z_][A-Za-z0-9_]*")
_ESCAPES = {"n": "\n", "t": "\t", "r": "\r", "\\": "\\", '"': '"', "'": "'",
            "a": "\a", "b": "\b", "f": "\f", "v": "\v", "\n": "\n", "0": "\0"}


def tokenize(src: str):
    i, n = 0, len(src)
    line = 1
    toks = []
    while i < n:
        c = src[i]
        if c == "\n":
            line += 1
            i += 1
            continue
        if c in " \t\r":
            i += 1
            continue
        if src.startswith("--", i):
            m = re.match(r"--\[(=*)\[", src[i:])
            if m:
                close = "]" + m.group(1) + "]"
                j = src.find(close, i + m.end())
                if j < 0:
                    raise LuaParseError(f"unterminated long comment at line {line}")
                line += src.count("\n", i, j)
                i = j + len(close)
            else:
                j = src.find("\n", i)
                i = n if j < 0 else j
            continue
        m = re.match(r"\[(=*)\[", src[i:])
        if m:
            close = "]" + m.group(1) + "]"
            j = src.find(close, i + m.end())
            if j < 0:
                raise LuaParseError(f"unterminated long string at line {line}")
            s = src[i + m.end():j]
            if s.startswith("\n"):
                s = s[1:]
            toks.append(("str", s, line))
            line += src.count("\n", i, j)
            i = j + len(close)
            continue
        if c in "\"'":
            q = c
            j = i + 1
            out = []
            while True:
                if j >= n:
                    raise LuaParseError(f"unterminated string at line {line}")
                ch = src[j]
                if ch == "\\":
                    nx = src[j + 1]
                    if nx.isdigit():
                        m2 = re.match(r"\d{1,3}", src[j + 1:])
                        out.append(chr(int(m2.group(0))))
                        j += 1 + len(m2.group(0))
                        continue
                    if nx == "x":
                        out.append(chr(int(src[j + 2:j + 4], 16)))
                        j += 4
                        continue
                    if nx not in _ESCAPES:
                        raise LuaParseError(f"unknown escape \\{nx} at line {line}")
                    out.append(_ESCAPES[nx])
                    j += 2
                    continue
                if ch == q:
                    break
                if ch == "\n":
                    raise LuaParseError(f"newline in string at line {line}")
                out.append(ch)
                j += 1
            toks.append(("str", "".join(out), line))
            i = j + 1
            continue
        m = _NUM_RE.match(src, i)
        if m and (c.isdigit() or c == "."):
            if c == "." and src.startswith("..", i):
                toks.append(("op", "..", line))
                i += 2
                continue
            t = m.group(0)
            if t.lower().startswith("0x"):
                v = int(t, 16)
            elif re.fullmatch(r"\d+", t):
                v = int(t)
            else:
                v = float(t)
            toks.append(("num", v, line))
            i = m.end()
            continue
        m = _NAME_RE.match(src, i)
        if m:
            toks.append(("name", m.group(0), line))
            i = m.end()
            continue
        if src.startswith("..", i):
            toks.append(("op", "..", line))
            i += 2
            continue
        if c in "{}[]=,;-":
            toks.append(("op", c, line))
            i += 1
            continue
        raise LuaParseError(f"unexpected character {c!r} at line {line}")
    toks.append(("eof", None, line))
    return toks


class _Parser:
    def __init__(self, toks):
        self.toks = toks
        self.p = 0

    def peek(self, k=0):
        return self.toks[self.p + k]

    def next(self):
        t = self.toks[self.p]
        self.p += 1
        return t

    def expect(self, kind, val=None):
        t = self.next()
        if t[0] != kind or (val is not None and t[1] != val):
            raise LuaParseError(f"expected {kind} {val!r}, got {t[0]} {t[1]!r} at line {t[2]}")
        return t

    def parse_module(self):
        t = self.next()
        if t[:2] != ("name", "return"):
            raise LuaParseError(f"module must start with `return`, got {t[1]!r} at line {t[2]}")
        v = self.value()
        t = self.next()
        if t[0] != "eof":
            raise LuaParseError(f"trailing content {t[1]!r} at line {t[2]}")
        return v

    def atom(self):
        t = self.next()
        kind, val, line = t
        if kind == "str" or kind == "num":
            return val
        if kind == "op" and val == "-":
            n = self.next()
            if n[0] != "num":
                raise LuaParseError(f"unary minus on non-number at line {line}")
            return -n[1]
        if kind == "op" and val == "{":
            return self.table()
        if kind == "name":
            if val == "true":
                return True
            if val == "false":
                return False
            if val == "nil":
                return None
            raise LuaParseError(f"refusing to evaluate identifier {val!r} at line {line}")
        raise LuaParseError(f"unexpected token {val!r} at line {line}")

    def value(self):
        v = self.atom()
        while self.peek()[:2] == ("op", ".."):
            self.next()
            r = self.atom()
            if not isinstance(v, (str, int, float)) or not isinstance(r, (str, int, float)):
                raise LuaParseError("`..` on non-literal")
            v = str(v) + str(r)
        return v

    def table(self):
        positional = []
        keyed = {}
        order = []  # ("p", idx) / ("k", key)
        while True:
            t = self.peek()
            if t[:2] == ("op", "}"):
                self.next()
                break
            if t[:2] == ("op", "["):
                self.next()
                k = self.value()
                self.expect("op", "]")
                self.expect("op", "=")
                v = self.value()
                if not isinstance(k, (str, int, float)):
                    raise LuaParseError(f"bad key type at line {t[2]}")
                keyed[k] = v
                order.append(("k", k))
            elif t[0] == "name" and self.peek(1)[:2] == ("op", "="):
                self.next()
                self.next()
                v = self.value()
                keyed[t[1]] = v
                order.append(("k", t[1]))
            else:
                v = self.value()
                positional.append(v)
                order.append(("p", len(positional)))
            t = self.peek()
            if t[:2] in (("op", ","), ("op", ";")):
                self.next()
            elif t[:2] != ("op", "}"):
                raise LuaParseError(f"expected , or }} got {t[1]!r} at line {t[2]}")
        if not keyed:
            return positional
        if not positional:
            return {str(k) if not isinstance(k, str) else k: v for k, v in keyed.items()}
        out = {}
        pi = 0
        for kind, k in order:
            if kind == "p":
                out[str(k)] = positional[pi]
                pi += 1
            else:
                out[str(k) if not isinstance(k, str) else k] = keyed[k]
        return out


def parse_lua_data_module(src: str):
    return _Parser(tokenize(src)).parse_module()
