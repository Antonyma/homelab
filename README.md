# HOMELABDECK

Panel de operaciones de la Raspberry Pi: métricas en vivo, contenedores Docker (con arranque, parada y reinicio), telemetría de Torre Antonio, accesos HTTP, malla Tailscale, copias, discos, SMART y alertas. El backend es una API FastAPI y el frontend es un export estático de Next.js que sirve la propia API.

## Arquitectura

```text
backend/
  app.py                  fábrica de la app: lifespan, middlewares y montaje de frontend/out
  api.py                  rutas /api/*
  core/                   config (.env), seguridad (token), TTLCache single-flight, shell
  services/               metrics · docker · links · tailscale · storage · alerts · qr · catalog
  data/catalog.json       FUENTE ÚNICA de accesos, QR y metadatos de contenedores
  tests/                  pytest
  .env.example            plantilla de configuración (backend/.env no se versiona)

frontend/src/
  state/                  contextos separados: registro de eventos, sesión y feed de datos
  hooks/                  useNow, logs y ficha de contenedor, acciones, ocultos
  lib/deck/               cliente API, poller, formato y niveles (puro y testeado)
  components/hud/         primitivas: Readout, Meter, Sparkline, KeyValues, Notice…
  components/deck/        shell, topbar, rail, registro, acceso y tabs/
  styles/                 tokens · base · hud · shell · tabs

deploy/                   unit de systemd y /etc/default de ejemplo
scripts/                  deploy.sh, backup-homelab.sh, smart-snapshot.sh

[ Navegador ] -- X-Deck-Token --> FastAPI --> psutil / docker CLI / tailscale / smart_status.json
                                     ^--- POST /api/agent (muestras del agente de Windows)
```

Los datos caros se cachean en el backend (Docker 5–10 s, accesos y Tailscale 10 s, almacenamiento 30 s, tamaño de copias con `du` 10 min). El panel consulta lo crítico cada 2 s, el resto cada 10 s y las alertas cada 15 s, y deja de consultar mientras la pestaña está oculta.

## Configuración

`backend/.env` (parte de `backend/.env.example`):

| Variable | Uso |
| --- | --- |
| `DECK_TOKEN` | **Obligatorio**, mínimo 24 caracteres: la API no arranca sin él. `python -c "import secrets; print(secrets.token_hex(24))"` |
| `DECK_AGENT_TOKEN` | Opcional pero recomendado: token de mínimo privilegio que solo permite `POST /api/agent`. Úsalo en el agente de Windows en lugar de `DECK_TOKEN`. |
| `BACKUP_DIR`, `BACKUP_FALLBACK_DIR` | Destinos de las copias que lee `/api/storage` |
| `CORS_ORIGINS` | Vacío por defecto (no hace falta CORS). `*` se ignora |
| `AGENT_MAX_HISTORY` | Muestras del agente en memoria |
| `SMART_STATUS_PATH`, `CATALOG_PATH`, `WEB_DIR` | Rutas opcionales |

Los accesos, los QR y las etiquetas de los contenedores se editan en `backend/data/catalog.json`. Para cambiarlos no hay que tocar el frontend.

## Desarrollo local

```bash
python -m venv .venv
source .venv/bin/activate            # Windows: .venv\Scripts\activate
pip install -r backend/requirements-dev.txt
cp backend/.env.example backend/.env # y define DECK_TOKEN
python -m uvicorn backend.app:app --reload --host 127.0.0.1 --port 8000
```

```bash
cd frontend
npm ci
npm run dev                          # http://localhost:3000, proxy de /api a :8000
```

## Verificación

```bash
python -m pytest backend/tests -q    # desde la raíz
cd frontend && npm run verify        # typecheck + vitest + build
```

## Despliegue en la Raspberry Pi

**Recomendación: servicio nativo de systemd con venv, no contenedor.** El panel necesita el socket de Docker, la CLI y el socket de Tailscale, las métricas reales del host (`/proc`, `/sys`, temperatura, red, particiones), el HDD de copias y el JSON de SMART. En un contenedor habría que montar todo eso con `network_mode: host`, `pid: host` y el socket de Docker, que equivale a ser root en el host. Se pierde el aislamiento y se gana complejidad. Además, el panel es justo lo que tiene que avisar de que Docker se ha caído: si corre dentro de Docker, cae con él.

### Primera instalación

