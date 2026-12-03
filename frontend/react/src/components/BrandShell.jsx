import { Link } from "react-router-dom";
import { SignOutButton } from "./SignOutDialog";
import { isExpired } from "../services/session";
import mark from "../assets/brand/driveease-mark.svg";

export function BrandLink() {
  return <Link className="de-brand" to="/"><img src={mark} alt="" width="36" height="36" />DriveEase<span>.</span></Link>;
}

export function BrandNav() {
  const token = localStorage.getItem("token");
  const signedIn = token && !isExpired(token);
  return <header className="de-header"><nav className="de-container de-nav" aria-label="Main navigation">
    <BrandLink />
    <Link to="/vehicles">Explore vehicles</Link>
    <a className="de-how-link" href="#how-it-works">How it works</a>
    <div className="de-nav-account">{signedIn ? <>
      {localStorage.getItem("role") === "admin" ? <Link to="/admin">Dashboard</Link> : <>
        <Link to="/my-bookings">My bookings</Link><Link to="/profile">Profile</Link>
      </>}
      <SignOutButton />
    </> : <Link className="de-button de-small" to="/login">Sign in</Link>}</div>
  </nav></header>;
}

export function BrandFooter({ accountPath } = {}) {
  return <footer className="de-footer"><div className="de-container de-footer-row">
    <BrandLink /><nav aria-label="Footer navigation"><Link to="/vehicles">Explore vehicles</Link> <Link to={accountPath || "/login"}>{accountPath ? "Account" : "Sign in"}</Link></nav>
    <small>&copy; {new Date().getFullYear()} DriveEase</small>
  </div></footer>;
}
