import { useEffect, useMemo, useState } from "react";
import api from "./api";

export default function useApiRead(path, fallback, params) {
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState(null);
  const request = useMemo(() => ({ path, params, revision }), [path, params, revision]);

  useEffect(() => {
    if (!request.path) return;
    const controller = new AbortController();

    api.get(request.path, { params: request.params, signal: controller.signal })
      .then(
        ({ data }) => {
          if (!controller.signal.aborted) setResult({ request, data });
        },
        (error) => {
          if (!controller.signal.aborted) {
            const detail = error.response?.data?.detail;
            setResult({ request, error: typeof detail === "string" ? detail : fallback });
          }
        },
      );

    return () => controller.abort();
  }, [request, fallback]);

  const current = result?.request === request ? result : null;
  return {
    data: current?.data,
    error: current?.error ?? "",
    loading: Boolean(path) && !current,
    reload: () => setRevision((value) => value + 1),
  };
}
