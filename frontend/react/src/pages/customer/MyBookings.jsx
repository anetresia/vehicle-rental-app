import { dateLabel, money } from "../../services/customerFormat";
import { Link } from "react-router-dom";
import { CustomerShell, CustomerHeading, CustomerState, VehiclePhoto, StatusBadge } from "../../components/CustomerShell";
import useApiRead from "../../services/useApiRead";

function MyBookings() {
  const { data: bookings = [], loading, error, reload } = useApiRead(
    "/bookings/my", "We could not load your bookings right now."
  );

  return <CustomerShell>
    <CustomerHeading label="YOUR RENTALS" title="My bookings">Track requests and review your rental history.</CustomerHeading>
    {loading ? <CustomerState title="Loading bookings" busy /> : error ? <CustomerState title="Could not load bookings" error><p>{error}</p><button className="dc-quiet" onClick={reload}>Retry</button></CustomerState>
      : !bookings.length ? <CustomerState title="No bookings yet"><p>Your rental requests will appear here.</p><Link className="de-button" to="/vehicles">Explore vehicles</Link></CustomerState>
      : <div className="dc-history">{bookings.map((booking) => <article className="dc-panel dc-history-card" key={booking.id}>
        <VehiclePhoto vehicle={booking.vehicle} />
        <div className="dc-history-copy"><div className="dc-history-top"><span className="dc-eyebrow">BOOKING #{booking.id}</span><StatusBadge status={booking.status} /></div>
        <h2>{booking.vehicle?.name || `Vehicle #${booking.vehicle_id}`}</h2>
        <p>{dateLabel(booking.start_date)} to {dateLabel(booking.end_date)}</p>
        <p>{booking.number_of_days} {booking.number_of_days === 1 ? "day" : "days"} <strong>{money(booking.total_amount)}</strong></p>
        <Link className="dc-text-link" to={`/my-bookings/${booking.id}`}>View booking</Link></div>
      </article>)}</div>}
  </CustomerShell>;
}

export default MyBookings;
