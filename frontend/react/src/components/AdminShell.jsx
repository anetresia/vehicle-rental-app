import { NavLink, Link } from "react-router-dom";
import { BrandLink } from "./BrandShell";
import BrandIcon from "./BrandIcon";
import { SignOutButton } from "./SignOutDialog";
import { useEffect, useRef, useState } from "react";
import "../admin.css";

const destinations = [
  ["/admin", "Overview", "dashboard"],
  ["/admin/vehicles", "Fleet", "car"],
  ["/admin/bookings", "Bookings", "calendar"],
  ["/admin/customers", "Customers", "users"],
];

function AdminNavigation() {
  return <>
    <BrandLink />
    <nav aria-label="Administration" className="da-navigation">
      {destinations.map(([path, label, icon]) => <NavLink key={path} to={path} end={path === "/admin"}>
        <BrandIcon name={icon} /><span>{label}</span>
      </NavLink>)}
    </nav>
    <div className="da-sidebar-footer">
      <Link to="/">Public site <BrandIcon name="upRight" /></Link>
      <SignOutButton>Sign out <BrandIcon name="arrow" /></SignOutButton>
    </div>
  </>;
}

export function AdminShell({ title, description, action, children }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const drawer = useRef(null);
  const drawerButton = useRef(null);
  const name = localStorage.getItem("userName") || "Administrator";

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 769px)");
    function closeOnDesktop(event) {
      if (event.matches) drawer.current?.close();
    }
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, []);

  function closeDrawer() {
    setMenuOpen(false);
    if (drawerButton.current?.getClientRects().length) drawerButton.current.focus();
    else document.getElementById("admin-main")?.focus();
  }

  return <div className="de-scope da-shell">
    <a className="da-skip" href="#admin-main">Skip to workspace</a>
    <aside className="da-sidebar"><AdminNavigation /></aside>
    <dialog id="admin-navigation-drawer" ref={drawer} className="da-drawer" aria-label="Administration navigation"
      onClose={closeDrawer} onClick={(event) => {
        if (event.target === event.currentTarget || event.target.closest("a")) drawer.current.close();
      }}>
      <div className="da-drawer-content">
        <button type="button" className="da-mobile-close" aria-label="Close navigation" autoFocus
          onClick={() => drawer.current.close()}>&times;</button>
        <AdminNavigation />
      </div>
    </dialog>
    <main id="admin-main" tabIndex={-1} className="da-main">
      <div className="da-account-bar">
        <button type="button" className="da-mobile-menu" aria-label="Open navigation" ref={drawerButton} aria-expanded={menuOpen}
          aria-controls="admin-navigation-drawer" onClick={() => {
            drawer.current.showModal();
            drawer.current.querySelector(".da-mobile-close").focus();
            setMenuOpen(true);
          }}>☰</button>
        <span>Administration</span>
        <span className="da-identity"><span className="da-avatar" aria-hidden="true">{name.charAt(0).toUpperCase()}</span>{name}</span>
      </div>
      <header className="da-heading"><div><h1>{title}</h1><p>{description}</p></div>{action}</header>
      {children}
    </main>
  </div>;
}

export function AdminTable({ label, children }) {
  return <div className="admin-table-wrapper da-table-region" tabIndex={0} role="region" aria-label={label}>{children}</div>;
}

export function AdminNotice({ error, success }) {
  return <>{error && <p className="de-notice de-error da-notice" role="alert">{error}</p>}
    {success && <p className="de-notice da-notice" role="status">{success}</p>}</>;
}

export function AdminListState({ loading, error, empty, reload, children }) {
  if (loading) return <p className="da-empty" role="status">Loading records...</p>;
  if (error) return <div className="da-empty"><p>{error}</p><button type="button" className="da-quiet" onClick={reload}>Retry results</button></div>;
  if (empty) return <p className="da-empty">No records match these filters.</p>;
  return children;
}

export function AdminConfirmDialog({ dialogRef, message, finish }) {
  return <dialog className="da-dialog" ref={dialogRef} aria-labelledby="admin-confirm-title"
    aria-describedby="admin-confirm-body" onCancel={(event) => {
      event.preventDefault();
      finish(false);
    }}>
    <h2 id="admin-confirm-title">Confirm action</h2>
    <p id="admin-confirm-body">{message}</p>
    <div className="da-actions">
      <button type="button" className="da-quiet" autoFocus onClick={() => finish(false)}>Go back</button>
      <button type="button" className="de-button" onClick={() => finish(true)}>Confirm</button>
    </div>
  </dialog>;
}
