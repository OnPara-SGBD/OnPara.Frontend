# OnPara · la web per a producció (la fa servir OnPara.Backend/docker-compose.prod.yml)
#
# 1. Compila l'app amb Node (npm run build: comprova els tipus i genera dist/).
# 2. La copia a una imatge de Caddy, que la serveix amb HTTPS i fa de porta d'entrada
#    a l'API. El Caddyfile és al backend (deploy/Caddyfile), perquè hi diu on és l'API.
#
# En desenvolupament no es fa servir: hi ha docker-compose.yml amb el servidor de Vite.

FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

FROM caddy:2-alpine
COPY --from=build /app/dist /srv
