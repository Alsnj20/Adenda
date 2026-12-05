# Adenda PROD deploy (single VPS, Docker Compose + Traefik TLS)

1. **DNS**: point `A app.example.com` (your `$APP_HOST`) at the VPS; wait for propagation.
2. **VPS prep** (once): install Docker + compose plugin, `mkdir -p /opt/adenda`,
   `git clone <repo> /opt/adenda`, open firewall `80/443` (and `22` for SSH).
3. **Env**: on the VPS copy `apps/.env.prod.example` to `apps/.env.prod` and fill
   every `CHANGE-ME` (BETTER_AUTH_SECRET 32+, POSTGRES_PASSWORD, SMTP relay).
   Never commit `.env.prod` (gitignored).
4. **Up**: `cd /opt/adenda/apps && docker compose --env-file .env.prod -f docker-compose.prod.yml up -d --build`.
5. **Verify**: `curl https://$APP_HOST/api/health` (200) and open `https://$APP_HOST/`
   (padlock = LE cert issued; first issue can take ~1 min).
6. **Logs**: `docker compose --env-file .env.prod -f docker-compose.prod.yml logs traefik api frontend`.
7. **Update**: `git pull --ff-only` then repeat step 4 (migrate runs automatically).
8. **Rollback**: `git checkout <prev-sha>` + repeat step 4; DB volume `adenda_prod_pgdata`
   persists, LE certs persist in `adenda_prod_letsencrypt`.
9. **Notes**: Stellar stays on TESTNET (mainnet = separate decision: new contract
   IDs + NETWORK_PASSPHRASE + funded accounts). No mailpit/pgadmin in prod.
