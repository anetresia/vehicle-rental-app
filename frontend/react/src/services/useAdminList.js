import { useMemo, useState } from "react";
import useApiRead from "./useApiRead";

export default function useAdminList(path, fallback, defaultSort) {
  const [filters, setFilters] = useState({ search: "", status: "", sort: defaultSort });
  const [page, setPage] = useState(1);
  const statusField = {
    "/bookings/admin/all": "booking_status",
    "/vehicles/admin": "vehicle_status",
    "/users/customers": "active",
  }[path];
  const params = useMemo(() => ({
    search: filters.search.trim() || undefined,
    [statusField]: filters.status || undefined,
    sort: filters.sort,
    page,
    page_size: 12,
  }), [filters, page, statusField]);
  const result = useApiRead(path, fallback, params);

  const lastPage = Math.max(result.data?.total_pages ?? page, 1);
  const pageOutOfRange = page > lastPage;
  if (pageOutOfRange) setPage(lastPage);

  function change(name, value) {
    setFilters((previous) => ({ ...previous, [name]: value }));
    setPage(1);
  }

  return { ...result, loading: result.loading || pageOutOfRange, filters, change, page, setPage };
}
