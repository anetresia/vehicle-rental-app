import { createContext, useContext, useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { clearSession } from "../services/session";

const SignOutContext = createContext(null);

export function SignOutProvider({ children }) {
  const dialog = useRef(null);
  const cancel = useRef(null);
  const trigger = useRef(null);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    dialog.current.close();
    trigger.current = null;
  }, [location.key]);

  function open(button) {
    if (dialog.current.open) return;
    trigger.current = button;
    dialog.current.showModal();
    cancel.current.focus();
  }

  function dismiss() {
    dialog.current.close();
    trigger.current?.focus({ preventScroll: true });
    trigger.current = null;
  }

  function signOut() {
    if (!dialog.current.open) return;
    dialog.current.close();
    trigger.current = null;
    clearSession();
    navigate("/login", { replace: true });
  }

  return <SignOutContext.Provider value={open}>
    {children}
    <dialog ref={dialog} className="de-scope de-signout-dialog" id="signout-dialog"
      aria-labelledby="signout-title" aria-describedby="signout-message" onCancel={(event) => {
        event.preventDefault();
        dismiss();
      }}>
      <h2 id="signout-title">Sign out?</h2>
      <p id="signout-message">Are you sure you want to sign out of your DriveEase account?</p>
      <div className="de-signout-actions">
        <button ref={cancel} type="button" className="de-button de-signout-cancel" onClick={dismiss}>Cancel</button>
        <button type="button" className="de-button" onClick={signOut}>Sign out</button>
      </div>
    </dialog>
  </SignOutContext.Provider>;
}

export function SignOutButton({ children = "Sign out" }) {
  const open = useContext(SignOutContext);
  return <button type="button" aria-haspopup="dialog" aria-controls="signout-dialog"
    onClick={(event) => open(event.currentTarget)}>{children}</button>;
}
