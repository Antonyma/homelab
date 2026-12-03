"use client";

import { useState } from "react";
import { BezelPanel } from "@/components/hud/bezel-panel";
import { StatusPill } from "@/components/hud/status-pill";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CONTAINER_META } from "@/lib/deck/config";
import { containerLabel } from "@/lib/deck/containers";
import type { Level } from "@/lib/levels";
import { useDeck } from "./deck-provider";

type FilterType = "VISIBLES" | "TODOS" | "DETENIDOS";

const FILTERS: readonly FilterType[] = ["VISIBLES", "TODOS", "DETENIDOS"];

export function DockerTab() {
  const deck = useDeck();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<FilterType>("VISIBLES");
  const [expandedName, setExpandedName] = useState<string | null>(null);

  const allContainers = deck.containers?.items ?? [];
  const query = search.trim().toLowerCase();

  const filteredContainers = allContainers.filter((container) => {
    const label = containerLabel(container.name);
    if (
      query &&
      !`${container.name} ${label} ${container.image}`.toLowerCase().includes(query)
    ) {
      return false;
    }
    if (filter === "VISIBLES") {
      return CONTAINER_META[container.name]?.defaultVisible !== false;
    }
    if (filter === "DETENIDOS") {
      return !container.running;
    }
    return true;
  });

  const toggleLogs = (name: string) => {
    setExpandedName((current) => (current === name ? null : name));
  };

  const openLogs = (name: string) => {
    deck.setLogTarget(name);
    toggleLogs(name);
  };

  return (
    <BezelPanel className="docker-panel" aria-labelledby="docker-heading">
      <div className="docker__head">
        <h2 id="docker-heading" className="hud-label">Gestión de Contenedores</h2>
        <span className="hud-label">Actualización automática</span>
      </div>

      <div className="docker__controls flex flex-col sm:flex-row gap-3">
        <Input
          type="text"
          placeholder="Buscar contenedores..."
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          aria-label="Buscar contenedores por nombre"
          className="flex-1 min-w-0"
        />

        <div className="filter-buttons flex flex-wrap gap-2" role="group" aria-label="Filtro de contenedores">
          {FILTERS.map((option) => (
            <Button
              key={option}
              type="button"
              variant={filter === option ? "default" : "outline"}
              size="sm"
              aria-pressed={filter === option}
              onClick={() => setFilter(option)}
              className="whitespace-nowrap"
            >
              {option}
            </Button>
          ))}
        </div>

        <span className="info-pill text-xs">
          Mostrando {filteredContainers.length} de {allContainers.length} contenedores
        </span>
      </div>

      <div className="docker__list">
        {filteredContainers.map((container) => {
          const label = containerLabel(container.name);
          const icon = CONTAINER_META[container.name]?.icon ?? "▣";
          const level: Level = container.running ? "ok" : "warn";
          const expanded = expandedName === container.name;

          return (
            <div key={container.short_id || container.name} className={`docker-container ${expanded ? "expanded" : ""}`}>
              <div className="docker-header" onClick={() => toggleLogs(container.name)}>
                <div className="docker-icon" aria-hidden="true">{icon}</div>

                <div className="docker-info">
                  <div className="docker-name-row">
                    <span className="docker-name">{label}</span>
                    <span className="docker-label hud-label">{container.short_id || "—"}</span>
                  </div>

                  <div className="docker-meta">
                    <StatusPill level={level}>{container.state}</StatusPill>
                  </div>

                  <div className="docker-actions">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={(event) => {
                        event.stopPropagation();
                        openLogs(container.name);
                      }}
                      title={expanded ? "Cerrar logs" : "Ver logs"}
                    >
                      Logs
                    </Button>
                  </div>
                </div>

                <button
                  type="button"
                  className="docker-expand-toggle"
                  aria-label={expanded ? "Cerrar logs" : "Abrir logs"}
                  aria-expanded={expanded}
                  onClick={(event) => {
                    event.stopPropagation();
                    toggleLogs(container.name);
                  }}
                >
                  {expanded ? "▾" : "▸"}
                </button>
              </div>

              {expanded ? (
                <div className="docker-logs">
                  <h4 className="hud-label">Logs de {label}</h4>
                  <pre className="log-content" aria-live="polite">
                    {deck.logTarget === container.name && deck.dockerLines.length > 0
                      ? deck.dockerLines.join("\n")
                      : "Sin logs disponibles."}
                  </pre>
                </div>
              ) : null}
            </div>
          );
        })}

        {filteredContainers.length === 0 ? (
          <div className="docker-empty">
            No se encontraron contenedores que coincidan con los filtros aplicados.
          </div>
        ) : null}
      </div>

      <p className="hud-label mt-4">
        Gestión de contenedores Docker con búsqueda y filtrado en tiempo real.
      </p>
    </BezelPanel>
  );
}
