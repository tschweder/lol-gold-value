# Gold Value match API — runbook

Service: `apps/api` (Node 26, no dependencies) as systemd unit `lol-gold-value-api`, listening on
`127.0.0.1:3300`. nginx proxies `https://lol.stragas.com/api/` to it. Contract: `docs/SPEC-match.md` §1.

| What | Where |
|---|---|
| Code | `/opt/lol-gold-value/api/` (`src/`, `package.json`), owned by root, read-only to the service |
| Deploy files | `/opt/lol-gold-value/deploy/` (this file, unit, nginx snippet, env template) |
| Secrets + config | `/etc/lol-gold-value/riot.env` (root:lol-gold-value, mode 600; systemd reads it as root) |
| Cache (match + timeline JSON, gzipped) | `/var/lib/lol-gold-value/matches/` (lol-gold-value, 0750) |
| Unit | `/etc/systemd/system/lol-gold-value-api.service` |
| Logs | `journalctl -u lol-gold-value-api` (JSON lines; no key, no Riot IDs, no PUUIDs, no IPs) |

Endpoints: `/api/health` (public), `/api/login`, `/api/account/:platform/:gameName/:tagLine`,
`/api/matches/:platform/:puuid?start&count&queue`, `/api/match/:matchId[?timeline=0]`,
`/api/match/:matchId/summary`.

Conventions below: commands marked **local** run in the repo root (`.`) on the
workstation; everything else runs **on the server as root** (`ssh root@<server>`). Set once, locally:

```sh
SERVER=root@<server>          # the Hetzner host serving lol.stragas.com
```

---

## 1. Prerequisites (server)

```sh
node --version                # must print v26.x or newer
test -x /usr/bin/node && echo ok
nginx -v; systemctl is-active nginx
grep -n 'lol_stragas_cache_control' /etc/nginx/sites-available/lol.stragas.com   # the map from apps/web/nginx.conf.example
```

If Node 26 is missing, install it from NodeSource (puts `node` at `/usr/bin/node`, which the unit uses):

```sh
curl -fsSL https://deb.nodesource.com/setup_26.x -o /root/nodesource_setup.sh
less /root/nodesource_setup.sh            # review before running
bash /root/nodesource_setup.sh && apt-get install -y nodejs
node --version
```

If `node` ends up elsewhere, override `ExecStart` with `systemctl edit lol-gold-value-api` after step 6.

If the `grep` for `lol_stragas_cache_control` finds nothing, the live vhost differs from
`apps/web/nginx.conf.example`: stop and adapt step 7 by hand (the reason is explained at the top of
`deploy/nginx-api-location.conf`).

## 2. Service user and directories (server)

```sh
id lol-gold-value 2>/dev/null || useradd --system --user-group --no-create-home \
  --home-dir /nonexistent --shell /usr/sbin/nologin lol-gold-value
install -d -o root -g root -m 0755 /opt/lol-gold-value /opt/lol-gold-value/api /opt/lol-gold-value/deploy
install -d -o lol-gold-value -g lol-gold-value -m 0750 /var/lib/lol-gold-value /var/lib/lol-gold-value/matches
install -d -o root -g lol-gold-value -m 0750 /etc/lol-gold-value
```

## 3. Copy the code (local)

