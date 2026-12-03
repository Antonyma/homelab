"use client";

import { KeyValues } from "@/components/hud/key-values";
import { Meter } from "@/components/hud/meter";
import { Notice } from "@/components/hud/notice";
import { SectionHead } from "@/components/hud/section-head";
import { StatusPill } from "@/components/hud/status-pill";
import { formatAgeHours, formatDateTime, formatGb, formatMb, formatRel } from "@/lib/deck/format";
import { backupAgeLevel, SMART_LABEL, smartLevel } from "@/lib/deck/status";
import type { BackupsSnapshot, Filesystem, StorageSnapshot } from "@/lib/deck/types";
import { levelPct } from "@/lib/levels";
import { useFeed } from "@/state";

function BackupsSection({ backups }: { backups: BackupsSnapshot }) {
  const latest = backups.latest;
  const level = backups.available ? backupAgeLevel(latest?.age_hours) : "crit";

  return (
    <section aria-labelledby="backups-heading">
      <SectionHead
        id="backups-heading"
        title="COPIAS DE SEGURIDAD"
        aside={
          <StatusPill level={level}>
            {!backups.available ? "Sin destino" : latest ? `Hace ${formatAgeHours(latest.age_hours)}` : "Sin copias"}
          </StatusPill>
        }
      />
      {!backups.available ? (
        <Notice tone="error" title="No se puede leer el destino de las copias">
          {backups.error || "Revisa BACKUP_DIR y BACKUP_FALLBACK_DIR en backend/.env."}
        </Notice>
      ) : (
        <>
          {backups.using_fallback ? (
            <p className="callout">
              <strong>El HDD no estaba disponible:</strong> la última copia se guardó en la SD local.
            </p>
          ) : null}
          {latest ? (
            <KeyValues
              className="kv--grid"
              items={[
                { label: "Última copia", value: latest.name, mono: true },
                { label: "Creada", value: formatDateTime(latest.created) },
                { label: "Antigüedad", value: formatAgeHours(latest.age_hours), level },
                { label: "Tamaño", value: formatMb(latest.size_mb) },
                { label: "Destino", value: backups.destination || "—" },
                { label: "Total", value: `${backups.count} · ${formatMb(backups.size_mb)}` },
              ]}
            />
          ) : (
            <Notice tone="empty" title="Sin copias">
              El destino existe pero está vacío. Ejecuta scripts/backup-homelab.sh.
            </Notice>
          )}
          {(backups.items?.length ?? 0) > 1 ? (
            <details className="disclosure">
              <summary>Historial reciente ({backups.items?.length})</summary>
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th scope="col">Archivo</th>
                      <th scope="col">Destino</th>
                      <th scope="col">Antigüedad</th>
                      <th scope="col">Tamaño</th>
                    </tr>
                  </thead>
                  <tbody>
                    {backups.items?.map((item) => (
                      <tr key={`${item.dir}/${item.name}`}>
                        <td className="num">{item.name}</td>
                        <td>{item.destination || "—"}</td>
                        <td className="num">{formatAgeHours(item.age_hours)}</td>
                        <td className="num">{formatMb(item.size_mb)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          ) : null}
        </>
      )}
    </section>
  );
}

function FilesystemRow({ fs, isHdd }: { fs: Filesystem; isHdd: boolean }) {
  const used = fs.used_gb ?? fs.total_gb - fs.free_gb;
  return (
    <li className="fs-row">
      <span className="fs-row__mount num">
        {fs.mount}
        {fs.mount === "/" ? <span className="fs-row__tag">SD</span> : null}
        {isHdd ? <span className="fs-row__tag">HDD USB</span> : null}
      </span>
      <span className="fs-row__type">{fs.fstype || "—"}</span>
      <Meter
        className="fs-row__meter"
        label={`Uso de ${fs.mount}`}
        value={fs.percent}
        warnAt={80}
        critAt={92}
        valueText={`${Math.round(fs.percent)} % usado`}
      />
      <span className="fs-row__value num" data-level={levelPct(fs.percent, 80, 92)}>
        {Math.round(fs.percent)} %
      </span>
      <span className="fs-row__detail num">
        {formatGb(used)} / {formatGb(fs.total_gb)} · {formatGb(fs.free_gb)} libres
      </span>
    </li>
  );
}

function DisksSection({ storage }: { storage: StorageSnapshot }) {
  return (
    <section aria-labelledby="disks-heading">
      <SectionHead
        id="disks-heading"
        title="SISTEMAS DE ARCHIVOS"
        aside={
          <StatusPill level={storage.hdd.mounted ? "ok" : "warn"}>
            {storage.hdd.mounted ? "HDD montado" : "HDD sin montar"}
          </StatusPill>
        }
      />
      {!storage.hdd.mounted ? (
        <p className="callout">
          <strong>El HDD USB no está montado.</strong> Si el volumen NTFS está marcado como <em>dirty</em>, ejecuta{" "}
          <code>sudo ntfsfix /dev/sda1</code> y luego <code>sudo mount -a</code>.
        </p>
      ) : null}
      {storage.filesystems.length === 0 ? (
        <Notice tone="empty">No se detectaron sistemas de archivos.</Notice>
      ) : (
        <ul className="fs-list">
          {storage.filesystems.map((fs) => (
            <FilesystemRow key={fs.mount} fs={fs} isHdd={fs.mount === storage.hdd.mount} />
          ))}
        </ul>
      )}
    </section>
  );
}

function SmartSection({ storage, now }: { storage: StorageSnapshot; now: number }) {
  const devices = storage.smart?.devices ?? [];
  const updated = storage.smart?.updated ? Date.parse(storage.smart.updated) : Number.NaN;

  return (
    <section aria-labelledby="smart-heading">
      <SectionHead
        id="smart-heading"
        title="SALUD SMART"
        aside={
          Number.isFinite(updated) ? <span className="instrument__meta">lectura {formatRel(now - updated)}</span> : null
        }
      />
      {devices.length === 0 ? (
        <Notice tone="empty" title="Sin datos SMART">
          Programa <code>scripts/smart-snapshot.sh</code> en el cron de root para generar el informe.
        </Notice>
      ) : (
        <ul className="smart-grid">
          {devices.map((device) => {
            const level = smartLevel(device.status);
            return (
              <li key={device.device} className="smart-card" data-level={level}>
                <span className="smart-card__device num">{device.device}</span>
                <StatusPill level={level}>{SMART_LABEL[device.status] ?? device.status}</StatusPill>
                {device.detail ? <span className="smart-card__detail">{device.detail}</span> : null}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export function SystemTab() {
  const { storage, failed, fresh } = useFeed();

  if (!storage) {
    return (
      <div className="tab-body">
        {failed.storage ? (
          <Notice tone="error" title="Sin datos de almacenamiento">
            /api/storage no respondió.
          </Notice>
        ) : (
          <Notice tone="loading" rows={6} title="Leyendo discos y copias…" />
        )}
      </div>
    );
  }

  return (
    <div className="tab-body">
      <BackupsSection backups={storage.backups} />
      <DisksSection storage={storage} />
      <SmartSection storage={storage} now={fresh.storage || Date.now()} />
    </div>
  );
}
