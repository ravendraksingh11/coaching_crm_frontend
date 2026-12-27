import { useEffect, useState } from "react";
import { Building2, CheckCircle2, KeyRound, LockKeyhole, ShieldCheck } from "lucide-react";
import {
  getInstituteSettings,
  updateInstituteName,
  updateInstitutePassword,
} from "../../api/institute.api";

export default function Settings() {
  const [instituteName, setInstituteName] = useState("");
  const [nameSaving, setNameSaving] = useState(false);
  const [passwordForm, setPasswordForm] = useState({ currentPassword: "", newPassword: "", confirmPassword: "" });
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    getInstituteSettings()
      .then((result) => {
        if (active) setInstituteName(result.data?.name || "");
      })
      .catch((err) => {
        if (active) setError(err.response?.data?.message || "Could not load institute settings");
      });
    return () => {
      active = false;
    };
  }, []);

  async function saveName(event) {
    event.preventDefault();
    setError("");
    setNotice("");
    setNameSaving(true);
    try {
      const result = await updateInstituteName(instituteName.trim());
      const updatedName = result.data?.name || instituteName.trim();
      setInstituteName(updatedName);
      const user = JSON.parse(localStorage.getItem("user") || "{}");
      localStorage.setItem("user", JSON.stringify({ ...user, instituteName: updatedName }));
      window.dispatchEvent(new Event("institute-name-updated"));
      setNotice("Institute name updated.");
    } catch (err) {
      setError(err.response?.data?.message || "Could not update institute name");
    } finally {
      setNameSaving(false);
    }
  }

  async function changePassword(event) {
    event.preventDefault();
    setError("");
    setNotice("");
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      setError("New password and confirmation do not match.");
      return;
    }
    setPasswordSaving(true);
    try {
      await updateInstitutePassword({
        currentPassword: passwordForm.currentPassword,
        newPassword: passwordForm.newPassword,
      });
      setPasswordForm({ currentPassword: "", newPassword: "", confirmPassword: "" });
      setNotice("Password changed successfully.");
    } catch (err) {
      setError(err.response?.data?.message || "Could not change password");
    } finally {
      setPasswordSaving(false);
    }
  }

  return (
    <div className="page settings-page institute-settings-page">
      <header className="settings-hero">
        <div>
          <span className="settings-eyebrow">INSTITUTE CONTROL CENTER</span>
          <h1>Settings</h1>
          <p>Manage your institute identity and keep your administrator account secure.</p>
        </div>
        <div className="settings-hero-badge">
          <span><ShieldCheck size={21} /></span>
          <div><small>Workspace security</small><strong>Profile &amp; access</strong></div>
        </div>
      </header>

      {error && <div className="settings-feedback error" role="alert">{error}</div>}
      {notice && (
        <div className="settings-feedback settings-feedback-success" role="status">
          <CheckCircle2 size={18} />
          {notice}
        </div>
      )}

      <div className="settings-sections">
        <section className="dashboard-card settings-card settings-panel">
          <header className="settings-panel-heading">
            <span className="settings-panel-icon identity"><Building2 size={20} /></span>
            <div>
              <span className="settings-panel-kicker">PROFILE</span>
              <h2>Institute identity</h2>
              <p>This name identifies your institute across the application.</p>
            </div>
          </header>
          <form className="settings-form settings-name-form" onSubmit={saveName}>
            <label className="settings-field">
              <span>Institute name</span>
              <input
                required
                maxLength={255}
                value={instituteName}
                onChange={(event) => setInstituteName(event.target.value)}
                placeholder="Enter your institute name"
              />
              <small>Maximum 255 characters.</small>
            </label>
            <button type="submit" disabled={nameSaving || !instituteName.trim()}>
              <Building2 size={16} />
              {nameSaving ? "Saving…" : "Save institute name"}
            </button>
          </form>
        </section>

        <section className="dashboard-card settings-card settings-panel">
          <header className="settings-panel-heading">
            <span className="settings-panel-icon security"><LockKeyhole size={20} /></span>
            <div>
              <span className="settings-panel-kicker">ACCOUNT SECURITY</span>
              <h2>Change password</h2>
              <p>Use your current password to set a new administrator password.</p>
            </div>
          </header>
          <form className="settings-form password-settings-form" onSubmit={changePassword} autoComplete="off">
            <label className="settings-field">
              <span>Current password</span>
              <input
                type="password"
                autoComplete="current-password"
                required
                value={passwordForm.currentPassword}
                onChange={(event) => setPasswordForm({ ...passwordForm, currentPassword: event.target.value })}
              />
            </label>
            <label className="settings-field">
              <span>New password</span>
              <input
                type="password"
                autoComplete="new-password"
                minLength={8}
                required
                value={passwordForm.newPassword}
                onChange={(event) => setPasswordForm({ ...passwordForm, newPassword: event.target.value })}
              />
              <small>Use at least 8 characters.</small>
            </label>
            <label className="settings-field">
              <span>Confirm new password</span>
              <input
                type="password"
                autoComplete="new-password"
                minLength={8}
                required
                value={passwordForm.confirmPassword}
                onChange={(event) => setPasswordForm({ ...passwordForm, confirmPassword: event.target.value })}
              />
            </label>
            <div className="settings-password-action">
              <button type="submit" disabled={passwordSaving}>
                <KeyRound size={16} />
                {passwordSaving ? "Updating…" : "Change password"}
              </button>
              <span><ShieldCheck size={15} /> Passwords are securely protected.</span>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}
