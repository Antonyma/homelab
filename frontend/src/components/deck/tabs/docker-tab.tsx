"use client";

import { Search } from "lucide-react";
import { useCallback, useDeferredValue, useMemo, useState } from "react";
import { Notice } from "@/components/hud/notice";
import { SectionHead } from "@/components/hud/section-head";
import { StatusPill } from "@/components/hud/status-pill";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useContainerAction } from "@/hooks/use-container-action";
import { useHiddenContainers } from "@/hooks/use-hidden-containers";
import {
  containerCounts,
  containerLabel,
  queryContainers,
  type ContainerFilter,
  type ContainerSort,
  type ContainerSortKey,
} from "@/lib/deck/containers";
import type { ContainerAction, ContainerItem } from "@/lib/deck/types";
import { useFeed } from "@/state";
import { DockerRow } from "./docker-row";

const FILTERS: ReadonlyArray<{ key: ContainerFilter; label: string }> = [
  { key: "visible", label: "Visibles" },
  { key: "all", label: "Todos" },
  { key: "off", label: "Detenidos" },
  { key: "hidden", label: "Ocultos" },
];

const SORTS: ReadonlyArray<{ key: ContainerSortKey; label: string }> = [
  { key: "state", label: "Estado" },
  { key: "name", label: "Nombre" },
  { key: "cpu", label: "CPU" },
  { key: "mem", label: "RAM" },
];

const DEFAULT_SORT: ContainerSort = { key: "state", dir: "asc" };

function filterCount(items: ContainerItem[], filter: ContainerFilter, hidden: ReadonlySet<string>): number {
  if (filter === "visible") return items.filter((item) => !hidden.has(item.name)).length;
  if (filter === "hidden") return items.filter((item) => hidden.has(item.name)).length;
  if (filter === "off") return items.filter((item) => !item.running).length;
  return items.length;
}

export function DockerTab() {
  const { containers, catalog } = useFeed();
  const { hidden, toggle } = useHiddenContainers(catalog);
  const { pending, run } = useContainerAction();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<ContainerFilter>("visible");
  const [sort, setSort] = useState<ContainerSort>(DEFAULT_SORT);
  const [expanded, setExpanded] = useState<string | null>(null);
  const query = useDeferredValue(search);

  const items = useMemo(() => containers?.items ?? [], [containers]);
  const visible = useMemo(
    () => queryContainers(items, { query, filter, hidden, sort, catalog }),
    [items, query, filter, hidden, sort, catalog],
  );
  const counts = containerCounts(items);

  const onToggleExpand = useCallback((name: string) => {
    setExpanded((current) => (current === name ? null : name));
  }, []);
  const onAction = useCallback(
    (name: string, action: ContainerAction) => void run(name, action, containerLabel(name, catalog)),
    [run, catalog],
  );

  const resetFilters = () => {
    setSearch("");
    setFilter("all");
  };

  let body;
  if (!containers) {
    body = <Notice tone="loading" rows={5} title="Leyendo contenedores…" />;
  } else if (!containers.available) {
    body = (
      <Notice tone="error" title="Docker no responde">
        {containers.error || "El backend no pudo consultar el motor Docker."}
      </Notice>
    );
  } else if (items.length === 0) {
    body = <Notice tone="empty" title="Sin contenedores">docker ps -a no devuelve ningún contenedor.</Notice>;
  } else if (visible.length === 0) {
    body = (
      <Notice tone="empty" title="Ningún contenedor coincide">
        Prueba con otra búsqueda o{" "}
        <button type="button" className="link-button" onClick={resetFilters}>
          muestra todos
        </button>
        .
      </Notice>
    );
  } else {
    body = (
      <ul className="docker-list" aria-label="Contenedores">
        {visible.map((item) => (
          <DockerRow
            key={item.name}
            item={item}
            meta={catalog?.containers[item.name] ?? null}
            hidden={hidden.has(item.name)}
            expanded={expanded === item.name}
            pending={pending[item.name] ?? null}
            statsAvailable={containers.stats_available !== false}
            onToggleExpand={onToggleExpand}
            onToggleHidden={toggle}
            onAction={onAction}
          />
        ))}
      </ul>
    );
  }

  return (
    <div className="tab-body">
      <SectionHead
        title="CONTENEDORES"
        aside={
          containers?.available ? (
            <StatusPill level={counts.stopped ? "warn" : "ok"}>
              {counts.running}/{counts.total} en marcha
            </StatusPill>
          ) : null
        }
      />

      <div className="toolbar">
        <label className="search">
          <Search aria-hidden="true" className="search__icon" />
          <span className="sr-only">Buscar contenedores</span>
          <Input
            type="search"
            placeholder="Buscar por nombre o imagen…"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
        <div className="chip-group" role="group" aria-label="Filtrar contenedores">
          {FILTERS.map((option) => (
            <button
              key={option.key}
              type="button"
              className="chip"
              aria-pressed={filter === option.key}
              onClick={() => setFilter(option.key)}
            >
              {option.label}
              <span className="chip__count num">{filterCount(items, option.key, hidden)}</span>
            </button>
          ))}
        </div>
        <label className="sort">
          <span className="hud-label">Orden</span>
          <select
            className="logsel"
            value={`${sort.key}:${sort.dir}`}
            onChange={(event) => {
              const [key, dir] = event.target.value.split(":") as [ContainerSortKey, ContainerSort["dir"]];
              setSort({ key, dir });
            }}
          >
            {SORTS.map((option) => (
              <option key={option.key} value={`${option.key}:${option.key === "name" || option.key === "state" ? "asc" : "desc"}`}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        {sort.key !== DEFAULT_SORT.key || sort.dir !== DEFAULT_SORT.dir || filter !== "visible" || search ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              setSearch("");
              setFilter("visible");
              setSort(DEFAULT_SORT);
            }}
          >
            Restablecer
          </Button>
        ) : null}
      </div>

      {containers?.available && containers.stats_available === false ? (
        <p className="callout">
          <strong>docker stats</strong> no respondió: CPU y RAM por contenedor no disponibles en esta lectura.
        </p>
      ) : null}

      {body}
    </div>
  );
}
