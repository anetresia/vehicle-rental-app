import { useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import AuthShell, { PasswordField } from "../components/AuthShell";
import api from "../services/api";
import { saveSession } from "../services/session";

export default function Login() {
  const navigate = useNavigate();
  const { state } = useLocation();
  const [status, setStatus] = useState({ loading: false, error: "" });
  const pending = useRef(false);
  const intent = state?.rentalIntent;

  async function signIn(event) {
    event.preventDefault();
    if (pending.current) return;
    const invalid = event.currentTarget.querySelector(":invalid");
    if (invalid) {
      setStatus({ loading: false, error: invalid.validationMessage });
      invalid.focus();
      return;
    }
    pending.current = true;
    setStatus({ loading: true, error: "" });
    const fields = new FormData(event.currentTarget);
    try {
      const { data } = await api.post("/auth/login", new URLSearchParams({
        username: fields.get("email"), password: fields.get("password"),
      }));
      const { data: profile } = await api.get("/users/me", {
        headers: { Authorization: `Bearer ${data.access_token}` }, sessionBootstrap: true,
      });
      saveSession(data.access_token, profile);
      if (profile.role === "customer" && /^[1-9]\d*$/.test(String(intent?.vehicleId))) {
        navigate(`/vehicles/${intent.vehicleId}`, {
          replace: true, state: { start_date: intent.start_date, end_date: intent.end_date },
        });
      } else {
        navigate(profile.role === "admin" ? "/admin" : "/home", { replace: true });
      }
    } catch (error) {
      const detail = error.response?.data?.detail;
      setStatus({ loading: false, error: typeof detail === "string" ? detail : "Unable to sign in. Try again." });
    } finally {
      pending.current = false;
    }
  }

  return <AuthShell title="Welcome back">
    <p>{intent ? "Sign in to continue your rental request." : "Sign in to manage your DriveEase bookings."}</p>
    {state?.registered && <p className="de-notice" role="status">Account created. You can now sign in.</p>}
    <form noValidate className="de-form" onSubmit={signIn} aria-busy={status.loading}>
      <label htmlFor="email">Email address<input type="email" id="email" name="email" autoComplete="username"
        defaultValue={state?.email ?? ""} required /></label>
      <PasswordField id="password" autoComplete="current-password" />
      {status.error && <p className="de-notice de-error" role="alert">{status.error}</p>}
      <button className="de-button" disabled={status.loading}>{status.loading ? "Signing in…" : "Sign in"}</button>
    </form>
    <p>New to DriveEase? <Link to="/register" state={{ rentalIntent: intent }}>Create an account</Link></p>
  </AuthShell>;
}
