import axios from "axios";
import { clearSession } from "./session";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL?.trim().replace(/\/+$/, "") || "http://127.0.0.1:8000/api",
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("token");

  if (token && !config.headers.has("Authorization") && config.url !== "/auth/login") {
    config.headers.Authorization = `Bearer ${token}`;
  }

  return config;
});

api.interceptors.response.use(undefined, (error) => {
  const token = localStorage.getItem("token");
  const status = error.response?.status;
  const detail = error.response?.data?.detail;
  const invalidSession = status === 401 || (status === 403 && detail === "Inactive account");
  if (
    invalidSession &&
    !error.config?.sessionBootstrap &&
    error.config?.url !== "/auth/login" &&
    token &&
    error.config?.headers?.Authorization === `Bearer ${token}`
  ) {
    clearSession();
    const loginPath = `${import.meta.env.BASE_URL}login`;
    if (window.location.pathname !== loginPath) {
      window.location.replace(loginPath);
    }
  }
  if (Array.isArray(detail)) {
    error.response.data.detail = detail
      .flatMap((issue) => {
        if (typeof issue === "string") return [issue];
        if (typeof issue?.msg !== "string") return [];
        const field = Array.isArray(issue.loc) ? issue.loc.at(-1) : null;
        const label = typeof field === "string" ? field.replaceAll("_", " ") : "Input";
        return [`${label === "color" ? "Colour" : label}: ${issue.msg}`];
      })
      .join(" ");
  } else if (detail != null && typeof detail !== "string") {
    error.response.data.detail = "";
  }
  return Promise.reject(error);
});

export default api;