import { money } from "../../services/customerFormat";
import { VehiclePhoto } from "../../components/CustomerShell";
import { AdminShell, AdminTable, AdminNotice, AdminListState, AdminConfirmDialog } from "../../components/AdminShell";
import useAdminConfirm from "../../services/useAdminConfirm";
import { useState } from "react";
import api from "../../services/api";
import useAdminList from "../../services/useAdminList";
import useActionLock from "../../services/useActionLock";
import { AdminListFilters, AdminListPages } from "../../components/AdminListControls";

const emptyForm = {
  name: "",
  brand: "",
  model: "",
  manufacturing_year: "",
  registration_number: "",
  category: "",
  transmission: "automatic",
  fuel_type: "petrol",
  seats: "",
  price_per_day: "",
  image: "",
  mileage: "",
  color: "",
  is_available: true,
  status: "available",
};

function Vehicles() {
  const { ask, dialogRef, finish, message } = useAdminConfirm();

  const [formData, setFormData] = useState(emptyForm);

  const [editingId, setEditingId] = useState(null);
  const [showForm, setShowForm] = useState(false);


  const list = useAdminList("/vehicles/admin", "We could not load the fleet information.", "newest");
  const { data, loading, error: loadError, reload } = list;
  const vehicles = data?.items ?? [];
  const total = data?.total ?? 0;
  const action = useActionLock();
  const [actionError, setError] = useState("");
  const [success, setSuccess] = useState("");

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;

    setFormData({
      ...formData,
      [name]: type === "checkbox" ? checked : value,
    });
  };

  const openAddForm = () => {
    setEditingId(null);
    setFormData(emptyForm);
    setError("");
    setSuccess("");
    setShowForm(true);

    window.scrollTo({
      top: 0,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
    });
  };

  const openEditForm = (vehicle) => {
    setEditingId(vehicle.id);

    setFormData({
      name: vehicle.name || "",
      brand: vehicle.brand || "",
      model: vehicle.model || "",
      manufacturing_year:
        vehicle.manufacturing_year || "",
      registration_number:
        vehicle.registration_number || "",
      category: vehicle.category || "",
      transmission:
        vehicle.transmission || "automatic",
      fuel_type:
        vehicle.fuel_type || "petrol",
      seats: vehicle.seats || "",
      price_per_day:
        vehicle.price_per_day || "",
      image: vehicle.image || "",
      mileage: vehicle.mileage ?? "",
      color: vehicle.color || "",
      is_available:
        vehicle.is_available ?? true,
      status:
        vehicle.status || "available",
    });

    setError("");
    setSuccess("");
    setShowForm(true);

    window.scrollTo({
      top: 0,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
    });
  };

  const closeForm = () => {
    setShowForm(false);
    setEditingId(null);
    setFormData(emptyForm);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!action.begin()) return;

    try {
      setError("");
      setSuccess("");

      const payload = {
        name: formData.name,
        brand: formData.brand,
        model: formData.model,
        manufacturing_year: Number(
          formData.manufacturing_year
        ),
        registration_number:
          formData.registration_number,
        category: formData.category,
        transmission: formData.transmission,
        fuel_type: formData.fuel_type,
        seats: Number(formData.seats),
        price_per_day: formData.price_per_day,
        image: formData.image || null,
        mileage:
          formData.mileage === ""
            ? null
            : Number(formData.mileage),
        color: formData.color.trim(),
        is_available:
          formData.status === "available" && formData.is_available,
        status: formData.status,
      };

      if (editingId) {
        await api.patch(
          `/vehicles/${editingId}`,
          payload
        );

        setSuccess(
          "Fleet vehicle details updated successfully."
        );
      } else {
        await api.post(
          "/vehicles",
          payload
        );

        setSuccess(
          "New vehicle has been added to the fleet."
        );
      }

      setShowForm(false);
      setEditingId(null);
      setFormData(emptyForm);

      reload();
    } catch (error) {
      setError(
        error.response?.data?.detail ||
          "We could not save the vehicle."
      );
    } finally {
      action.finish();
    }
  };

  const handleDeactivate = async (vehicle) => {
    if (action.pending) return;
    const confirmed = await ask(
      `Mark ${vehicle.name} as inactive?`
    );

    if (!confirmed || !action.begin()) return;

    try {
      setError("");
      setSuccess("");

      await api.patch(
        `/vehicles/${vehicle.id}/deactivate`
      );

      setSuccess(
        `${vehicle.name} is inactive and cannot accept new bookings.`
      );

      reload();
    } catch (error) {
      setError(
        error.response?.data?.detail ||
          "We could not deactivate this vehicle."
      );
    } finally {
      action.finish();
    }
  };

  const handleDelete = async (vehicle) => {
    if (action.pending) return;
    const confirmed = await ask(
      `Delete ${vehicle.name}? This action cannot be undone.`
    );

    if (!confirmed || !action.begin()) return;

    try {
      setError("");
      setSuccess("");

      await api.delete(
        `/vehicles/${vehicle.id}`
      );

      setSuccess(
        "Vehicle has been permanently deleted."
      );

      reload();
    } catch (error) {
      setError(
        error.response?.data?.detail ||
          "We could not delete this vehicle."
      );
    } finally {
      action.finish();
    }
  };

  const statusOptions = ["available", "rented", "maintenance", "inactive"];
  const fields = [
    ["name","Vehicle name"], ["brand","Brand"], ["model","Model"], ["registration_number","Registration number"],
    ["manufacturing_year","Model year",{type:"number",min:1900}], ["category","Category"], ["seats","Seats",{type:"number",min:1}], ["price_per_day","Daily rate (LKR)",{type:"number",min:0.01,step:0.01}],
    ["mileage","Mileage (km)",{type:"number",min:0,step:"any"}], ["color","Colour",{minLength:2,maxLength:50,pattern:"\\s*\\S(?:.*\\S)\\s*",title:"Enter a colour with at least two characters."}], ["image","Image URL",{placeholder:"https://"}],
  ];
  const selectField = (name,label,options) => <label>{label}<select name={name} value={formData[name]} onChange={handleChange}>
    {options.map((option) => <option key={option}>{option}</option>)}</select></label>;
  const openAction = (event, callback, vehicle) => {
    event.currentTarget.focus();
    void callback(vehicle);
  };

  return <AdminShell title="Vehicle fleet" description="Maintain vehicle records, daily rates, and availability."
    action={<button type="button" className="de-button" disabled={action.pending} onClick={openAddForm}>Add vehicle</button>}>
    <AdminNotice error={showForm ? "" : actionError} success={success} />
    {showForm && <section className="da-panel da-section fleet-editor da-detail" aria-label={editingId ? "Edit vehicle" : "Add vehicle"}>
      <div className="da-section-head"><h2>{editingId ? "Edit vehicle" : "Add vehicle"}</h2><button className="da-quiet" disabled={action.pending} onClick={closeForm}>Close editor</button></div>
      <form onSubmit={handleSubmit} aria-busy={action.pending} className="da-fleet-form">
        <fieldset disabled={action.pending}><legend>Vehicle details</legend>
          <div className="da-form-grid">{fields.map(([name,label,options]) => <label key={name}>{label}<input name={name}
            value={formData[name]} onChange={handleChange} required={!["mileage","image"].includes(name)} {...options} /></label>)}
            {selectField("transmission","Transmission",["automatic","manual"])}
            {selectField("fuel_type","Fuel type",["petrol","diesel","hybrid","electric"])}
            {selectField("status","Fleet status",statusOptions)}
          </div>
          <label className="da-checkbox"><input type="checkbox" name="is_available" checked={formData.is_available} disabled={formData.status !== "available"} onChange={handleChange} /> Available for booking</label>
        </fieldset>
        <div className="da-preview"><VehiclePhoto vehicle={{ image: formData.image, name: formData.name }} /><span>Vehicle image preview</span></div>
        <AdminNotice error={actionError} />
        <div className="da-actions"><button type="button" className="da-quiet" onClick={closeForm} disabled={action.pending}>Cancel</button>
          <button type="submit" className="de-button" disabled={action.pending}>{action.pending ? "Saving..." : editingId ? "Save vehicle" : "Add vehicle"}</button></div>
      </form>
    </section>}
    <section className="da-panel da-list">
      <div className="da-list-header"><div className="da-section-head"><h2>Inventory</h2><span aria-live="polite">{total} found</span></div>
        <AdminListFilters list={list} placeholder="Name, model or registration" statusLabel="Fleet status" statuses={statusOptions.map((status) => [status, status])}
          sorts={[["newest","Newest first"],["price_asc","Price: low to high"],["price_desc","Price: high to low"]]} /></div>
      <AdminListState loading={loading} error={loadError} empty={!vehicles.length} reload={reload}>
        <AdminTable label="Fleet table"><table className="da-table"><thead><tr>{["Vehicle","Specifications","Daily rate","Fleet status","Actions"].map((label) => <th scope="col" key={label}>{label}</th>)}</tr></thead>
          <tbody>{vehicles.map((vehicle) => <tr key={vehicle.id}>
            <td><div className="da-vehicle-cell"><VehiclePhoto vehicle={vehicle} /><div><strong>{vehicle.name}</strong><small>{vehicle.registration_number}</small></div></div></td>
            <td>{vehicle.manufacturing_year} {vehicle.category}<small>{[vehicle.transmission, vehicle.fuel_type, `${vehicle.seats} seats`].join(" / ")}</small></td>
            <td>{money(vehicle.price_per_day)}</td><td><span className={`da-status${vehicle.status === "available" && vehicle.is_available ? " is-online" : ""}`}>{vehicle.status}</span>
              <small>{vehicle.status === "available" && vehicle.is_available ? "Bookable" : "Not bookable"}</small></td>
            <td><div className="da-row-actions">
              <button type="button" className="da-quiet fleet-action-edit" disabled={action.pending} onClick={() => openEditForm(vehicle)}>Edit</button>
              {vehicle.status !== "inactive" && <button type="button" className="da-quiet fleet-action-deactivate" disabled={action.pending} onClick={(event) => openAction(event,handleDeactivate,vehicle)}>Deactivate</button>}
              <button type="button" className="da-quiet da-danger fleet-action-delete" disabled={action.pending} onClick={(event) => openAction(event,handleDelete,vehicle)}>Delete</button>
            </div></td>
          </tr>)}</tbody></table></AdminTable>
      </AdminListState><AdminListPages list={list} />
    </section>
    <AdminConfirmDialog dialogRef={dialogRef} finish={finish} message={message} />
  </AdminShell>;
}
export default Vehicles;
