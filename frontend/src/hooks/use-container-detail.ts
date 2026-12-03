"use client";

import { useEffect, useState } from "react";
import type { ContainerDetail } from "@/lib/deck/types";
import { useAuth } from "@/state";

/** Ficha de `docker inspect`, pedida al abrir la fila y al cambiar `revision`. */
export function useContainerDetail(
  name: string | null,
  revision: unknown,
): { detail: ContainerDetail | null; error: string } {
  const { api } = useAuth();
  const [detail, setDetail] = useState<ContainerDetail | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    setDetail(null);
    setError("");
    if (!api || !name) return;
    let cancelled = false;
    api<ContainerDetail>(`/api/containers/${encodeURIComponent(name)}/detail`)
      .then((data) => {
        if (!cancelled) {
          setDetail(data);
          setError("");
        }
      })
      .catch((caught: Error) => {
        if (!cancelled) setError(caught.message);
      });
    return () => {
      cancelled = true;
    };
  }, [api, name, revision]);

  return { detail, error };
}
