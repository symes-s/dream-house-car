# Deploying Dream House Car (small Linux box + a tunnel)

A generic runbook. The files here are templates; every `<PLACEHOLDER>` and `example.com` name must be replaced with yours. `dreamhouse.service` and `dreamhouse-forge.{service,timer}` run as an unprivileged user under systemd; `env.example` is the environment file; `cloudflared-config.yml` points a Cloudflare Tunnel at the game port; `pve-firewall.fw` is an optional Proxmox per-guest firewall.

Placeholders: `<CTID>` (a container ID, if you use Proxmox LXC), `<IP>` (the box's address), `<ADMIN_MAC_IP>`, `<DNS1_IP>`, `<DNS2_IP>`, `<PROXY_IP>`, `<GIT_IP>` (in the firewall file), `<TUNNEL-UUID>`, and the public name `game.example.com`.

## 1. A box
Debian 13 (or similar), 2 cores, 1 GB, Node 26 (TypeScript runs directly on the server, no build step for `server/`). Users: a `dreamhouse` service user that cannot log in, and a `deploy` user that owns the code.

```bash
useradd --system --home-dir /nonexistent --shell /usr/sbin/nologin dreamhouse
useradd --create-home --shell /bin/bash deploy
install -d -o deploy -g deploy -m 0755 /opt/dreamhouse /opt/dreamhouse/app
install -d -o dreamhouse -g dreamhouse -m 0700 /var/lib/dreamhouse
install -d -o root -g dreamhouse -m 0750 /etc/dreamhouse
```

## 2. Code and build (as `deploy`)
```bash
git clone <YOUR_REPO_URL> /opt/dreamhouse/app
cd /opt/dreamhouse/app && npm ci && npm run build
```

## 3. Environment, service, health check (as root)
```bash
cp /opt/dreamhouse/app/deploy/env.example /etc/dreamhouse/env
chown root:dreamhouse /etc/dreamhouse/env && chmod 0640 /etc/dreamhouse/env
openssl rand -base64 24 | tr '+/' '-_' | tr -d '='   # FAMILY_CODE (first pass)
openssl rand -base64 18                               # ADMIN_PASSWORD (12+ characters)
openssl rand -hex 32                                  # SESSION_SECRET
nano /etc/dreamhouse/env                              # also set PUBLIC_URL and the Doodle provider key
cp /opt/dreamhouse/app/deploy/dreamhouse.service /etc/systemd/system/
systemctl daemon-reload && systemctl enable --now dreamhouse
curl -s 127.0.0.1:8080/healthz                        # expect: ok
```
If the unit fails with `status=226/NAMESPACE` (unprivileged containers), drop sandbox options in the order listed at the bottom of the unit file.

Seed `DATA_DIR` once: copy `content/plan.json` and `content/settings.json` into `/var/lib/dreamhouse/` (the server reads and writes data there, never `content/`). To add a built-in room later: `sudo -u dreamhouse env DATA_DIR=/var/lib/dreamhouse npm run add-room -- couch-mobile && systemctl restart dreamhouse`.

## 4. The tunnel
Run `cloudflared tunnel login/create/route dns` on your own machine (the login `cert.pem` is account-wide; keep it off the server) and copy only the tunnel's `<TUNNEL-UUID>.json` to `/etc/cloudflared/`. Then use `deploy/cloudflared-config.yml` (replace `<TUNNEL-UUID>` and the hostname), `cloudflared service install`, and check `curl -sI https://game.example.com/healthz`. The tunnel points at the game process directly, never at an internal reverse proxy.

## 5. Players and cards (`/admin`)
Each player has a pass and a QR card. Grown-ups manage them at `/admin`, signing in with `ADMIN_PASSWORD` (without it `/admin` is 404): add a player, download a card (or all as a PDF), rename, give a new code, pause or delete. Passes live in `DATA_DIR/passes.json` (never commit it). On first start `FAMILY_CODE` becomes a pass called "Family card"; pause it once everyone has their own.

## 6. Level Forge (nightly level generator)
Builds one new level every second night until `FORGE_UNTIL` / `FORGE_MAX`, using the same model provider as Doodle. It writes only `DATA_DIR/levels-generated.json`; the game serves it at `/api/levels/extra`.
```bash
cp deploy/dreamhouse-forge.service deploy/dreamhouse-forge.timer /etc/systemd/system/
systemctl daemon-reload && systemctl enable --now dreamhouse-forge.timer
journalctl -u dreamhouse-forge -n 20 --no-pager
```
Stop early with `systemctl disable --now dreamhouse-forge.timer`; levels already made stay. Slots (the number in a level's id) are never reused.

## 7. Updates, rollback, backups
```bash
su - deploy -c 'cd /opt/dreamhouse/app && git pull --ff-only && npm ci && npm run build'
systemctl restart dreamhouse && curl -s 127.0.0.1:8080/healthz
```
Roll back with `git checkout <good-sha>`, rebuild, restart. `DATA_DIR` holds everything the players made: back it up.

## 8. What is exposed
Only the tunnelled hostname: the static client, `/api/*`, the `/colyseus` WebSocket and `/healthz`. An app bug is the whole attack surface, so keep the service sandboxed, the broker token revocable with spend limits, and the firewall file (if you use it) tested after every change.
