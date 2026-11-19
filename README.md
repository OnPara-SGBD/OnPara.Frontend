# OnPara · Frontend

App web d'**OnPara**: una PWA mòbil, en català, que diu als viatgers de Rodalies el retard real del seu tren. Està feta amb React + Vite + TypeScript.

L'app no toca mai les bases de dades: parla només amb l'API del repositori [OnPara.Backend](https://github.com/OnPara-SGBD/OnPara.Backend), per REST i WebSocket.

## Engegar-la

Primer engega el backend (al repositori OnPara.Backend, `docker compose up`). Després tens dues opcions.

**Amb Docker**, sense instal·lar res més:

```
git clone https://github.com/OnPara-SGBD/OnPara.Frontend.git
cd OnPara.Frontend
docker compose up
```

**Amb Node.js** instal·lat al PC, que va una mica més ràpid:

```
npm install
npm run dev
```

En tots dos casos, obre http://localhost:5173. A l'inici hi ha d'aparèixer en blau **"API ok · Redis ok · PostgreSQL ok"**: vol dir que l'app veu el backend.

Quan guardes un fitxer, el navegador s'actualitza sol.

Per veure-la com al mòbil, a Chrome prem F12 i activa la vista de dispositiu (la icona del mòbil).

## Ordres

| Ordre | Què fa |
|---|---|
| `npm run dev` | Servidor de desenvolupament a http://localhost:5173 |
| `npm run build` | Comprova els tipus i genera la versió final a `dist/` |
| `npm run lint` | Revisa el codi |
| `npm run gen:api` | Regenera `src/api/types.ts` a partir de l'API (amb el backend engegat) |

Fes `npm run gen:api` cada vegada que el backend afegeixi o canviï un endpoint. Així, si el backend canvia un camp, TypeScript t'avisarà on s'ha d'adaptar el frontend.

## Estructura

```text
src/
├── main.tsx             # Punt d'entrada
├── App.tsx              # Rutes de les pantalles (ja hi són totes)
├── pages/               # Una pantalla per fitxer (les 7 del disseny)
│   ├── Inici.tsx            /                        Bloc 2
│   ├── AfegirTrajecte.tsx   /afegir                  Bloc 2
│   ├── Cartera.tsx          /cartera                 Bloc 2
│   ├── Mapa.tsx             /mapa                    Bloc 1
│   ├── Tren.tsx             /tren/:tripId            Bloc 3
│   ├── Reportar.tsx         /tren/:tripId/reportar   Bloc 3
│   ├── Perfil.tsx           /perfil                  Bloc 4
│   └── Login.tsx            /login                   Bloc 4
├── components/          # Peces reutilitzables (barra inferior, capçalera...)
├── hooks/useSession.ts  # Qui ha iniciat la sessió i el seu perfil (bloc 4)
├── lib/format.ts        # Formats en català: 0,82 · +1/−1 · avui/ahir/dimarts
├── api/
│   ├── client.ts        # request(): la crida genèrica a l'API
│   ├── directe.ts       # Crides del bloc 1
│   ├── trajectes.ts     # Crides del bloc 2
│   ├── reports.ts       # Crides del bloc 3
│   ├── usuaris.ts       # Crides del bloc 4
│   └── types.ts         # Generat amb npm run gen:api (no l'editis a mà)
└── styles/
    ├── tokens.css       # Colors i tipografies del disseny
    ├── global.css       # Estils generals (targetes, botons...)
    └── components.css   # Estils dels components
```

- Cada bloc toca les seves pàgines i el seu fitxer de `src/api/`. Així gairebé no hi ha conflictes.
- **Sessió:** la pantalla `/login` (bloc 4) guarda el token, i `request()` l'envia sol a cada crida. Per saber qui hi ha connectat des de qualsevol pantalla: `const { user, isLoggedIn } = useSession()` (`src/hooks/useSession.ts`). Usuari de prova: `demo`, contrasenya `onpara123`.
- Les crides a l'API van a `/api/...` i les connexions en directe a `/ws/...`. Vite les redirigeix al backend (vegeu `vite.config.ts`).
- Per tenir dades a les pantalles, carrega les dades de prova al backend: `docker compose exec api python scripts/seed_demo.py`. El tren de prova amb retard és `demo-R11-0805` (http://localhost:5173/tren/demo-R11-0805).
- Fes servir sempre les variables de `tokens.css` (`var(--accent)`, `var(--ink)`...) en lloc d'escriure colors a mà.
- El retard es mostra sempre amb el número, mai només amb el color (RNF-14).
- Cada pantalla té un bloc "Pendent d'implementar" amb el que hi falta i els requeriments. Esborra'l quan la facis.

## Llibreries

| Llibreria | Per a què |
|---|---|
| `react-router` | Navegar entre pantalles |
| `@tanstack/react-query` | Demanar dades a l'API i tenir-les al dia |
| `leaflet` + `react-leaflet` | El mapa (amb OpenStreetMap, sense clau) |
| `lucide-react` | Icones |
| `vite-plugin-pwa` | Que es pugui instal·lar al mòbil com una app |

## Com treballem amb Git

Treballem directament a `main`, sense pull requests ni revisions. La norma és que, abans de pujar res, cadascú torni a baixar els canvis dels altres, resolgui els conflictes si n'hi ha i comprovi que tot funciona.

El primer cop, configura Git perquè ajunti sol els canvis dels altres (només cal fer-ho una vegada a cada PC):

```
git config --global pull.rebase false
```

El cicle de cada dia:

```
git switch main
git pull                     # 1. baixa el que han fet els altres
# ... programa i prova-ho ...
git add .
git commit -m "Què has fet"  # 2. guarda els canvis
git pull                     # 3. torna a baixar per si hi ha canvis nous
# si Git avisa de conflictes, resol-los i comprova que tot funciona (npm run build)
git push                     # 4. puja
```

## Què falta

Les tasques de cada bloc són al document de repartiment de tasques del grup. A més, per a la demo falta un `Dockerfile` amb la versió final servida amb HTTPS (RT-08).

## Problemes habituals

- **A l'inici surt "No es pot connectar amb el backend"**: el backend no està engegat, o no és a `localhost:8000`.
- **"port is already allocated" o el 5173 està ocupat**: ja tens un altre `npm run dev` o un `docker compose up` engegat.
- **Amb Docker, els canvis no apareixen**: espera un parell de segons o recarrega la pàgina. A Windows els canvis es detecten cada 300 ms.
