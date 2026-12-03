import { money } from "../services/customerFormat";
import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { firstPickupDate } from "../services/rentalDates";
import { CustomerShell, CustomerHeading, CustomerState, VehiclePhoto, StatusBadge } from "../components/CustomerShell";
import BrandIcon from "../components/BrandIcon";
import useApiRead from "../services/useApiRead";

const emptyFilters = {
  search: "",
  category: "",
  brand: "",
  transmission: "",
  fuel_type: "",
  max_price: "",
  available_only: false,
  pickup_date: "",
  return_date: "",
  sort: "newest",
};

function Vehicles() {
  const [searchParams] = useSearchParams();
  const category = searchParams.get("category") ?? "";
  const [filters, setFilters] = useState(() => ({ ...emptyFilters, category }));
  const [appliedFilters, setAppliedFilters] = useState(() => ({ sort: "newest", ...(category && { category }) }));
  const [page, setPage] = useState(1);
  const [filterError, setFilterError] = useState("");
  const [earliestPickup] = useState(firstPickupDate);
  const params = useMemo(() => ({ ...appliedFilters, page, page_size: 12 }), [appliedFilters, page]);
  const { data, loading, error, reload } = useApiRead(
    "/vehicles", "We couldn't load the vehicles right now.", params
  );
  const vehicles = data?.items ?? [];
  const total = data?.total ?? 0;

  const handleChange = (event) => {
    const { name, value, type, checked } = event.target;
    setFilterError("");
    setFilters((previous) => ({
      ...previous,
      [name]: type === "checkbox" ? checked : value,
    }));
  };

  const handleSearch = (event) => {
    event.preventDefault();
    if ((filters.pickup_date || filters.return_date)
        && (!filters.pickup_date || !filters.return_date || filters.return_date <= filters.pickup_date)) {
      setFilterError("Choose both dates and select a return date after the pickup date.");
      return;
    }
    setFilterError("");
    setPage(1);
    setAppliedFilters(Object.fromEntries(
      Object.entries(filters).filter(([, value]) => Boolean(value))
    ));
  };

  const clearFilters = () => {
    setFilters(emptyFilters);
    setFilterError("");
    setPage(1);
    setAppliedFilters({ sort: "newest" });
  };

  function field(name, label, extra = {}) {
    return <label className="dc-field">{label}<input id={`vehicle-${name.replaceAll("_", "-")}`}
      name={name} value={filters[name]} onChange={handleChange} {...extra} /></label>;
  }

  return <CustomerShell>
    <CustomerHeading label="THE FLEET" title="Find your next drive">
      Search the fleet or enter your rental dates to check availability.
    </CustomerHeading>
    <form className="dc-panel dc-filter" onSubmit={handleSearch} aria-label="Vehicle filters">
      <div className="dc-filter-grid">
        {field("search", "Search vehicles", { type: "search", placeholder: "Name or model" })}
        {field("category", "Category", { placeholder: "Any category" })}
        {field("pickup_date", "Pickup date", { type: "date", min: earliestPickup })}
        {field("return_date", "Return date", { type: "date", min: filters.pickup_date || earliestPickup })}
      </div>
      <div className="dc-filter-tools">
        <details><summary>More filters</summary><div className="dc-extra-grid">
          {field("brand", "Brand")}
          <label className="dc-field">Transmission<select name="transmission" value={filters.transmission} onChange={handleChange}>
            <option value="">Any transmission</option><option value="automatic">Automatic</option><option value="manual">Manual</option>
          </select></label>
          <label className="dc-field">Fuel type<select name="fuel_type" value={filters.fuel_type} onChange={handleChange}>
            <option value="">Any fuel type</option>{["petrol","diesel","hybrid","electric"].map((fuel) => <option key={fuel}>{fuel}</option>)}
          </select></label>
          {field("max_price", "Max daily price (LKR)", { type: "number", min: 1, step: "any" })}
          <label className="dc-check"><input type="checkbox" name="available_only" checked={filters.available_only} onChange={handleChange} /> Show available vehicles only</label>
        </div></details>
        <label className="dc-field dc-sort">Sort vehicles<select id="vehicle-sort" name="sort" value={filters.sort} onChange={handleChange}>
          <option value="newest">Newest vehicles</option><option value="price_asc">Price: low to high</option><option value="price_desc">Price: high to low</option>
        </select></label>
        <div className="dc-actions"><button type="button" className="dc-quiet" onClick={clearFilters}>Reset filters</button>
          <button className="de-button" type="submit">Search vehicles <BrandIcon name="arrow" /></button></div>
      </div>
      {filterError && <p className="de-notice de-error" role="alert">{filterError}</p>}
    </form>
    <div className="dc-results"><h2>Vehicles</h2><p aria-live="polite">{loading ? "Loading vehicles..." : error ? "Results unavailable" : `${total} ${total === 1 ? "vehicle" : "vehicles"} found`}</p></div>
    {error ? <div className="vehicles-error-box"><CustomerState title="Could not load vehicles" error><p>{error}</p><button className="dc-quiet" onClick={reload}>Retry</button></CustomerState></div>
      : loading ? <div role="status" aria-label="Loading vehicles" className="dc-card-grid">{[1,2,3].map((id) => <div key={id} className="de-skeleton" />)}</div>
      : !vehicles.length ? <div className="vehicles-empty-state"><CustomerState title="No vehicles found"><p>Try changing your filters or rental dates.</p><button type="button" className="dc-quiet" onClick={clearFilters}>Reset filters</button></CustomerState></div>
      : <div className="dc-card-grid">{vehicles.map((vehicle) => <article key={vehicle.id} className="dc-panel dc-vehicle-card">
        <div className="dc-image-wrap"><VehiclePhoto vehicle={vehicle} /><StatusBadge status={vehicle.is_available && vehicle.status === "available" ? "available" : "unavailable"} /></div>
        <div className="dc-card-body">
          <span className="dc-eyebrow">{vehicle.category}</span><h3>{vehicle.name}</h3>
          <ul className="dc-spec-list"><li>{vehicle.transmission}</li><li>{vehicle.fuel_type}</li><li>{vehicle.seats} seats</li></ul>
          <div className="dc-card-foot"><p><strong>{money(vehicle.price_per_day)}</strong><small> / day</small></p>
            <Link className="vehicle-details-link dc-text-link" to={`/vehicles/${vehicle.id}`}
              state={{ start_date: appliedFilters.pickup_date, end_date: appliedFilters.return_date }}>Explore vehicle <BrandIcon name="arrow" /></Link></div>
        </div>
      </article>)}</div>}
    {data && (data.total_pages > 1 || page > 1) && <nav className="dc-pagination" aria-label="Vehicle result pages">
      <button className="dc-quiet" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous page</button>
      <span>Page {page} of {Math.max(data.total_pages, 1)}</span>
      <button className="dc-quiet" disabled={page >= data.total_pages} onClick={() => setPage(page + 1)}>Next page</button>
    </nav>}
  </CustomerShell>;
}

export default Vehicles;
