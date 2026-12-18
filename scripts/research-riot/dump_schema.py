#!/usr/bin/env python3
"""Dump match-v5 / account-v1 DTOs from the riotapi-schema OpenAPI spec.

Usage: python3 -I dump_schema.py <openapi-3.0.0.json> [prefix ...]
Source spec: https://www.mingweisamuel.com/riotapi-schema/openapi-3.0.0.json
Prints one line per property: Schema.property  type  [description]
"""
import json
import sys


def typ(p):
    if "$ref" in p:
        return p["$ref"].split("/")[-1]
    t = p.get("type", "?")
    if t == "array":
        return "List[" + typ(p.get("items", {})) + "]"
    if t == "object" and "additionalProperties" in p:
        return "Map[string," + typ(p["additionalProperties"]) + "]"
    fmt = p.get("format")
    return t + (f"({fmt})" if fmt else "")


def main():
    spec = json.load(open(sys.argv[1]))
    prefixes = sys.argv[2:] or ["match-v5.", "account-v1."]
    schemas = spec["components"]["schemas"]
    for name in sorted(schemas):
        if not any(name.startswith(p) for p in prefixes):
            continue
        s = schemas[name]
        req = set(s.get("required", []))
        print(f"## {name}" + (f"  -- {s['description']}" if s.get("description") else ""))
        for prop, p in s.get("properties", {}).items():
            desc = (p.get("description") or "").replace("\n", " ")
            enum = f" enum={p['enum']}" if "enum" in p else ""
            r = "" if prop in req else " (optional)"
            print(f"  {prop}: {typ(p)}{r}{enum}{'  # ' + desc if desc else ''}")
        print()


if __name__ == "__main__":
    main()
