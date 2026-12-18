"""Profile the structure of the parsed wiki ItemData JSON. usage: profile_itemdata.py <itemdata.json> <ItemData__data.lua>"""
import json, collections, re, sys
d = json.load(open(sys.argv[1], encoding="utf-8"))
d = d.get("items", d)
src = open(sys.argv[2], encoding="utf-8").read()
print("top-level key lines in source:", len(re.findall(r'^    \["[^\n]+?"\]\s*=\s*\{', src, flags=re.M)), "parsed:", len(d))
kc = collections.Counter(); ek = collections.Counter(); sk = collections.Counter(); efk = collections.Counter(); types = collections.Counter()
strstats = []
for name, it in d.items():
    for k in it: kc[k] += 1
    ty = it.get("type")
    for t in ty if isinstance(ty, list) else [ty]: types[t] += 1
    for k, v in (it.get("stats") or {}).items():
        sk[k] += 1
        if not isinstance(v, (int, float)): strstats.append((name, k, v))
    eff = it.get("effects") or {}
    if isinstance(eff, dict):
        for k, v in eff.items():
            ek[k + ":" + type(v).__name__] += 1
            if isinstance(v, dict):
                for kk in v: efk[kk] += 1
print("item keys", kc.most_common())
print("types", types.most_common())
print("stat keys", sk.most_common())
print("non-numeric stats", strstats)
print("effect keys", ek.most_common())
print("effect subfields", efk.most_common())
