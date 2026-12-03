# HOMELABDECK

Panel de operaciones de la Raspberry Pi: métricas en vivo, contenedores Docker, telemetría de Torre Antonio, accesos, malla Tailscale, copias y alertas. El backend es una API FastAPI y el frontend es un export estático de Next.js servido por la propia API.

## Arquitectura

```text
backend/app.py            API FastAPI (rutas /api/*) y montaje del export estático
backend/*.py              métricas, Docker, enlaces, Tailscale, almacenamiento, QR, alertas
backend/requirements.txt  dependencias Python (incluye segno para los QR)
backend/.env              DECK_TOKEN y rutas de copias (no versionar)

frontend/                 App Router de Next.js 16 + TypeScript + Tailwind
frontend/out/             export estático que sirve FastAPI en "/"
frontend/src/components/  HUD y las cuatro pestañas: RESUMEN / DOCKER / SERVICIOS / SISTEMA
frontend/src/lib/deck/    tipos, API client, filtros y formato compartidos

[ Navegador ] -- X-Deck-Token --> FastAPI --> psutil / docker CLI / tailscale / smartctl
                                     ^--- /api/agent (muestras del agente de Windows)
```

En desarrollo, `next dev` reenvía `/api/*` a `http://127.0.0.1:8000`. En producción no hay rewrites: el navegador habla con el mismo origen que sirve `frontend/out`.

## Instalación

### Backend

Desde la raíz del repositorio:

```bash
python -m venv .venv
# Windows: .venv\Scripts\activate
# Linux:   source .venv/bin/activate
pip install -r backend/requirements.txt
```

`requirements.txt` incluye `segno`, necesario para generar los SVG de `/api/qr/{key}`; sin él el endpoint responde `503`.

Crea `backend/.env` con al menos:

```dotenv
DECK_TOKEN=cambia-este-token
BACKUP_DIR=/media/antonyma/F6E8A258E8A216C1/05_Docker_Backups
BACKUP_FALLBACK_DIR=/opt/docker_backups_local
```

La API falla al arrancar si falta `DECK_TOKEN`. Para generarlo:

```bash
python -c "import secrets; print(secrets.token_hex(24))"
```

### Frontend

```bash
cd frontend
npm ci
```

## Arrancar en local

Necesitas dos terminales:

```bash
# Terminal 1, desde la raíz del repo
python -m uvicorn backend.app:app --reload --host 127.0.0.1 --port 8000
```

```bash
# Terminal 2
cd frontend
npm run dev
```

Abre `http://localhost:3000` e introduce el token. La pestaña de servicios consume `/api/links` y `/api/tailscale`; la de sistema consume `/api/storage`.

Para servir el panel desde FastAPI (sin `next dev`):

```bash
cd frontend && npm run build
cd .. && python -m uvicorn backend.app:app --host 127.0.0.1 --port 8000
```

El resultado queda en `frontend/out` y se monta en `/` cuando esa carpeta existe al arrancar.

## Verificación

Desde `frontend/`:

```bash
npm run typecheck   # tsc --noEmit
npm test            # Vitest (alias @/ y matchers de jest-dom configurados)
npm run build       # export estático en frontend/out
npm run verify      # los tres anteriores en secuencia
```

## API y fuentes de datos

- `/api/health` — comprobación sin token.
- `/api/host` y `/api/agent` — Pi y agente de Windows; el agente envía muestras con `POST /api/agent`.
- `/api/containers` — listado; `start`, `stop` y `restart` requieren token; `/api/containers/{name}/detail` y `/logs` alimentan la ficha y el cajón de registro.
- `/api/links` — estado y latencia HTTP de los accesos, desde la configuración real del backend (sin entradas inventadas).
- `/api/tailscale` — handlers, Funnel y peers desde `tailscale serve/status --json`.
- `/api/storage` — copias, filesystems y SMART; los estados SMART son `PASSED`, `UNSUPPORTED` o un fallo.
- `/api/alerts` — incidencias correlacionadas con momento de inicio.
- `/api/qr/{key}` — SVG público para las claves permitidas en `backend/links.json` (`facturacion`, `panel`).

Los datos pesados se cachean unos segundos; el panel consulta lo crítico cada 2 s y el resto cada 10 s.

## Despliegue en la Pi

- El servicio de usuario `homelabdeck.service` se gestiona con `systemctl --user {status|restart|stop} homelabdeck.service`.
- Publicación en tailnet con `tailscale serve`; Funnel público intencionado en `:443` (panel y `/vault/`) y `:8443` (facturación). El resto de handlers son solo tailnet.
- `scripts/smart-snapshot.sh` escribe `backend/smart_status.json` (cron horario) y `/api/storage` lo expone.
- `scripts/backup-homelab.sh` guarda las copias en `BACKUP_DIR` con fallback en `BACKUP_FALLBACK_DIR`, con retención de 7 días. Si el volumen NTFS aparece como *dirty*, `ntfs3` se niega a montarlo: limpia con `sudo ntfsfix /dev/sda1` (o `chkdsk` en Windows) y luego `sudo mount -a`.

## Seguridad

- Todas las rutas `/api` exigen la cabecera `X-Deck-Token`, salvo `/api/health` y `/api/qr/{key}`.
- La API se enlaza a localhost; el acceso remoto va por Tailscale.
- Las acciones de Docker solo se ejecutan tras petición autenticada.
- No hay claves ni tokens reales en este repositorio.
