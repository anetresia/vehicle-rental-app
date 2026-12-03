import { useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import AuthShell, { PasswordField } from "../components/AuthShell";
import api from "../services/api";

export default function Register() {
  const navigate = useNavigate();
  const { state } = useLocation();
  const [status, setStatus] = useState({ loading: false, error: "" });
  const pending = useRef(false);

  async function register(event) {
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
    const payload = Object.fromEntries(new FormData(event.currentTarget));
    try {
      await api.post("/auth/register", payload);
      navigate("/login", { replace: true, state: {
        registered: true, email: payload.email, rentalIntent: state?.rentalIntent,
      } });
    } catch (error) {
      const detail = error.response?.data?.detail;
      setStatus({ loading: false, error: typeof detail === "string" ? detail : "Unable to create your account. Try again." });
    } finally {
      pending.current = false;
    }
  }

  return <AuthShell title="Create an account">
    <p>Send rental requests and manage your bookings in one place.</p>
    <form noValidate className="de-form" onSubmit={register} aria-busy={status.loading}>
      <label htmlFor="full_name">Full name<input id="full_name" name="full_name" autoComplete="name" minLength={2} maxLength={100} required /></label>
      <label htmlFor="register-email">Email address<input id="register-email" name="email" type="email" autoComplete="email" required /></label>
      <label htmlFor="phone">Phone number<input id="phone" name="phone" type="tel" autoComplete="tel" minLength={7} maxLength={20} required /></label>
      <PasswordField id="register-password" autoComplete="new-password" minLength={8} maxLength={128} />
      {status.error && <p className="de-notice de-error" role="alert">{status.error}</p>}
      <button className="de-button" disabled={status.loading}>{status.loading ? "Creating account…" : "Create account"}</button>
    </form>
    <p>Already have an account? <Link to="/login" state={{ rentalIntent: state?.rentalIntent }}>Sign in</Link></p>
  </AuthShell>;
}
