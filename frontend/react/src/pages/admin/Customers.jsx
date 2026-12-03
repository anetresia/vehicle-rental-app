import { AdminShell, AdminTable, AdminNotice, AdminListState, AdminConfirmDialog } from "../../components/AdminShell";
import useAdminConfirm from "../../services/useAdminConfirm";
import { useState } from "react";
import api from "../../services/api";
import useApiRead from "../../services/useApiRead";
import useAdminList from "../../services/useAdminList";
import useActionLock from "../../services/useActionLock";
import { AdminListFilters, AdminListPages } from "../../components/AdminListControls";

function AdminCustomers() {
  const { ask, dialogRef, finish, message } = useAdminConfirm();

  const [detailId, setDetailId] = useState(null);
  const { data: selectedCustomer, loading: detailsLoading, error: detailError, reload: retryCustomer } = useApiRead(
    detailId === null ? null : `/users/customers/${detailId}`, "Failed to load customer details."
  );


  const list = useAdminList("/users/customers", "Failed to load customers.", "newest");
  const { data, loading, error: loadError, reload } = list;
  const customers = data?.items ?? [];
  const total = data?.total ?? 0;
  const action = useActionLock();
  const [actionError, setError] = useState("");
  const [success, setSuccess] = useState("");


  // =========================
  // GET ALL CUSTOMERS
  // =========================

  // =========================
  // GET ONE CUSTOMER
  // =========================

  const viewCustomer = (id) => {
    setError("");
    setDetailId(id);
    retryCustomer();
  };

  // =========================
  // DEACTIVATE CUSTOMER
  // =========================

  const deactivateCustomer = async (customer) => {
    if (action.pending) return;
    const confirmed = await ask(
      `Deactivate ${customer.full_name}'s account?`
    );

    if (!confirmed || !action.begin()) {
      return;
    }

    try {
      setError("");
      setSuccess("");

      await api.patch(
        `/users/customers/${customer.id}/deactivate`
      );

      setSuccess(
        "Customer account deactivated successfully."
      );

      if (
        selectedCustomer?.id === customer.id
      ) {
        setDetailId(null);
      }

      reload();
    } catch (error) {
      setError(
        error.response?.data?.detail ||
          "Failed to deactivate customer."
      );
    } finally {
      action.finish();
    }
  };

  // =========================
  // ACTIVATE CUSTOMER
  // =========================

  const activateCustomer = async (customer) => {
    if (action.pending) return;
    const confirmed = await ask(
      `Activate ${customer.full_name}'s account?`
    );

    if (!confirmed || !action.begin()) {
      return;
    }

    try {
      setError("");
      setSuccess("");

      await api.patch(
        `/users/customers/${customer.id}/activate`
      );

      setSuccess(
        "Customer account activated successfully."
      );

      if (
        selectedCustomer?.id === customer.id
      ) {
        setDetailId(null);
      }

      reload();
    } catch (error) {
      setError(
        error.response?.data?.detail ||
          "Failed to activate customer."
      );
    } finally {
      action.finish();
    }
  };

  const stateBadge = (customer) => <span className={`da-status ${customer.is_active ? "is-online" : ""}`}>{customer.is_active ? "Active" : "Inactive"}</span>;
  const accountAction = (customer) => <button type="button" className={`da-quiet customer-${customer.is_active ? "deactivate" : "activate"}-btn`}
    disabled={action.pending} onClick={(event) => {
      event.currentTarget.focus();
      void (customer.is_active ? deactivateCustomer(customer) : activateCustomer(customer));
    }}>{customer.is_active ? "Deactivate" : "Activate"}</button>;

  return <AdminShell title="Customers" description="Find customer records and manage account access.">
    <AdminNotice error={actionError} success={success} />
    {detailId !== null && <section className="da-panel da-section da-detail" aria-label="Customer details">
      <div className="da-section-head"><h2>{selectedCustomer?.full_name || "Customer details"}</h2><button className="da-quiet" onClick={() => setDetailId(null)}>Close details</button></div>
      <AdminListState loading={detailsLoading} error={detailError} empty={!selectedCustomer} reload={retryCustomer}>
        {selectedCustomer && <><dl className="da-description">
          <div><dt>Email</dt><dd>{selectedCustomer.email}</dd></div><div><dt>Phone</dt><dd>{selectedCustomer.phone || "Unavailable"}</dd></div>
          <div><dt>Role</dt><dd>{selectedCustomer.role}</dd></div><div><dt>Account status</dt><dd>{stateBadge(selectedCustomer)}</dd></div>
        </dl><div className="da-actions">{accountAction(selectedCustomer)}</div></>}
      </AdminListState>
    </section>}
    <section className="da-panel da-list">
      <div className="da-list-header"><div className="da-section-head"><h2>All customers</h2><span aria-live="polite">{total} found</span></div>
        <AdminListFilters list={list} placeholder="Name, email or phone" statuses={[["true","Active"],["false","Inactive"]]} sorts={[["newest","Newest first"],["name_asc","Name: A to Z"]]} /></div>
      <AdminListState loading={loading} error={loadError} empty={!customers.length} reload={reload}>
        <AdminTable label="Customers table"><table className="da-table"><thead><tr>{["Customer","Email","Phone","Role","Status","Actions"].map((label) => <th scope="col" key={label}>{label}</th>)}</tr></thead>
          <tbody>{customers.map((customer) => <tr key={customer.id}><td><strong>{customer.full_name}</strong></td>
            <td>{customer.email}</td><td>{customer.phone || "Unavailable"}</td><td>{customer.role}</td><td>{stateBadge(customer)}</td>
            <td><div className="da-row-actions"><button className="da-quiet" type="button" onClick={() => viewCustomer(customer.id)}>View</button>{accountAction(customer)}</div></td>
          </tr>)}</tbody></table></AdminTable>
      </AdminListState><AdminListPages list={list} />
    </section>
    <AdminConfirmDialog dialogRef={dialogRef} finish={finish} message={message} />
  </AdminShell>;
}
export default AdminCustomers;
