import { useCallback, useEffect, useState } from "react";
import { api, ApiError } from "../lib/api";

export function useApiData<T>(path: string | null, initial: T) {
  const [data, setData] = useState<T>(initial);
  const [loading, setLoading] = useState(Boolean(path));
  const [error, setError] = useState("");
  const load = useCallback(
    async (signal?: AbortSignal) => {
      if (!path) {
        setLoading(false);
        return;
      }
      setLoading(true);
      setError("");
      try {
        const response = await api.get<T>(path, signal);
        setData(response.data);
      } catch (cause) {
        if (!(cause instanceof DOMException && cause.name === "AbortError"))
          setError(
            cause instanceof ApiError ? cause.message : "Unable to load data.",
          );
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [path],
  );
  const reload = useCallback(() => load(), [load]);
  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);
  return { data, setData, loading, error, reload };
}
