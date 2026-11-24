# 🏠 Home Lab en Raspberry Pi

Servidor doméstico basado en **Raspberry Pi 4** para servicios locales, automatización y red, gestionado con **Docker**, **Portainer** y **Nginx Proxy Manager**.

## 📌 Objetivo

- Centralizar servicios personales en hardware de bajo consumo.
- Aprender administración de sistemas Linux, redes y contenedores en un entorno real.
- Servir de plataforma para proyectos propios (como la app de facturación) sin depender de la nube.

## 🧰 Hardware

| Componente | Detalle |
| :--- | :--- |
| SBC | Raspberry Pi 4 Model B Rev 1.5 (ARM64, 4 núcleos) |
| RAM | 8 GB (7,6 GiB disponibles) + 2 GB de swap/zram |
| Almacenamiento | microSD de 116 GB (39 GB libres, 65 % usado) |
| Red | Ethernet Gigabit · Wi-Fi sin uso |
| Sistema | Debian 13 "trixie" (aarch64), kernel 6.18.39-rpt |
| Docker | Docker 29.7.2 + Docker Compose v5.5.0 |
| Temperatura en reposo | ~31,6 °C |

## 🧱 Arquitectura

```text
[ Internet ]
     |
     | acceso remoto únicamente por VPN (Tailscale)
     v
[ Router ] ---- [ Raspberry Pi ]
                     |-- Debian 13 (aarch64)
                     |-- Tailscale -> VPN
                     |-- Docker Engine + Compose
                     |     |-- servicios en /opt/docker/<proyecto>
                     |     |-- redes bridge de Docker
                     |-- /opt/docker_backups -> copias diarias
                     |-- systemd timers -> mantenimiento
```

## 🐳 Servicios

| Servicio | Imagen | Función | Acceso | Datos |
| :--- | :--- | :--- | :--- | :--- |
| nginx_proxy_manager | `jc21/nginx-proxy-manager` | Reverse proxy y certificados | Red local | `/opt/docker/npm` |
| portainer | `portainer/portainer-ce` | Gestión visual de Docker | Red local | `/opt/docker` |
| homarr | `homarr-labs/homarr:v2.14.0` | Dashboard de inicio | Solo local | `/opt/docker/homarr-v2` |
| vaultwarden | `vaultwarden/server:1.37.5` | Gestor de contraseñas | Solo local | `/opt/docker/vaultwarden` |
| uptime-kuma | `louislam/uptime-kuma:2` | Monitorización de servicios | Red local | `/opt/docker/uptime-kuma` |
| dozzle | `amir20/dozzle` | Visor de logs en tiempo real | Red local | `/opt/docker/dozzle` |
| adguardhome | `adguard/adguardhome` | DNS y filtrado de anuncios | Vía reverse proxy | `/opt/docker/adguard` |
| homeassistant | `ghcr.io/home-assistant/home-assistant` | Automatización domótica | Vía reverse proxy | `/opt/docker/homeassistant` |
| mosquitto | `eclipse-mosquitto` | Broker MQTT | Red local | `/opt/docker/mosquitto` |
| stremio-server | `stremio/server:v4.22.6` | Servidor de streaming local | Interno | `/opt/docker/stremio` |
| facturacion_app_v2 | `facturacion_v2:latest` | App propia de facturación (Python) | Solo local | `/opt/docker/facturacion-v2` |
| watchtower | `nickfedor/watchtower` | Actualización automática de imágenes | — | — |

## 🚀 Despliegue

Estado real del sistema (para reproducirlo): Debian 13 trixie aarch64, Docker 29.7.2 y Compose v5.5.0. Los proyectos viven en `/opt/docker/<nombre-servicio>/`, cada uno con su `docker-compose.yml`.

```bash
# Ver qué está corriendo
docker ps
docker stats --no-stream

# Levantar un servicio concreto desde su carpeta
cd /opt/docker/<nombre-servicio>
docker compose up -d
docker compose logs -f

# Acceder a la Pi desde fuera de casa (una vez autenticado en Tailscale)
ssh <usuario>@<equipo-Tailscale>
```

## 🔒 Seguridad

- **Sin exposición directa a Internet**: el acceso remoto se hace por Tailscale; el nginx/Caddy del sistema y WireGuard no están activos como servicios.
- La Pi tiene una dirección fija en la LAN; los valores concretos no se documentan aquí.
- Varios servicios escuchan en todas las interfaces de la red local; conviene limitarlos a localhost y publicarlos solo a través del reverse proxy y la VPN.
- Actualizaciones automáticas del sistema vía timers de systemd (APT y limpieza de logs).
- Revisar periódicamente las imágenes locales y actualizarlas con `docker compose pull`.

## 💾 Backups

- Se generan copias diarias de `/opt/docker` en `/opt/docker_backups/` con nombre `docker_opt_YYYYMMDD_HHMMSS.tar.gz`.
- Se conservan **8 copias** (del 17 al 24 de noviembre de 2026), unas **4,5 GB cada una**, ~36 GB en total.
- Las copias están **en la propia microSD**, así que no protegen frente a fallo del soporte: siguiente mejora, enviarlas a un disco externo o almacenaje remoto.

## 🧪 Aprendizajes

- Docker y Compose en ARM64: imágenes multiarquitectura y despliegue de 16 contenedores en 8 GB de RAM.
- Reverse proxy con Nginx Proxy Manager y exposición selectiva de servicios (`localhost` frente a todas las interfaces).
- DNS/ad-blocking con AdGuard Home y automatización con Home Assistant + MQTT (Mosquitto).
- Actualizaciones automáticas con Watchtower y mantenimiento del sistema con timers de systemd.
- Gestión de volúmenes, permisos y backups en microSD.
