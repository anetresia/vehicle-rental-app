import { money } from "../services/customerFormat";
import { useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { firstPickupDate } from "../services/rentalDates";
import api from "../services/api";
import { isExpired } from "../services/session";
import { CustomerShell, CustomerHeading, CustomerState, VehiclePhoto, VehiclePhotoCredit, StatusBadge } from "../components/CustomerShell";
import useApiRead from "../services/useApiRead";

function VehicleDetails() {
  const { id } = useParams();
  const navigate = useNavigate();

  const { data: vehicle, loading, error, reload } = useApiRead(
    `/vehicles/${id}`, "We could not load this vehicle right now."
  );
  const { state: searchDates } = useLocation();
  const [bookingLoading, setBookingLoading] = useState(false);
  const submitting = useRef(false);
  const [bookingError, setBookingError] = useState("");
  const [uncertain, setUncertain] = useState(false);
  const [booking, setBooking] = useState(null);
  const [earliestRentalDate] = useState(firstPickupDate);
  const [bookingData, setBookingData] = useState(() => ({
    start_date: searchDates?.start_date ?? "",
    end_date: searchDates?.end_date ?? "",
  }));

  const storedToken = localStorage.getItem("token");
  const token = storedToken && !isExpired(storedToken);
  const role = localStorage.getItem("role");
  const datesComplete = Boolean(bookingData.start_date && bookingData.end_date);
  const validDates = datesComplete && bookingData.start_date >= earliestRentalDate
    && bookingData.end_date > bookingData.start_date;
  const quoteParams = useMemo(() => ({
    pickup_date: bookingData.start_date,
    return_date: bookingData.end_date,
  }), [bookingData.start_date, bookingData.end_date]);
  const {
    data: quote, loading: quoteLoading, error: quoteError, reload: reloadQuote,
  } = useApiRead(validDates && !booking ? `/vehicles/${id}/quote` : null,
    "Could not load a quote. Please try again.", quoteParams);

  const handleDateChange = (event) => {
    if (submitting.current) return;
    const { name, value } = event.target;
    setBookingData((previous) => ({ ...previous, [name]: value }));
    setBookingError("");
    setBooking(null);
  };

  const signInForBooking = () => navigate("/login", {
    state: { rentalIntent: { vehicleId: id, ...bookingData } },
  });

  const handleBooking = async (event) => {
    event.preventDefault();
    if (submitting.current || booking || uncertain) return;
    if (!token) {
      signInForBooking();
      return;
    }
    if (role !== "customer" || !validDates || !quote?.available) return;

    submitting.current = true;
    setBookingLoading(true);
    setBookingError("");
    try {
      const { data } = await api.post("/bookings", {
        vehicle_id: Number(id),
        ...bookingData,
        quoted_price_per_day: quote.price_per_day,
      });
      setBooking(data);
    } catch (error) {
      const status = error.response?.status;
      if (!status || status >= 500) {
        setUncertain(true);
        setBookingError("We could not verify the request result. Check My Bookings before sending another request.");
      } else {
        setBookingError(error.response?.data?.detail || "We could not create your booking.");
        if (status === 409 || status === 422) reloadQuote();
      }
    } finally {
      submitting.current = false;
      setBookingLoading(false);
    }
  };

  const summary = vehicle && [
    ["Category", vehicle.category], ["Transmission", vehicle.transmission], ["Fuel type", vehicle.fuel_type],
    ["Seats", vehicle.seats], ["Model year", vehicle.manufacturing_year], ["Colour", vehicle.color],
    ["Mileage", vehicle.mileage == null ? null : `${vehicle.mileage} km`],
  ].filter(([, value]) => value != null && value !== "");

  return <CustomerShell>
    <Link className="dc-text-link" to="/vehicles">Back to vehicles</Link>
    {loading ? <CustomerState title="Loading vehicle details" busy /> : !vehicle ? (
      <CustomerState title="Vehicle unavailable" error><p>{error || "Vehicle not found."}</p><button className="dc-quiet" onClick={reload}>Retry</button></CustomerState>
    ) : <>
      <CustomerHeading label={[vehicle.brand, vehicle.category].filter(Boolean).join(" / ")} title={vehicle.name} />
      <div className="dc-split dc-vehicle-detail">
        <div className="dc-panel dc-detail-photo"><VehiclePhoto vehicle={vehicle} eager /><VehiclePhotoCredit vehicle={vehicle} /></div>
        <aside className="dc-panel dc-section dc-sticky" aria-label="Rental request">
          <span className="dc-eyebrow">RENTAL REQUEST</span>
          <h2>{money(vehicle.price_per_day)} <small>/ day</small></h2>
          <StatusBadge status={vehicle.is_available && vehicle.status === "available" ? "available" : "unavailable"} />
          <form className="dc-rental-form detail-booking-form" onSubmit={handleBooking}>
            <div className="dc-date-grid">
              <label className="dc-field">Pickup date<input id="start_date" name="start_date" type="date" min={earliestRentalDate} value={bookingData.start_date} onChange={handleDateChange} required disabled={bookingLoading || uncertain} /></label>
              <label className="dc-field">Return date<input id="end_date" name="end_date" type="date" min={bookingData.start_date || earliestRentalDate} value={bookingData.end_date} onChange={handleDateChange} required disabled={bookingLoading || uncertain} /></label>
            </div>
            {datesComplete && !validDates && <p className="de-notice de-error" role="alert">Choose a future pickup date and a later return date.</p>}
            {quoteLoading && <p role="status">Checking rental availability...</p>}
            {quoteError && <div className="de-notice de-error" role="alert"><p>{quoteError}</p><button type="button" className="dc-quiet" onClick={reloadQuote}>Retry quote</button></div>}
            {quote && <div className="dc-quote" aria-live="polite">
              <h3>{quote.available ? "Rental quote" : "Unavailable for these dates"}</h3>
              <dl><div><dt>Billed days</dt><dd>{quote.number_of_days}</dd></div><div><dt>Daily rate</dt><dd>{money(quote.price_per_day)}</dd></div>
                <div className="dc-total"><dt>Total</dt><dd>{money(quote.total_amount)}</dd></div></dl>
              <p>Availability and price are checked again when you request the vehicle.</p>
            </div>}
            {bookingError && <p className="de-notice de-error" role="alert">{uncertain && <strong>Booking status unknown. </strong>}{bookingError}</p>}
            {uncertain && <Link className="dc-text-link" to="/my-bookings">Check My Bookings</Link>}
            {booking && <div className="de-notice" role="status"><strong>Request #{booking.id} is pending confirmation.</strong>
              <p>Your reservation is confirmed only after staff approval.</p><Link className="dc-text-link" to={`/my-bookings/${booking.id}`}>View Booking</Link>
            </div>}
            {!token ? <button type="button" className="de-button" onClick={signInForBooking}>Sign in to continue</button>
              : role === "admin" ? <p>Customer booking only</p>
              : !booking && <button type="submit" className="de-button" disabled={bookingLoading || uncertain || !validDates || !quote?.available}>
                {bookingLoading ? "Sending request..." : "Request this vehicle"}
              </button>}
          </form>
        </aside>
        <section className="dc-panel dc-section dc-vehicle-specifications"><h2>Vehicle specifications</h2><dl className="dc-description">
          {summary.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
        </dl></section>
      </div>
    </>}
  </CustomerShell>;
}
export default VehicleDetails;
