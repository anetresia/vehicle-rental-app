import { useState } from "react";
import { CustomerShell, CustomerHeading, CustomerState } from "../../components/CustomerShell";
import api from "../../services/api";
import useApiRead from "../../services/useApiRead";

function Profile() {
  const { data: profile, loading, error: loadError, reload } = useApiRead(
    "/users/me", "We couldn't load your account information."
  );
  const [draft, setFormData] = useState(null);
  const formData = draft ?? {
    full_name: profile?.full_name ?? "",
    email: profile?.email ?? "",
    phone: profile?.phone ?? "",
  };
  const [saving, setSaving] = useState(false);
  const [actionError, setError] = useState("");
  const error = actionError || loadError;
  const [success, setSuccess] = useState("");

  const resetForm = () => {
    setFormData(null);
    setError("");
    setSuccess("");
    reload();
  };

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value,
    });
  };

  const handleUpdate = async (e) => {
    e.preventDefault();
    if (saving) return;

    try {
      setSaving(true);
      setError("");
      setSuccess("");

      const response = await api.patch("/users/me", {
        full_name: formData.full_name,
        phone: formData.phone,
      });

      setFormData({
        full_name: response.data.full_name || "",
        email: response.data.email || "",
        phone: response.data.phone || "",
      });

      localStorage.setItem(
        "userName",
        response.data.full_name
      );

      setSuccess("Your account information has been updated.");
      reload();
    } catch (error) {
      setError(
        error.response?.data?.detail ||
          "We couldn't update your profile."
      );
    } finally {
      setSaving(false);
    }
  };

  return <CustomerShell>
    <CustomerHeading label="YOUR ACCOUNT" title="Profile">Manage your contact information for rental requests.</CustomerHeading>
    {loading ? <CustomerState title="Loading your profile" busy /> : !profile ? (
      <CustomerState title="Could not load your profile" error><p>{loadError}</p><button className="dc-quiet" onClick={reload}>Retry</button></CustomerState>
    ) : <div className="dc-profile">
      <aside className="dc-panel dc-section dc-account"><div className="dc-avatar" aria-hidden="true">{formData.full_name.charAt(0).toUpperCase()}</div>
        <h2>{profile.full_name}</h2><p>{profile.email}</p></aside>
      <section className="dc-panel dc-section"><h2>Contact details</h2>
        <form className="de-form" onSubmit={handleUpdate} aria-busy={saving}>
          <label className="dc-field">Full name<input id="full_name" name="full_name" value={formData.full_name} onChange={handleChange} autoComplete="name" required minLength={2} maxLength={100} /></label>
          <label className="dc-field">Email address<input id="email" type="email" value={formData.email} readOnly aria-describedby="profile-email-help" /></label>
          <p id="profile-email-help">Your sign-in email is read-only.</p>
          <label className="dc-field">Phone number<input id="phone" name="phone" type="tel" autoComplete="tel" value={formData.phone} onChange={handleChange} required minLength={7} maxLength={20} /></label>
          {error && <p className="de-notice de-error" role="alert">{error}</p>}
          {success && <p className="de-notice" role="status">{success}</p>}
          <div className="dc-actions"><button className="dc-quiet" type="button" onClick={resetForm} disabled={saving}>Reset changes</button>
            <button type="submit" className="de-button" disabled={saving}>{saving ? "Saving..." : "Save changes"}</button></div>
        </form>
      </section>
    </div>}
  </CustomerShell>;
}

export default Profile;
