export function AdminListFilters({ list, placeholder, statuses, sorts, statusLabel = "Status" }) {
  return (
    <div className="admin-booking-filters">
      <input type="search" aria-label="Search" placeholder={placeholder} value={list.filters.search}
        onChange={(event) => list.change("search", event.target.value)} />
      <select aria-label={statusLabel} value={list.filters.status}
        onChange={(event) => list.change("status", event.target.value)}>
        <option value="">All statuses</option>
        {statuses.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
      <select aria-label="Sort order" value={list.filters.sort}
        onChange={(event) => list.change("sort", event.target.value)}>
        {sorts.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
    </div>
  );
}

export function AdminListPages({ list }) {
  if (!list.data || (list.data.total_pages <= 1 && list.page === 1)) return null;

  return (
    <nav className="da-pagination" aria-label="Results pages">
      <button type="button" onClick={() => list.setPage(list.page - 1)} disabled={list.page === 1}>
        Previous page
      </button>
      <span>Page {list.page} of {Math.max(list.data.total_pages, 1)}</span>
      <button type="button" onClick={() => list.setPage(list.page + 1)}
        disabled={list.page >= list.data.total_pages}>
        Next page
      </button>
    </nav>
  );
}
