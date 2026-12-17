import axios from "axios";

const API_BASE = import.meta.env.VITE_API_BASE_URL || "/api";

export const api = axios.create({
  baseURL: API_BASE,
  timeout: 30000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("ef_access_token");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (res) => res,
  async (error) => {
    const original = error.config;
    if (error.response?.status === 401 && !original._retry) {
      const refresh = localStorage.getItem("ef_refresh_token");
      if (refresh) {
        original._retry = true;
        try {
          const resp = await axios.post(`${API_BASE}/auth/refresh`, { refresh_token: refresh });
          const newToken = resp.data.access_token;
          localStorage.setItem("ef_access_token", newToken);
          original.headers.Authorization = `Bearer ${newToken}`;
          return api(original);
        } catch {
          localStorage.removeItem("ef_access_token");
          localStorage.removeItem("ef_refresh_token");
        }
      }
    }
    return Promise.reject(error);
  }
);

export function formatApiError(err: any): string {
  const detail = err?.response?.data?.detail;
  if (typeof detail === "string") return detail;
  if (detail && typeof detail === "object") {
    if (detail.message) return detail.message;
    if (Array.isArray(detail)) {
      return detail.map((d: any) => d.msg || JSON.stringify(d)).join("; ");
    }
  }
  return err?.response?.data?.message || err?.message || "Unexpected request error";
}
