# Traefik single origin for local dev (no app/api code changes).
# URLs: app http://127.0.0.1:8080/ (vite :5173), api http://127.0.0.1:8080/api/* (api :3001).
# Why :8080: host :8000 is taken by the sm-traefik stack; :8080 avoids the clash.
# Direct ports still work (:3001 api, :5173 vite, :5439 pg, :8135 relayer-debug).
# Up: `docker compose up -d --build traefik` from apps/ ; health: `curl :8080/api/health`.
# Logs: `docker logs adenda-traefik` ; hot-reload routes: edit dynamic.yml (watch: true).
# Add a route: new router (rule PathPrefix, priority between) + service url
# `http://<compose-service-name>:<port>/` in dynamic.yml, then `docker compose up -d traefik`.
# Example (mailpit ui at /mail): router rule PathPrefix(`/mail`) priority 50,
# service url http://mailpit:8025. Keep /api unprefixed-stripped: api already serves /api*.
# When sm-* stack is retired: move entrypoint web back to :8000 in traefik.yml (one line).
# Catchall: lowest-priority router -> empty `unavailable` service answers 503 for
# requests no higher-priority router claims; same PathPrefix(`/`) path unknowns
# still hit the frontend router first (Vite SPA fallback), so 503 shows when the
# backend set is gone (e.g. `docker compose stop frontend`, curl :8080/ -> 503).
# Ports stay bound to 127.0.0.1 (local-only); never expose Traefik without auth outside dev.
# Static config (entrypoint, file provider) lives in traefik.yml; routing in dynamic.yml.
# Pinned image traefik:v3.4 in docker-compose.yml; depends_on api+frontend (started).
 # Preflight: `docker compose config` must show traefik with 127.0.0.1:8080:8080.
 # WS/HMR: no extra config — Traefik passes Connection: Upgrade through by default.

# Dev vs prod (do not mix them).
# Dev (traefik.yml + dynamic.yml, file provider): entrypoint web :8080 on
# 127.0.0.1, routes hardcoded to service URLs in dynamic.yml (hot-reload via
# watch: true). Compose file cannot inject env into the file provider, which is
# fine for dev (fixed ports, no TLS).
# Prod (traefik.prod.yml, DOCKER provider): entrypoints web :80 (redirects to
# websecure) + websecure :443 with `--entrypoints.websecure.http.tls.certresolver=le`
# default; routers come from compose LABELS so the Host rule is env-driven
# (Host(`${APP_HOST}`)) — impossible with the file provider. Routers:
# adenda-api (Host + PathPrefix(`/api`), priority 100 -> api:3001) beats
# adenda-app (Host only, priority 10 -> frontend:80); /api is NOT stripped
# (api already serves /api*). LE account email arrives via compose command
# flag; LE state persists in the adenda_prod_letsencrypt volume.
