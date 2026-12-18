"""Convert the wiki's Lua data modules to JSON without executing them.

usage: python3 -I convert_itemdata.py <in.lua> <out.json> [--meta key=value ...]
"""
import json
import sys
import os

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lua_table_parser import parse_lua_data_module  # noqa: E402


def main():
    src_path, out_path = sys.argv[1], sys.argv[2]
    meta = dict(a.split("=", 1) for a in sys.argv[3:] if "=" in a and not a.startswith("--"))
    with open(src_path, encoding="utf-8") as f:
        src = f.read()
    data = parse_lua_data_module(src)
    out = {"_meta": meta, "items": data} if meta else data
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=1)
    n = len(data) if hasattr(data, "__len__") else "?"
    print(f"parsed {src_path}: {n} top-level entries -> {out_path}")


if __name__ == "__main__":
    main()
