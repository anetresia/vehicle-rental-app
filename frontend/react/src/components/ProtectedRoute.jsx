import { useEffect } from "react";
import { Navigate } from "react-router-dom";
import { clearSession, isExpired } from "../services/session";

function ProtectedRoute({ children, adminOnly = false }) {
  const token = localStorage.getItem("token");
  const role = localStorage.getItem("role");
  const invalid = Boolean(token) && (isExpired(token) || !["admin", "customer"].includes(role));

  useEffect(() => {
    if (invalid && localStorage.getItem("token") === token) clearSession();
  }, [invalid, token]);

  if (!token || invalid) {
    return <Navigate to="/login" replace />;
  }

  if (adminOnly && role !== "admin") {
    return <Navigate to="/home" replace />;
  }

  return children;
}

export default ProtectedRoute;
