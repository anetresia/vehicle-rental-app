import { NavLink } from "react-router-dom";
import { SignOutButton } from "./SignOutDialog";
import { BrandLink, BrandFooter } from "./BrandShell";
import { isExpired } from "../services/session";
import { bundledVehiclePhoto } from "../services/vehiclePhotos";
import placeholder from "../assets/brand/vehicle-placeholder.jpg";
import "../customer.css";

export function CustomerShell({ children }) {
  const token = localStorage.getItem("token");
  const signedIn = token && !isExpired(token);
  const admin = signedIn && localStorage.getItem("role") === "admin";
  return <div className="de-scope dc-shell">
    <a className="dc-skip" href="#customer-main">Skip to content</a>
    <header className="de-header"><nav className="de-container dc-nav" aria-label="Customer navigation">
      <BrandLink />
      <div className="dc-nav-links">
        <NavLink to="/vehicles">Vehicles</NavLink>
        {signedIn && !admin && <><NavLink to="/my-bookings">My bookings</NavLink><NavLink to="/profile">Profile</NavLink></>}
        {admin && <NavLink to="/admin">Dashboard</NavLink>}
        {signedIn && <SignOutButton />}
        {!signedIn && <NavLink to="/login">Sign in</NavLink>}
      </div>
    </nav></header>
    <main className="de-container dc-main" id="customer-main" tabIndex={-1}>{children}</main>
    <BrandFooter accountPath={admin ? "/admin" : signedIn ? "/profile" : undefined} />
  </div>;
}

export function CustomerHeading({ label, title, children }) {
  return <header className="dc-heading">{label && <span className="dc-eyebrow">{label}</span>}
    <h1>{title}</h1>{children && <p>{children}</p>}
  </header>;
}

export function CustomerState({ title, children, busy = false, error = false }) {
  return <section className={`dc-panel dc-state${error ? " dc-state-error" : ""}`} role={error ? "alert" : "status"} aria-busy={busy}>
    <h2>{title}</h2>{children}
  </section>;
}

export function VehiclePhoto({ vehicle, className = "", eager = false, decorative = false }) {
  const photo = bundledVehiclePhoto(vehicle?.image);
  return <img className={`dc-photo ${className}`} src={photo?.src || vehicle?.image || placeholder}
    alt={!decorative && vehicle?.image ? (vehicle.name || "Rental vehicle") : ""} width="640" height="480"
    loading={eager ? "eager" : "lazy"} onError={(event) => {
      const image = event.currentTarget;
      if (image.src === new URL(placeholder, window.location.href).href) return;
      image.alt = "";
      image.src = placeholder;
    }} />;
}

export function VehiclePhotoCredit({ vehicle }) {
  const photo = bundledVehiclePhoto(vehicle?.image);
  if (!photo) return null;
  return <p className="dc-photo-credit">Representative photo by <a href={photo.source}>{photo.author}</a>
    {" ? "}<a href={photo.licenseUrl}>{photo.license}</a>{" ? Resized"}</p>;
}

export function StatusBadge({ status }) {
  const labels = { pending: "Pending confirmation", confirmed: "Confirmed", active: "Active",
    completed: "Completed", cancelled: "Cancelled", available: "Available", unavailable: "Unavailable" };
  return <span className={`dc-badge dc-status-${status || "unknown"}`}>{labels[status] ?? "Status unavailable"}</span>;
}
