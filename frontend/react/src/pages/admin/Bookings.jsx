import { money, dateLabel } from "../../services/customerFormat";
import { StatusBadge } from "../../components/CustomerShell";
import { AdminShell, AdminTable, AdminNotice, AdminListState, AdminConfirmDialog } from "../../components/AdminShell";
import useAdminConfirm from "../../services/useAdminConfirm";
import { useState } from "react";
import api from "../../services/api";
import useApiRead from "../../services/useApiRead";
import useAdminList from "../../services/useAdminList";
import useActionLock from "../../services/useActionLock";
import { AdminListFilters, AdminListPages } from "../../components/AdminListControls";

const nextBookingStatuses = {
  pending: ["confirmed", "cancelled"],
  confirmed: ["active", "cancelled"],
  active: ["completed"],
};

function bookingStatusOptions(booking) {
  const { status: currentStatus, confirmation_expired: expired } = booking;
  const nextStatuses = nextBookingStatuses[currentStatus] ?? [];
  return [currentStatus, ...nextStatuses.filter((status) => !expired || status !== "confirmed")].map((status) => (
    <option key={status} value={status}>
      {status.charAt(0).toUpperCase() + status.slice(1)}
    </option>
  ));
}

function AdminBookings() {
  const { ask, dialogRef, finish, message } = useAdminConfirm();

  const [detailId, setDetailId] = useState(null);
  const { data: selectedBooking, loading: detailsLoading, error: detailError, reload: reloadDetail } = useApiRead(
    detailId === null ? null : `/bookings/admin/${detailId}`, "Failed to load booking details."
  );


  const list = useAdminList("/bookings/admin/all", "Failed to load bookings.", "newest");
  const { data, loading, error: loadError, reload } = list;
  const bookings = data?.items ?? [];
  const total = data?.total ?? 0;
  const action = useActionLock();
  const [actionError, setError] = useState("");
  const [success, setSuccess] = useState("");


  // =========================
  // GET ALL BOOKINGS
  // =========================

  // =========================
  // GET ONE BOOKING
  // =========================

  const viewBooking = (id) => {
    setError("");
    setDetailId(id);
    reloadDetail();
  };

  // =========================
  // UPDATE STATUS
  // =========================

  const updateBookingStatus = async (
    bookingId,
    newStatus
  ) => {
    if (!newStatus || action.pending) {
      return;
    }

    const confirmed = await ask(
      `Change this booking status to ${newStatus}?`
    );

    if (!confirmed || !action.begin()) {
      return;
    }

    try {
      setError("");
      setSuccess("");

      await api.patch(
        `/bookings/admin/${bookingId}/status`,
        null,
        {
          params: {
            booking_status: newStatus,
          },
        }
      );

      setSuccess(
        `Booking #${bookingId} updated to ${newStatus}.`
      );

      reload();

      if (selectedBooking?.id === bookingId) reloadDetail();
    } catch (error) {
      setError(
        error.response?.data?.detail ||
          "Failed to update booking status."
      );
      if (error.response?.status === 409) {
        reload();
        if (selectedBooking?.id === bookingId) reloadDetail();
      }
    } finally {
      action.finish();
    }
  };

  function statusMenu(booking) {
    return <select aria-label={`Change status for booking ${booking.id}`} value={booking.status}
      disabled={action.pending} onChange={(event) => {
        event.currentTarget.focus();
        void updateBookingStatus(booking.id, event.target.value);
      }}>{bookingStatusOptions(booking)}</select>;
  }

  return <AdminShell title="Bookings" description="Review rental requests, pickup dates, and booking status.">
    <AdminNotice error={actionError} success={success} />
    {detailId !== null && <section className="da-panel da-section da-detail" aria-label="Booking details">
      <div className="da-section-head"><h2>Booking #{detailId}</h2><button className="da-quiet" onClick={() => setDetailId(null)}>Close details</button></div>
      <AdminListState loading={detailsLoading} error={detailError} empty={!selectedBooking} reload={reloadDetail}>
        {selectedBooking && <>
          <dl className="da-description">
            <div><dt>Customer</dt><dd>{selectedBooking.customer?.full_name || `Customer #${selectedBooking.customer_id}`}</dd></div>
            <div><dt>Email</dt><dd>{selectedBooking.customer?.email || "Unavailable"}</dd></div>
            <div><dt>Phone</dt><dd>{selectedBooking.customer?.phone || "Unavailable"}</dd></div>
            <div><dt>Vehicle</dt><dd>{selectedBooking.vehicle?.name || `Vehicle #${selectedBooking.vehicle_id}`}</dd></div>
            <div><dt>Registration</dt><dd>{selectedBooking.vehicle?.registration_number || "Unavailable"}</dd></div>
            <div><dt>Pickup and return</dt><dd>{dateLabel(selectedBooking.start_date)} to {dateLabel(selectedBooking.end_date)}</dd></div>
            <div><dt>Daily rate</dt><dd>{money(selectedBooking.price_per_day)}</dd></div>
            <div><dt>Billed days</dt><dd>{selectedBooking.number_of_days}</dd></div>
            <div><dt>Total</dt><dd>{money(selectedBooking.total_amount)}</dd></div>
            <div><dt>Created</dt><dd>{dateLabel(selectedBooking.created_at)}</dd></div>
          </dl>
          {selectedBooking.confirmation_expired && <p className="de-notice de-error">Pickup has passed. This pending request can only be cancelled.</p>}
          <div className="da-actions admin-booking-detail-actions"><StatusBadge status={selectedBooking.status} />{statusMenu(selectedBooking)}</div>
        </>}
      </AdminListState>
    </section>}
    <section className="da-panel da-list">
      <div className="da-list-header"><div className="da-section-head"><h2>All bookings</h2><span aria-live="polite">{total} found</span></div>
        <AdminListFilters list={list} placeholder="Booking, customer or vehicle" statuses={["pending","confirmed","active","completed","cancelled"].map((value) => [value,value])} sorts={[["newest","Newest first"],["oldest","Oldest first"]]} /></div>
      <AdminListState loading={loading} error={loadError} empty={!bookings.length} reload={reload}>
        <AdminTable label="Bookings table"><table className="da-table"><thead><tr>{["Reference","Customer","Vehicle","Rental period","Total","Status","Actions"].map((label) => <th scope="col" key={label}>{label}</th>)}</tr></thead>
          <tbody>{bookings.map((booking) => <tr key={booking.id}>
            <td>#{booking.id}</td><td><strong>{booking.customer?.full_name || `Customer #${booking.customer_id}`}</strong><small>{booking.customer?.email}</small></td>
            <td>{booking.vehicle?.name || `Vehicle #${booking.vehicle_id}`}<small>{booking.vehicle?.registration_number}</small></td>
            <td>{dateLabel(booking.start_date)}<small>to {dateLabel(booking.end_date)}</small></td><td>{money(booking.total_amount)}</td>
            <td><StatusBadge status={booking.status} />{booking.confirmation_expired && <small>Pickup passed</small>}</td>
            <td><div className="da-row-actions"><button className="da-quiet" type="button" onClick={() => viewBooking(booking.id)}>View</button>{statusMenu(booking)}</div></td>
          </tr>)}</tbody></table></AdminTable>
      </AdminListState><AdminListPages list={list} />
    </section>
    <AdminConfirmDialog dialogRef={dialogRef} finish={finish} message={message} />
  </AdminShell>;
}

export default AdminBookings;
