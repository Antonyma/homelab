# Agente de Windows · Homelab Deck

Envía la telemetría de la torre (CPU, RAM, disco, red, GPU NVIDIA y, si está disponible, la temperatura de CPU) a `POST /api/agent` del panel de la Raspberry cada 3 s.

## Archivos

| Archivo | Uso |
| --- | --- |
| `agent.py` | El agente: Python estándar más `psutil` |
| `install-agent.ps1` | Crea `.venv`, guarda la configuración, prueba el envío y activa el arranque con Windows |
| `run-agent.ps1` | Lanzador: descifra el token y mantiene el agente vivo (`-Once` envía una muestra de prueba) |
| `uninstall-agent.ps1` | Lo detiene y quita el arranque automático (`-RemoveConfig` borra también la configuración) |

Configuración: `%LOCALAPPDATA%\HomelabDeck\agent.json`. Contiene la URL, el intervalo y el token cifrado con DPAPI, que solo tu usuario puede descifrar. El log está en `%LOCALAPPDATA%\HomelabDeck\agent.log`.

## Instalación

```powershell
cd "D:\Documentos\Proyecto predeterminado\Raspberry y varios\scripts\homelabdeck-agent"
powershell -ExecutionPolicy Bypass -File .\install-agent.ps1
```

Pide el `DECK_TOKEN` (el mismo de `backend/.env` en la Pi) y envía una muestra de prueba. Si la Pi la rechaza, no activa nada. No necesita permisos de administrador.

- Cambiar el token: `.\install-agent.ps1 -ResetToken`
- Otra URL o intervalo: `.\install-agent.ps1 -Url https://otra.ts.net -Interval 5`
- Probar a mano: `.\run-agent.ps1 -Once`

## Temperaturas

- **GPU**: se lee con `nvidia-smi`, que viene con el driver de NVIDIA.
- **CPU**: Windows no la expone por sí mismo. Si tienes [LibreHardwareMonitor](https://github.com/LibreHardwareMonitor/LibreHardwareMonitor) abierto (como administrador y minimizado en la bandeja), el agente la lee de su WMI. Si no está abierto, el panel muestra "—".
