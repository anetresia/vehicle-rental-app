import { Link } from "react-router-dom";
import { AdminShell, AdminListState } from "../../components/AdminShell";
import BrandIcon from "../../components/BrandIcon";
import useApiRead from "../../services/useApiRead";
import { money } from "../../services/customerFormat";

const metrics = [
  ["Vehicles", "total_vehicles", "car", "/admin/vehicles"],
  ["Available vehicles", "available_vehicles", "calendar", "/admin/vehicles"],
  ["Bookings", "total_bookings", "quote", "/admin/bookings"],
  ["Customers", "total_customers", "users", "/admin/customers"],
];
const stages = ["pending", "confirmed", "active", "completed", "cancelled"];

export default function Dashboard() {
  const { data: stats, loading, error, reload } = useApiRead("/dashboard/stats", "We couldn't load the dashboard information.");
  return <AdminShell title="Dashboard" description="Fleet availability, booking status, and customer activity."
    action={<Link className="de-button" to="/admin/vehicles">Manage fleet</Link>}>
    <AdminListState loading={loading} error={error} empty={!stats} reload={reload}>
      {!!stats && <>
        <section className="da-metrics" aria-label="Overview metrics">{metrics.map(([label,key,icon,path]) =>
          <Link className="da-panel da-metric" key={key} to={path}><BrandIcon name={icon} /><span>{label}</span><strong>{stats[key] ?? "Unavailable"}</strong></Link>)}</section>
        <div className="da-dashboard-split">
          <section className="da-panel da-section"><h2>Booking status</h2><dl className="da-stage-list">
            {stages.map((stage) => <div key={stage}><dt>{stage}</dt><dd>{stats[stage + "_bookings"] ?? "Unavailable"}</dd></div>)}
          </dl><Link className="da-link" to="/admin/bookings">Manage bookings <BrandIcon name="arrow" /></Link></section>
          <section className="da-panel da-section da-value"><h2>Completed Rental Value</h2>
            <strong>{money(stats.completed_rental_value ?? stats.total_revenue)}</strong><p>Total booking amounts for completed rentals.</p>
            <div className="da-value-links"><Link to="/admin/vehicles">Manage fleet</Link><Link to="/admin/customers">Manage customers</Link></div>
          </section>
        </div>
      </>}
    </AdminListState>
  </AdminShell>;
}
