import { useState } from "react";
import BrandIcon from "./BrandIcon";
import { BrandLink, BrandFooter } from "./BrandShell";

export function PasswordField({ id, autoComplete, minLength, maxLength }) {
  const [visible, setVisible] = useState(false);
  return <div className="de-password-field"><label htmlFor={id}>Password</label>
    <span className="de-password">
      <input id={id} name="password" autoComplete={autoComplete} autoCapitalize="none" required
        minLength={minLength} maxLength={maxLength} type={visible ? "text" : "password"} />
      <button type="button" aria-controls={id} aria-pressed={visible} aria-label="Show password" onClick={() => setVisible(!visible)}>
        <BrandIcon name={visible ? "eyeOff" : "eye"} />
      </button>
    </span>
  </div>;
}

export default function AuthShell({ title, children }) {
  return <div className="de-scope de-auth-scope">
    <main className="de-auth">
      <div className="de-auth-form"><BrandLink /><h1>{title}</h1>{children}</div>
      <aside className="de-auth-art" aria-hidden="true"><p>Your journey. Your way.</p></aside>
    </main>
    <BrandFooter />
  </div>;
}