```bash
git clone <repo> ~/homeLabDeck && cd ~/homeLabDeck
cp backend/.env.example backend/.env && nano backend/.env   # DECK_TOKEN, BACKUP_DIR…
mkdir -p ~/.config/systemd/user && cp deploy/homelabdeck.service ~/.config/systemd/user/
systemctl --user daemon-reload && systemctl --user enable homelabdeck.service
sudo loginctl enable-linger "$USER"
scripts/deploy.sh --no-pull
```

El servicio escucha solo en `127.0.0.1:8000` y se publica con Tailscale (`tailscale serve --bg --https=443 http://127.0.0.1:8000`). Mantiene **un único proceso**: no añadas `--workers`, porque las muestras del agente y el estado de las alertas viven en memoria.

### Actualizaciones

```bash
~/homeLabDeck/scripts/deploy.sh
```

El script hace `git pull`, instala las dependencias, compila el panel, reinicia el servicio y comprueba `/api/health`. Si prefieres compilar en el PC, sube `frontend/out` y lanza `SKIP_FRONTEND_BUILD=1 scripts/deploy.sh`. Así la Pi no necesita Node.

### Copias y SMART (cron de root)

```bash
sudo cp deploy/homelabdeck.default /etc/default/homelabdeck && sudo nano /etc/default/homelabdeck
sudo crontab -e
```

```cron
15 3 * * * /home/usuario/homeLabDeck/scripts/backup-homelab.sh
0 * * * *  /home/usuario/homeLabDeck/scripts/smart-snapshot.sh
```

`backup-homelab.sh --dry-run` muestra el destino y las rutas incluidas. Si el volumen NTFS aparece como *dirty*, `ntfs3` se niega a montarlo: límpialo con `sudo ntfsfix /dev/sda1` (o `chkdsk` en Windows) y luego ejecuta `sudo mount -a`.

## API

- `/api/health` (sin token) y `/api/qr/{key}` (público, solo para las claves con `qr: true` en el catálogo).
- `/api/catalog`: etiquetas, ocultos por defecto y QR para el panel.
- `/api/host`, `/api/agent` (`POST` lo usa el agente de Windows; `?history=true`).
- `/api/containers`, `/api/containers/{name}/detail`, `/api/containers/{name}/logs?lines=`, `POST /api/containers/{name}/{start|stop|restart}`.
- `/api/links`, `/api/tailscale`, `/api/storage`, `/api/alerts`.

Si Docker falla, el error se devuelve como `502` con el mensaje del motor. Una acción no válida da `422`.

## Seguridad

- Todas las rutas `/api` exigen `X-Deck-Token`, comparado en tiempo constante, salvo `/api/health` y `/api/qr/{key}`.
- `backend/.env` no se versiona. **Si un token llegó a subirse a git, cámbialo**: sigue en el historial aunque el archivo se borre.
- Sin CORS por defecto. Se añaden las cabeceras `nosniff`, `X-Frame-Options: DENY` y `Referrer-Policy: no-referrer`.
- La API escucha solo en localhost y el acceso remoto va por Tailscale. Funnel público solo en lo que se expone a propósito.
- El usuario del servicio pertenece al grupo `docker`, lo que equivale a root. Por eso el token es obligatorio y las acciones destructivas piden confirmación en la UI.


## Seguridad

- `backend/.env` **nunca** se versiona (está en `.gitignore`). Si en algún momento se subió, rota `DECK_TOKEN` y purga el historial (`git filter-repo --invert-paths --path backend/.env`).
- Tras 20 tokens incorrectos en un minuto la API responde `429` a los intentos fallidos (el token válido sigue funcionando).
- Cabeceras: CSP, `Permissions-Policy`, `X-Frame-Options`, `COOP`. La CSP admite `'unsafe-inline'` en scripts mientras el export de Next.js emita sus dos scripts de arranque en línea.
- Las copias de `scripts/backup-homelab.sh` se escriben con `umask 077` y de forma atómica (`.partial` → rename tras verificar). Contienen bases de datos y `.env`: considera cifrarlas con `age` o `gpg`.
- Agente de Windows: `.\install-agent.ps1 -Url https://<tu-pi>.<tu-tailnet>.ts.net` y pega `DECK_AGENT_TOKEN` cuando lo pida.
- CI: `.github/workflows/ci.yml` ejecuta pytest, `npm run verify` y `npm audit`.
