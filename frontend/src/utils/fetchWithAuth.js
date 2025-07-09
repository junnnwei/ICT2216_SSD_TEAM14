
import { getCsrfToken, setCsrfToken } from "./csrfStore";

const API_BASE = process.env.REACT_APP_API_BASE || ""; // or use from env vars
const isPublicRoute = (path) =>
  ["/login", "/register", "/forgotpassword", "/resetpassword", "/verifyemail", "/resend-verification"].includes(path);

export const fetchWithAuth = async (url, options = {}) => {
  const headers = {
    ...(options.headers || {}),
    ...(getCsrfToken() ? { "X-CSRF-Token": getCsrfToken() } : {}),
  };

  console.log("Using CSRF token in request:", getCsrfToken());

  let response = await fetch(url, {
    ...options,
    headers,
    credentials: "include", // ensures cookies are sent
  });

  if (response.status === 401) {
    // Try refreshing access token
    const refresh = await fetch(`${API_BASE}/refresh-token`, {
      method: "POST",
      credentials: "include",
    });
    console.log("Refresh response:", refresh);

    if (getCsrfToken()) {
      headers["X-CSRF-Token"] = getCsrfToken();
    }
    if (refresh.ok) {
      const data = await refresh.json();
      if (data.csrf_token) {
        setCsrfToken(data.csrf_token);
      }
      // Retry the original request
      response = await fetch(url, {
        ...options,
        headers,
        credentials: "include",
      });
    } else {
      try {
        await fetch(`${API_BASE}/logout`, {
          method: "POST",
          credentials: "include",
        });
        if (!isPublicRoute(window.location.pathname)) {
          window.location.href = "/login";
        }
      } catch (logoutError) {
        console.warn("⚠️ Failed to call /logout:", logoutError);
      }
      throw new Error("Session expired. Please log in again.");
    }
  }

  return response;
};