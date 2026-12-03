import { StatusPill, StatReadout } from "@/components/hud";
import type { StorageSnapshot } from "@/lib/deck/types";
import type { Level } from "@/lib/levels";
import { LEVEL_LABEL } from "@/lib/levels";

export function SistemaTab({ storage }: { storage: StorageSnapshot | null }) {
  if (!storage) return <div className="text-muted-foreground">Cargando sistema...</div>;

  const backups = storage.backups;
  // Usar filesystems como discos adicionales (propiedad real de StorageSnapshot)
  const disks = storage.filesystems || [];

  return (
    <div className="space-y-6">
      {/* Copias */}
      <section>
        <h3 className="text-sm font-medium mb-3 flex items-center gap-2">
          <span className="text-lg">💾</span>
          COPIAS Y DISCOS
        </h3>

        {/* Último backup */}
        {backups && backups.latest ? (
          <div className="p-4 bg-card rounded-lg border mb-4">
            <h4 className="text-sm font-medium mb-2 flex items-center gap-2">
              <span className="text-lg">📦</span>
              Último .tar.gz
            </h4>
            <div className="space-y-3">
              <div className="flex justify-between items-start">
                <div>
                  <p className="font-medium text-sm">{backups.latest.name}</p>
                  <p className="text-xs text-muted-foreground mt-1">
                    {backups.latest.size_mb !== null ? formatFileSize(backups.latest.size_mb) + " MB" : "—"} · {formatDate(backups.latest.created || "")}
                  </p>
                </div>
              </div>
            </div>
          </div>
        ) : backups && (
          <div className="p-4 bg-card rounded-lg border mb-4">
            <h4 className="text-sm font-medium mb-2 flex items-center gap-2">
              <span className="text-lg">📦</span>
              Último .tar.gz
            </h4>
            <p className="text-sm text-muted-foreground">No hay backups disponibles</p>
          </div>
        )}

        {/* Capacidad SD Card */}
        {backups && storage.hdd.mount ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
            <div className="p-4 bg-card rounded-lg border">
              <h4 className="text-sm font-medium mb-3 flex items-center gap-2">
                <span className="text-lg">💿</span>
                SD Card
              </h4>
              <StatReadout value={storage.hdd.mount ? 0 : 100} label="Uso" />
              <p className="text-xs text-muted-foreground mt-1">
                {formatFileSize(0)} / {formatFileSize((storage.filesystems.find(f => f.mount === "/")?.total_gb ?? 0) * 1024 ** 3)}
              </p>
            </div>

            {/* USB HDD si está montado */}
            {storage.hdd.mount && (
              <div className="p-4 bg-card rounded-lg border">
                <h4 className="text-sm font-medium mb-3 flex items-center gap-2">
                  <span className="text-lg">📀</span>
                  USB HDD
                </h4>
                <div className="space-y-2">
                  <StatReadout value={0} label="Uso" />
                  <p className="text-xs text-muted-foreground mt-1">
                    {formatFileSize(0)} / {formatFileSize((storage.filesystems.find(f => f.mount === storage.hdd.mount)?.total_gb ?? 0) * 1024 ** 3)}
                  </p>
                </div>
              </div>
            )}
          </div>
        ) : null}

        {/* Estado SMART */}
        {storage.smart_available && storage.smart?.devices ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {storage.smart.devices.map((device) => {
              const level: Level =
                device.status === "PASSED"
                  ? "ok"
                  : device.status === "UNSUPPORTED"
                    ? "stale"
                    : "crit";
              return (
                <div key={device.device} className={`p-4 rounded-lg border ${level === "ok" ? "bg-card" : "bg-destructive/10 border-destructive/50"}`}>
                  <h4 className="text-sm font-medium mb-2 flex items-center gap-2">
                    <span>{device.device}</span>
                    <StatusPill level={level}>
                      <span className="ml-1">{device.status} · {LEVEL_LABEL[level]}</span>
                    </StatusPill>
                  </h4>
                </div>
              );
            })}
          </div>
        ) : null}
      </section>

      {/* Discos */}
      <section className="p-4 bg-card rounded-lg border">
        <h3 className="text-sm font-medium mb-3 flex items-center gap-2">
          <span className="text-lg">🖥️</span>
          Discos Detectados
        </h3>
        {disks?.length ? (
          <div className="space-y-2">
            {disks.map((disk) => (
              <div key={disk.mount} className="flex items-center justify-between p-3 bg-muted/50 rounded hover:bg-muted transition-colors">
                <div className="flex items-center gap-3">
                  <span className="font-mono text-sm">{disk.mount}</span>
                  <span className="text-xs text-muted-foreground">{disk.fstype || "—"}</span>
                </div>
                <div className="flex items-center gap-4">
                  <StatReadout value={disk.percent} label="used" />
                  <span className="text-xs text-muted-foreground">{formatFileSize(disk.free_gb * 1024 ** 3)} / {formatFileSize(disk.total_gb * 1024 ** 3)}</span>
                  <StatusPill level={(disk.percent > 90 ? "crit" : disk.percent > 70 ? "warn" : "ok") as Level} children={<span className="ml-1">{LEVEL_LABEL[(disk.percent > 90 ? "crit" : disk.percent > 70 ? "warn" : "ok") as Level]}</span>} />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">No se detectaron discos adicionales</p>
        )}
      </section>
    </div>
  );
}

// Helpers para formateo
function formatFileSize(bytes: number): string {
  if (!bytes) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + " " + sizes[i];
}

function formatDate(timestamp: string): string {
  try {
    return new Date(timestamp).toLocaleString();
  } catch {
    return timestamp;
  }
}
