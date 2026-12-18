import axios, { type AxiosError, type InternalAxiosRequestConfig } from "axios";
import { ACCESS_TOKEN, REFRESH_TOKEN } from "./constants";

//const apiUrl = "/choreo-apis/awbo/backend/rest-api-be2/v1.0";

const api = axios.create({
 // baseURL: import.meta.env.VITE_API_URL ? import.meta.env.VITE_API_URL : apiUrl,
    //baseURL: "http://127.0.0.1:8000"
    //baseURL: "https://kpbackend-423a8e253858.herokuapp.com"
    baseURL: import.meta.env.VITE_API_URL
});

api.interceptors.request.use(
  (config) => {
    //const token = localStorage.getItem(ACCESS_TOKEN);
    const token = localStorage.getItem(ACCESS_TOKEN);
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// The access token lasts 2 hours (Django's ACCESS_TOKEN_LIFETIME), but a page can stay open longer;
// ProtectedRoute only renews it when a page opens. So when Django answers 401, get a new access
// token with the refresh token (1 day) and send the request again, once. Requests that fail
// together share one refresh. If the refresh is refused (expired, or the teacher logged the student
// out), go to /logout so the user signs in again instead of seeing bare 401s.
let refreshing: Promise<string> | null = null;

const refreshAccessToken = (): Promise<string> => {
  refreshing ??= (async () => {
    const refresh = localStorage.getItem(REFRESH_TOKEN);
    if (!refresh) throw new Error("No refresh token.");
    // Plain axios, not `api`: a 401 here must not come back through this interceptor.
    const res = await axios.post<{ access: string }>(`${import.meta.env.VITE_API_URL}/api/token/refresh/`, { refresh });
    localStorage.setItem(ACCESS_TOKEN, res.data.access);
    return res.data.access;
  })().finally(() => {
    refreshing = null;
  });
  return refreshing;
};

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const config = error.config as (InternalAxiosRequestConfig & { _retried?: boolean }) | undefined;
    const isTokenCall = config?.url?.includes("/api/token/");
    if (error.response?.status !== 401 || !config || config._retried || isTokenCall) {
      return Promise.reject(error);
    }
    config._retried = true;
    let access: string;
    try {
      access = await refreshAccessToken();
    } catch {
      if (window.location.pathname !== "/logout" && window.location.pathname !== "/login") {
        window.location.assign("/logout");
      }
      return Promise.reject(error);
    }
    config.headers.Authorization = `Bearer ${access}`;
    return api(config);
  }
);

export default api;
