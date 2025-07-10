import { useState, useEffect, useRef, useCallback } from "react";
import "./App.css";
import MainChatPage from "./pages/MainChatPage";
import RegisterPage from "./pages/RegisterPage";
import LoginPage from "./pages/LoginPage";
import ResetPasswordPage from "./pages/ResetPasswordPage";
import ForgotPasswordPage from "./pages/ForgotPasswordPage";
import AdminPage from "./pages/AdminPage";
import VerifyEmailPage from "./pages/VerifyEmailPage";
import TOTPSetup from "./pages/TOTPSetup";
import TOTPVerify from "./pages/TOTPVerify";
import ResendVerificationPage from "./pages/ResendVerificationPage";
import VaultSetup from "./pages/VaultSetup";
import VaultUnlock from "./components/VaultUnlock";
import AdminLogsPage from "./pages/AdminLogsPage";
import PaymentSuccess from "./components/PaymentSuccess";
import { setCsrfToken } from "./utils/csrfStore";
import PropTypes from "prop-types";

import { useLocation, Routes, Route, Navigate, Outlet } from "react-router-dom";
import axios from "axios";
import { fetchWithAuth } from "./utils/fetchWithAuth";
import LoadingSpinner from "./components/LoadingSpinner";

function App() {
  const [isFullyAuthenticated, setIsFullyAuthenticated] = useState(false);
  const [setShouldRedirectToLogin] = useState(false);
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  const [userId, setUserId] = useState(null);
  const [userIsPremium, setUserIsPremium] = useState(false);
  const [userIsAdmin, setUserIsAdmin] = useState(false);
  const [setupToken, setSetupToken] = useState(null);
  const [totpToken, setTotpToken] = useState(null);
  const [vaultKeys, setVaultKeys] = useState(null);

  // interaction tracking
  const INACTIVITY_LIMIT = 15 * 60 * 1000; // 15 mins
  const LOGOUT_GRACE_PERIOD = 5 * 60 * 1000; // 5 mins

  const location = useLocation();
  const isChatPage = ["/chat", "/admin", "/admin/logs"].includes(
    location.pathname
  );

  const [showInactivityModal, setShowInactivityModal] = useState(false);
  const inactivityTimerRef = useRef(null);
  const logoutTimerRef = useRef(null);

  const API_BASE = process.env.REACT_APP_API_BASE;

  const isPublicRoute = (path) =>
    [
      "/login",
      "/register",
      "/forgotpassword",
      "/resetpassword",
      "/verifyemail",
      "/resend-verification",
    ].includes(path);

  useEffect(() => {
    fetch("/refresh-token", { method: "POST", credentials: "include" })
      .then((res) => res.json())
      .then((data) => {
        if (data.csrf_token) setCsrfToken(data.csrf_token);
      });
  }, []);
  useEffect(() => {
    const fetchUser = async () => {
      try {
        const res = await fetchWithAuth(`${API_BASE}/me`, {
          credentials: "include",
        });

        if (res.ok) {
          const user = await res.json();
          setUserId(user.id);
          setUserIsPremium(user.isPremium);
          setIsFullyAuthenticated(true);
          setUserIsAdmin(user.role === 1);
        } else {
          setUserId(null);
          setIsFullyAuthenticated(false);
        }
      } catch (err) {
        console.error("Failed to fetch user:", err);
        setUserId(null);
        setIsFullyAuthenticated(false);

        if (!isPublicRoute(window.location.pathname)) {
          setShouldRedirectToLogin(true);
        }
      } finally {
        setIsAuthLoading(false);
      }
    };

    fetchUser();
  }, []);

  const ProtectedAdminRoute = ({
    userId,
    userIsAdmin,
    isAuthLoading,
    redirectPath = "/",
  }) => {
    if (isAuthLoading) return <LoadingSpinner />;
    if (!userId || !userIsAdmin) return <Navigate to={redirectPath} replace />;
    return <Outlet />;
  };

  const PublicOnlyRoute = ({
    isFullyAuthenticated,
    isAuthLoading,
    redirectPath = "/chat",
  }) => {
    if (isAuthLoading) return <LoadingSpinner />;
    return isFullyAuthenticated ? (
      <Navigate to={redirectPath} replace />
    ) : (
      <Outlet />
    );
  };

  const VaultGuardRoute = ({ userId, vaultKeys }) => {
    if (isAuthLoading) return <LoadingSpinner />;
    if (!userId) return <Navigate to="/login" replace />;
    if (!vaultKeys) return <Navigate to="/vault-unlock" replace />;
    return <Outlet />;
  };

  const VaultSetupGuard = ({ userId }) => {
    const [isLoading, setIsLoading] = useState(true);
    const [hasVault, setHasVault] = useState(null);

    useEffect(() => {
      const checkVault = async () => {
        try {
          const res = await fetchWithAuth(`${API_BASE}/vault/exists`, {
            method: "GET",
            credentials: "include",
          });

          const data = await res.json();
          setHasVault(data.exists);
        } catch (err) {
          console.error("Vault check failed:", err);
          setHasVault(true); // Default to "vault exists" for safety
        } finally {
          setIsLoading(false);
        }
      };

      if (userId) checkVault();
      else setIsLoading(false);
    }, [userId]);

    if (isLoading) return <LoadingSpinner />;
    if (!userId) return <Navigate to="/login" replace />;
    if (hasVault) return <Navigate to="/vault-unlock" replace />;
    return <Outlet />;
  };

  const VaultUnlockGuard = ({ userId, userIsAdmin }) => {
    const [isLoading, setIsLoading] = useState(true);
    const [hasVault, setHasVault] = useState(null);

    useEffect(() => {
      const checkVault = async () => {
        try {
          const res = await fetchWithAuth(`${API_BASE}/vault/exists`, {
            credentials: "include",
          });

          const data = await res.json();
          setHasVault(data.exists);
        } catch (err) {
          console.error("Vault check failed:", err);
          setHasVault(false); // default to false if error
        } finally {
          setIsLoading(false);
        }
      };

      if (userId) checkVault();
      else setIsLoading(false);
    }, [userId]);

    if (isLoading) return <LoadingSpinner />;
    if (!userId) return <Navigate to="/login" replace />;
    if (userIsAdmin) return <Navigate to="/admin" replace />;
    if (!hasVault) return <Navigate to="/vault-setup" replace />;
    return <Outlet />;
  };

  // USER INTERACTION TRACKING
  const resetInactivityTimer = useCallback(() => {
    console.log("Resetting inactivity timer");
    if (inactivityTimerRef.current) clearTimeout(inactivityTimerRef.current);
    if (logoutTimerRef.current) clearTimeout(logoutTimerRef.current);
    setShowInactivityModal(false);

    inactivityTimerRef.current = setTimeout(() => {
      setShowInactivityModal(true);
      logoutTimerRef.current = setTimeout(() => {
        autoLogout();
      }, LOGOUT_GRACE_PERIOD);
    }, INACTIVITY_LIMIT);
  }, []);

  const autoLogout = async () => {
    try {
      await axios.post(`${API_BASE}/logout`, {}, { withCredentials: true });
      window.location.href = "/login"; // Or use `navigate("/login")` if inside Router context
    } catch (err) {
      console.error("Auto logout failed:", err);
    }
  };

  useEffect(() => {
    if (!isChatPage) {
      console.log("Not on /chat – skipping inactivity logic");
      return;
    }
    console.log("Current path:", location.pathname);
    console.log("Is chat page:", isChatPage);
    const activityEvents = ["mousemove", "keydown", "click", "touchstart"];
    const handleActivity = () => resetInactivityTimer();

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        resetInactivityTimer();
      }
    };

    const handleWindowFocus = () => resetInactivityTimer();

    activityEvents.forEach((event) =>
      window.addEventListener(event, handleActivity)
    );
    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("focus", handleWindowFocus);

    resetInactivityTimer();

    return () => {
      activityEvents.forEach((event) =>
        window.removeEventListener(event, handleActivity)
      );
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("focus", handleWindowFocus);
      if (inactivityTimerRef.current) clearTimeout(inactivityTimerRef.current);
      if (logoutTimerRef.current) clearTimeout(logoutTimerRef.current);
    };
  }, [resetInactivityTimer, isChatPage]);

  return (
    <>
      {isChatPage && showInactivityModal && (
        <div className="modal-overlay">
          <div className="modal">
            <p>You’ve been inactive for a while.</p>
            <p>
              You’ll be logged out in 5 mins unless you interact with the page.
            </p>
          </div>
        </div>
      )}
      <Routes>
        <Route
          path="/"
          element={
            isAuthLoading ? (
              <LoadingSpinner />
            ) : isFullyAuthenticated ? (
              <Navigate to="/chat" replace />
            ) : (
              <Navigate to="/login" replace />
            )
          }
        />

        <Route
          element={
            <PublicOnlyRoute
              isFullyAuthenticated={isFullyAuthenticated}
              isAuthLoading={isAuthLoading}
            />
          }
        >
          <Route
            path="/login"
            element={
              <LoginPage
                setUserId={setUserId}
                setUserIsPremium={setUserIsPremium}
                setUserIsAdmin={setUserIsAdmin}
                setSetupToken={setSetupToken}
                setTotpToken={setTotpToken}
              />
            }
          />
        </Route>

        <Route path="/register" element={<RegisterPage />} />
        <Route path="/forgotpassword" element={<ForgotPasswordPage />} />
        <Route path="/resetpassword" element={<ResetPasswordPage />} />
        <Route path="/verifyemail" element={<VerifyEmailPage />} />
        <Route path="/payment-success" element={<PaymentSuccess />} />

        <Route
          path="/resend-verification"
          element={<ResendVerificationPage />}
        />

        <Route
          path="/totp-setup"
          element={<TOTPSetup setupToken={setupToken} />}
        />
        <Route
          path="/totp-verify"
          element={
            <TOTPVerify
              totpToken={totpToken}
              setTotpToken={setTotpToken}
              setUserId={setUserId}
              setUserIsAdmin={setUserIsAdmin}
              setUserIsPremium={setUserIsPremium}
              setIsFullyAuthenticated={setIsFullyAuthenticated}
            />
          }
        />

        <Route element={<VaultSetupGuard userId={userId} />}>
          <Route path="/vault-setup" element={<VaultSetup />} />
        </Route>

        <Route
          element={
            <VaultUnlockGuard userId={userId} userIsAdmin={userIsAdmin} />
          }
        >
          <Route
            path="/vault-unlock"
            element={<VaultUnlock setVaultKeys={setVaultKeys} />}
          />
        </Route>

        <Route
          element={<VaultGuardRoute userId={userId} vaultKeys={vaultKeys} />}
        >
          <Route
            path="/chat"
            element={
              <MainChatPage
                currentUserId={userId}
                setCurrentUserId={setUserId}
                userIsPremium={userIsPremium}
                setUserIsPremium={setUserIsPremium}
                userIsAdmin={userIsAdmin}
                setUserIsAdmin={setUserIsAdmin}
                vaultKeys={vaultKeys}
                setVaultKeys={setVaultKeys}
              />
            }
          />
        </Route>

        <Route
          element={
            <ProtectedAdminRoute
              userId={userId}
              userIsAdmin={userIsAdmin}
              isAuthLoading={isAuthLoading}
            />
          }
        >
          <Route
            path="/admin"
            element={
              <AdminPage
                userId={userId}
                userIsAdmin={userIsAdmin}
                setUserId={setUserId}
                setUserIsAdmin={setUserIsAdmin}
                setIsFullyAuthenticated={setIsFullyAuthenticated}
              />
            }
          />
          <Route
            path="/admin/logs"
            element={<AdminLogsPage setUserId={setUserId} />}
          />
        </Route>
      </Routes>
    </>
  );
}

ProtectedAdminRoute.propTypes = {
  userId: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  userIsAdmin: PropTypes.bool.isRequired,
  isAuthLoading: PropTypes.bool.isRequired,
  redirectPath: PropTypes.string,
};

PublicOnlyRoute.propTypes = {
  isFullyAuthenticated: PropTypes.bool.isRequired,
  isAuthLoading: PropTypes.bool.isRequired,
  redirectPath: PropTypes.string,
};

ProtectedAdminRoute.propTypes = {
  userId: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  userIsAdmin: PropTypes.bool.isRequired,
  isAuthLoading: PropTypes.bool.isRequired,
  redirectPath: PropTypes.string,
};

PublicOnlyRoute.propTypes = {
  isFullyAuthenticated: PropTypes.bool.isRequired,
  isAuthLoading: PropTypes.bool.isRequired,
  redirectPath: PropTypes.string,
};

VaultGuardRoute.propTypes = {
  userId: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  vaultKeys: PropTypes.object,
};

VaultSetupGuard.propTypes = {
  userId: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
};
VaultUnlockGuard.propTypes = {
  userId: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  userIsAdmin: PropTypes.bool.isRequired,
};

export default App;