Only `src/` and `package.json` are deployed: no tests, and never anything from `data/fixtures/` (real
players' data).

```sh
cd .
(cd apps/api && npm test)                                    # must pass before deploying
rsync -a --delete --chown=root:root apps/api/src apps/api/package.json "$SERVER":/opt/lol-gold-value/api/
rsync -a --chown=root:root deploy/api.md deploy/lol-gold-value-api.service \
  deploy/nginx-api-location.conf deploy/riot.env.example "$SERVER":/opt/lol-gold-value/deploy/
```

Then on the server:

```sh
chmod -R u=rwX,go=rX /opt/lol-gold-value
ls -R /opt/lol-gold-value/api | head; grep -rl fixtures /opt/lol-gold-value/api && echo "STOP: fixtures found"
```

## 4. Basic-auth password hash (server)

While the key is a development key, the API must stay private (`ACCESS_MODE=private`). Pick the owner's
password (≥ 12 characters) and hash it; only the hash goes into the env file.

Interactive (hidden prompt):

```sh
node /opt/lol-gold-value/api/src/cli.ts hash-password
```

Non-interactive (generates a random password; give it to the site owner, then clear the terminal):

```sh
PW=$(openssl rand -base64 18); echo "Gold Value API password for user 'owner': $PW"
HASH=$(printf '%s' "$PW" | node /opt/lol-gold-value/api/src/cli.ts hash-password); unset PW; echo "$HASH"
```

The hash looks like `scrypt$16384$8$1$<salt>$<hash>`.

## 5. Env file (server)

Create it empty with the right owner and mode first, then fill it:

```sh
install -o root -g lol-gold-value -m 600 /dev/null /etc/lol-gold-value/riot.env
cp /opt/lol-gold-value/deploy/riot.env.example /etc/lol-gold-value/riot.env   # keeps owner/mode of the existing file
chmod 600 /etc/lol-gold-value/riot.env; chown root:lol-gold-value /etc/lol-gold-value/riot.env
```

Set the hash (single quotes keep the `$` signs literal; systemd does not expand them either):

```sh
python3 - "$HASH" <<'EOF'
import re, sys
p = '/etc/lol-gold-value/riot.env'
s = open(p).read()
s = re.sub(r"(?m)^BASIC_AUTH_PASS_HASH=.*$", "BASIC_AUTH_PASS_HASH='" + sys.argv[1] + "'", s)
open(p, 'w').write(s)
EOF
grep -n '^BASIC_AUTH' /etc/lol-gold-value/riot.env
```

Set the Riot key with the rotation procedure in §9 (it keeps the key out of command lines). Until then the
service runs and `/api/health` reports `"keyConfigured": true` with the placeholder key, and data endpoints
answer `503 key_rejected`; with `RIOT_API_KEY=` empty they answer `503 key_missing`.

Check the result (prints variable names only, never values):

```sh
sed -E 's/=.*/=…/' /etc/lol-gold-value/riot.env | grep -v '^#' | grep .
ls -l /etc/lol-gold-value/riot.env        # -rw------- root lol-gold-value
```

## 6. Install and start the unit (server)

```sh
install -m 644 /opt/lol-gold-value/deploy/lol-gold-value-api.service /etc/systemd/system/
systemd-analyze verify /etc/systemd/system/lol-gold-value-api.service
systemctl daemon-reload
systemctl enable --now lol-gold-value-api
systemctl --no-pager status lol-gold-value-api
journalctl -u lol-gold-value-api -n 20 --no-pager      # expect "listening" and "retention"
curl -s http://127.0.0.1:3300/api/health; echo
```

Exit code 78 in `status` = configuration error; the message is in the journal (it names the variable,
never its value). The unit does not restart on 78: fix the env file, then `systemctl restart`.

## 7. nginx (server)

Back up the vhost, then insert the two parts of `deploy/nginx-api-location.conf` (a map entry and the
`location /api/` block). The script is idempotent and refuses to guess if the anchors are not found
exactly once.

```sh
VHOST=/etc/nginx/sites-available/lol.stragas.com
cp -p "$VHOST" /root/lol.stragas.com.bak-$(date +%Y%m%d-%H%M%S)
python3 - "$VHOST" /opt/lol-gold-value/deploy/nginx-api-location.conf <<'EOF'
import re, sys
vhost, snippet = sys.argv[1], sys.argv[2]
s = open(vhost).read()
src = open(snippet).read()
def part(name):
    m = re.search(r"^# BEGIN %s[^\n]*\n(.*?)^# END %s" % (name, name), src, re.S | re.M)
    if not m: sys.exit("snippet part %s not found" % name)
    return m.group(1)
if 'location /api/' in s:
    sys.exit("already installed: nothing changed")
# 1. map entry, right after the map's default line
anchor = re.findall(r'^[ \t]*default[ \t]+"no-cache";[ \t]*\n', s, re.M)
if len(anchor) != 1: sys.exit("map default line found %d times; edit by hand" % len(anchor))
s = s.replace(anchor[0], anchor[0] + part('map-entry'), 1)
# 2. locations, before the catch-all `location / {` of the HTTPS server block
loc = re.findall(r'(?:^[ \t]*#[^\n]*\n)*^[ \t]*location / \{[ \t]*\n', s, re.M)   # with its comment
if len(loc) != 1: sys.exit("'location / {' found %d times; edit by hand" % len(loc))
s = s.replace(loc[0], part('locations') + '\n' + loc[0], 1)
open(vhost, 'w').write(s)
print("inserted map entry and location /api/")
EOF
nginx -t && systemctl reload nginx
```

If `nginx -t` fails: `cp -p /root/lol.stragas.com.bak-<timestamp> "$VHOST" && nginx -t && systemctl reload nginx`.

Verify through nginx (from anywhere):

```sh
curl -s https://lol.stragas.com/api/health; echo
curl -sI https://lol.stragas.com/api/health
#   200; exactly ONE of each: Cache-Control: no-store, Content-Security-Policy, X-Content-Type-Options,
#   X-Frame-Options, Referrer-Policy, Strict-Transport-Security, Permissions-Policy
curl -s -w ' [%{http_code}]\n' https://lol.stragas.com/api/match/EUW1_1         # 401 unauthorized
curl -sI https://lol.stragas.com/api/login | grep -i www-authenticate          # Basic realm="Gold Value private beta"
curl -sI https://lol.stragas.com/ | grep -i -E 'cache-control|content-security' # static site unchanged (no-cache)
```

Header check in one go (each line should print 1):

```sh
H=$(curl -sI https://lol.stragas.com/api/health | tr -d '\r')
for h in cache-control content-security-policy x-content-type-options x-frame-options referrer-policy strict-transport-security; do
  printf '%s %s\n' "$(printf '%s\n' "$H" | grep -ci "^$h:")" "$h"; done
```

## 8. Smoke test with the real key (server or local)

After §9 has put a valid key in place (replace `<password>`, `<name>`, `<tag>` with a real Riot ID, e.g. the
owner's):

```sh
U=https://lol.stragas.com; A='-u owner:<password>'
curl -s $A "$U/api/login"; echo
curl -s $A "$U/api/account/euw1/<name>/<tag>"; echo                   # { puuid, gameName, tagLine, platform }
PUUID=$(curl -s $A "$U/api/account/euw1/<name>/<tag>" | python3 -c 'import json,sys;print(json.load(sys.stdin)["puuid"])')
curl -s $A "$U/api/matches/euw1/$PUUID?count=5"; echo                 # { ids: [...] }
ID=$(curl -s $A "$U/api/matches/euw1/$PUUID?count=1" | python3 -c 'import json,sys;print(json.load(sys.stdin)["ids"][0])')
curl -s $A "$U/api/match/$ID/summary" | head -c 300; echo
curl -s -o /dev/null -D - $A -H 'Accept-Encoding: gzip' "$U/api/match/$ID" | grep -i -E 'HTTP|x-cache|content-encoding|cache-control'
curl -s -o /dev/null -D - $A -H 'Accept-Encoding: gzip' "$U/api/match/$ID" | grep -i x-cache   # hit
curl -s http://127.0.0.1:3300/api/health; echo                        # "keyStatus":"ok"
```

## 9. Rotate the development key (daily)

A development key expires every 24 h. Symptoms of an expired key: data endpoints answer
`503 key_rejected`, `/api/health` shows `"keyStatus":"rejected"`, the journal has
`riot rejected the API key`.

1. Regenerate the key at https://developer.riotgames.com (dashboard, "Regenerate API Key").
2. Send it to the server over stdin, so it never appears in a command line, shell history or process list
   (**local**; paste the key, press Enter, then Ctrl-D):

```sh
ssh "$SERVER" 'umask 077; cat > /root/riot-key.new'
```

3. Swap it into the env file and restart (server):

```sh
python3 - <<'EOF'
import os, re
key = open('/root/riot-key.new').read().strip()
os.remove('/root/riot-key.new')
if not re.fullmatch(r'RGAPI-[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}', key):
    raise SystemExit('that does not look like a Riot API key; env file unchanged')
p = '/etc/lol-gold-value/riot.env'
s = open(p).read()
s, n = re.subn(r'(?m)^RIOT_API_KEY=.*$', 'RIOT_API_KEY=' + key, s)
if n != 1: raise SystemExit('RIOT_API_KEY line not found exactly once; env file unchanged')
open(p, 'w').write(s)      # same inode: owner and mode 600 are kept
print('key replaced')
EOF
ls -l /etc/lol-gold-value/riot.env
systemctl restart lol-gold-value-api
curl -s http://127.0.0.1:3300/api/health; echo     # keyStatus "unknown" until the first Riot call
```

4. Confirm with one authenticated lookup (§8, the account call): `200` and then `"keyStatus":"ok"`.

The cache is not affected by a rotation; cached matches keep being served even while the key is expired.

## 10. Go public (production key approved)

Prerequisites (policy, not code): the product and this feature are registered and approved in the Riot
Developer Portal, and the site has ToS and Privacy Policy pages (`docs/research/riot-api.md` §4). The
service refuses `ACCESS_MODE=public` unless `RIOT_KEY_TYPE=production`.

1. Put the production key in place with §9 steps 2–3 (skip the restart).
2. Edit the env file (server):

```sh
python3 - <<'EOF'
import re
p = '/etc/lol-gold-value/riot.env'
s = open(p).read()
for k, v in (('RIOT_KEY_TYPE', 'production'), ('ACCESS_MODE', 'public')):
    s, n = re.subn(r'(?m)^%s=.*$' % k, '%s=%s' % (k, v), s)
    if n != 1: raise SystemExit(k + ' not found exactly once')
open(p, 'w').write(s)
EOF
```

   Optionally raise the per-client limits for real traffic, e.g. `CLIENT_UPSTREAM_LIMIT=60:60`. The Riot
   limits switch to the production defaults (`450:10,27000:600`) automatically; set `RIOT_RATE_LIMIT` if the
   approved key has different numbers (they are on the portal dashboard).
3. `systemctl restart lol-gold-value-api`, then check:

```sh
curl -s https://lol.stragas.com/api/health; echo            # "accessMode":"public","keyType":"production"
curl -s -w ' [%{http_code}]\n' -o /dev/null https://lol.stragas.com/api/match/<a real id>/summary   # 200 without credentials
```

To go back to private: `ACCESS_MODE=private` (the `BASIC_AUTH_*` lines must still be set), restart.

## 11. Purge data

Cached matches are deleted automatically `RETENTION_DAYS` (default 30) after they were fetched, at startup and
every 24 h. Manual purges (server; run as the service user so file ownership stays right):

```sh
P="runuser -u lol-gold-value -- env CACHE_DIR=/var/lib/lol-gold-value node /opt/lol-gold-value/api/src/cli.ts purge"
$P --older-than 30d          # or 12h
$P --match EUW1_7123456789   # one match + timeline
$P --puuid <78-char PUUID>   # GDPR request from Riot: every cached match that player took part in
$P --all                     # everything (e.g. API access terminated: Riot's terms require deleting all data)
systemctl restart lol-gold-value-api   # after --puuid / --all: drops in-memory caches (Riot ID → PUUID 1 h, id lists 2 min)
```

Each run prints one JSON line (`removedFiles`, matched match ids for `--puuid`). If API access ends: `--all`,
then `systemctl disable --now lol-gold-value-api` and remove the key from the env file.

nginx's access log contains `/api/...` paths (Riot IDs, PUUIDs) and client IPs; it is rotated by logrotate
(Ubuntu default 14 days). To stop logging them, uncomment `access_log off;` in the `/api/` location.

## 12. Health check and logs

```sh
curl -s http://127.0.0.1:3300/api/health | python3 -m json.tool
#   ok, keyConfigured, keyType, keyStatus (missing|unknown|ok|rejected), accessMode,
#   rateLimit: configured windows + per region { queued, blockedForMs, windows[].used }
systemctl --no-pager status lol-gold-value-api
journalctl -u lol-gold-value-api -f                                   # live
journalctl -u lol-gold-value-api --since today --no-pager | grep -E '"level":"(warn|error)"'
journalctl -u lol-gold-value-api --since -1h --no-pager | grep -c '"status":429'
du -sh /var/lib/lol-gold-value/matches; ls /var/lib/lol-gold-value/matches | wc -l
```

Request log lines: `{"msg":"request","route":"match","status":200,"ms":12,"cache":"hit"}`. Riot problems:
`riot 429` (with `rateLimitType`, `retryAfterMs`), `riot rejected the API key`, `riot request failed`
(network/timeout).

Status meanings for the web app: 401 private beta; 404 `account_not_found` / `match_not_found`; 422
`unsupported_queue`; 429 `riot_busy` / `client_rate_limited` with `Retry-After`; 502/504 Riot failing; 503
`key_missing` / `key_rejected`, or `api_unavailable` from nginx when the service is down.

## 13. Update the code

```sh
# local
(cd apps/api && npm test) && rsync -a --delete --chown=root:root apps/api/src apps/api/package.json "$SERVER":/opt/lol-gold-value/api/
# server
chmod -R u=rwX,go=rX /opt/lol-gold-value/api && systemctl restart lol-gold-value-api && curl -s http://127.0.0.1:3300/api/health; echo
```

A restart is graceful (SIGTERM: stop accepting, finish in-flight requests up to 10 s). The disk cache survives.

## 14. Remove

```sh
systemctl disable --now lol-gold-value-api
cp -p /root/lol.stragas.com.bak-<timestamp> /etc/nginx/sites-available/lol.stragas.com && nginx -t && systemctl reload nginx
rm -f /etc/systemd/system/lol-gold-value-api.service && systemctl daemon-reload
rm -rf /var/lib/lol-gold-value /etc/lol-gold-value /opt/lol-gold-value
userdel lol-gold-value
```
