import { dateLabel, money } from "../../services/customerFormat";
import { useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import api from "../../services/api";
import useActionLock from "../../services/useActionLock";
import { CustomerShell, CustomerHeading, CustomerState, VehiclePhoto, StatusBadge } from "../../components/CustomerShell";
import useApiRead from "../../services/useApiRead";

function BookingDetails() {
  const { id } = useParams();
  const cancelDialog = useRef(null);

  const { data: booking, loading, error: loadError, reload } = useApiRead(
    `/bookings/my/${id}`, "Failed to load booking details."
  );
  const { pending: cancelLoading, begin, finish } = useActionLock();

  const [actionError, setError] = useState("");
  const [message, setMessage] = useState("");

  const handleCancel = async () => {
    if (!begin()) return;
    cancelDialog.current?.close();

    try {
      setError("");
      setMessage("");

      await api.patch(
        `/bookings/my/${id}/cancel`
      );

      setMessage(
        "Your booking has been cancelled successfully."
      );

      reload();
    } catch (error) {
      setError(
        error.response?.data?.detail ||
          "Failed to cancel booking."
      );
    } finally {
      finish();
    }
  };

  return <CustomerShell>
    <Link className="dc-text-link" to="/my-bookings">Back to My Bookings</Link>
    <CustomerHeading label="YOUR RENTALS" title={`Booking #${id}`} />
    {loading ? <CustomerState title="Loading booking details" busy /> : !booking ? <CustomerState title="Booking unavailable" error><p>{loadError || "Booking not found."}</p><button className="dc-quiet" onClick={reload}>Retry</button></CustomerState>
    : <>
      {message && <p className="de-notice" role="status">{message}</p>}
      <div className="dc-split dc-booking-detail">
        <div className="dc-detail-content">
          <article className="dc-panel dc-detail-photo"><VehiclePhoto vehicle={booking.vehicle} eager />
            <div className="dc-section"><h2>{booking.vehicle?.name || `Vehicle #${booking.vehicle_id}`}</h2>
              <p>{[booking.vehicle?.category, booking.vehicle?.transmission, booking.vehicle?.fuel_type].filter(Boolean).join(" / ")}</p>
            </div></article>
          <section className="dc-panel dc-section"><h2>Rental period</h2><dl className="dc-description">
            <div><dt>Pickup</dt><dd>{dateLabel(booking.start_date)}</dd></div>
            <div><dt>Return</dt><dd>{dateLabel(booking.end_date)}</dd></div>
          </dl></section>
        </div>
        <aside className="dc-panel dc-section dc-sticky" aria-label="Booking summary">
          <StatusBadge status={booking.status} /><h2>Rental summary</h2>
          <dl className="dc-quote"><div><dt>Billed days</dt><dd>{booking.number_of_days ?? "Unavailable"}</dd></div>
            <div><dt>Daily rate</dt><dd>{money(booking.price_per_day)}</dd></div>
            <div className="dc-total"><dt>Total</dt><dd>{money(booking.total_amount)}</dd></div></dl>
          {actionError && <p className="de-notice de-error" role="alert">{actionError}</p>}
          {["pending", "confirmed"].includes(booking.status) && <button type="button" className="dc-quiet dc-danger"
            disabled={cancelLoading} onClick={(event) => {
              event.currentTarget.focus();
              cancelDialog.current?.showModal();
            }}>{cancelLoading ? "Cancelling..." : "Cancel Booking"}</button>}
        </aside>
      </div>
      <dialog className="dc-dialog dc-panel" ref={cancelDialog} aria-labelledby="cancel-title" aria-describedby="cancel-copy">
        <h2 id="cancel-title">Cancel booking #{id}?</h2>
        <p id="cancel-copy">This will cancel your rental request.</p>
        <div className="dc-actions">
          <form method="dialog"><button type="submit" className="dc-quiet" autoFocus>Keep booking</button></form>
          <button type="button" className="de-button" disabled={cancelLoading} onClick={handleCancel}>Confirm cancellation</button>
        </div>
      </dialog>
    </>}
  </CustomerShell>;
}

export default BookingDetails;
