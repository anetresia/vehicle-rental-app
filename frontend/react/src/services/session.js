export function clearSession() {
  for (const key of ["token", "role", "userName"]) {
    localStorage.removeItem(key);
  }
}

export function saveSession(token, user) {
  localStorage.setItem("role", user.role);
  localStorage.setItem("userName", user.full_name);
  localStorage.setItem("token", token);
}

export function isExpired(token) {
  try {
    const payload = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const { exp } = JSON.parse(atob(payload));
    return !Number.isFinite(exp) || exp * 1000 <= Date.now();
  } catch {
    return true;
  }
}
