"""Ejecución de comandos externos con timeout y errores legibles para la UI."""

from __future__ import annotations

import subprocess


class CommandError(RuntimeError):
    """Fallo de un comando externo con un mensaje apto para mostrar al usuario."""


def _last_line(text: str | None) -> str:
    lines = [line.strip() for line in (text or "").splitlines() if line.strip()]
    return lines[-1][:200] if lines else ""


def run(args: list[str], timeout: float, *, check: bool = True, merge_stderr: bool = False) -> str:
    """Ejecuta `args` sin shell. `subprocess` mata el proceso si vence el timeout,
    así que no hace falta el wrapper `timeout` de coreutils (y funciona en Windows)."""
    program = args[0]
    try:
        result = subprocess.run(
            args,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT if merge_stderr else subprocess.PIPE,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=timeout,
            check=False,
        )
    except FileNotFoundError as exc:
        raise CommandError(f"{program} no está disponible en el sistema") from exc
    except subprocess.TimeoutExpired as exc:
        raise CommandError(f"{program} no respondió en {timeout:g} s") from exc

    if check and result.returncode != 0:
        reason = _last_line(result.stderr) or _last_line(result.stdout) or f"código {result.returncode}"
        raise CommandError(f"{program} falló: {reason}")
    return result.stdout
