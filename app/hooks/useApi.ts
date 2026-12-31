"use client";

import { useCallback, useEffect, useState } from "react";
import { messageOf, request } from "@/lib/client";

/** Loads JSON once `enabled` is true. The old data stays visible while it reloads. */
export function useApi<T>(url: string, enabled: boolean) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    let current = true;
    request<T>(url)
      .then((d) => {
        if (!current) return;
        setData(d);
        setError("");
      })
      .catch((err) => current && setError(messageOf(err)));
    return () => {
      current = false;
    };
  }, [url, enabled, version]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);
  return { data, setData, error, loading: !data && !error, reload };
}
