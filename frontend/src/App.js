import logo from "./logo.svg";
import { useState, useEffect } from "react";
import "./App.css";
import MainChatPage from "./pages/MainChatPage";
import RegisterPage from "./pages/RegisterPage";
import TestPage from "./pages/TestPage";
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

import {
  BrowserRouter as Router,
  Routes,
  Route,
  Navigate,
  Outlet,
  useNavigate,
} from "react-router-dom";
import axios from "axios";
import { fetchWithAuth } from "./utils/fetchWithAuth";
import LoadingSpinner from "./components/LoadingSpinner";

function App() {
  const [isFullyAuthenticated, setIsFullyAuthenticated] = useState(false);
  const [shouldRedirectToLogin, setShouldRedirectToLogin] = useState(false);
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  const [userId, setUserId] = useState(null);
  const [userIsPremium, setUserIsPremium] = useState(false);
  const [userIsAdmin, setUserIsAdmin] = useState(false);
  const [setupToken, setSetupToken] = useState(null);
  const [totpToken, setTotpToken] = useState(null);
  const [vaultKeys, setVaultKeys] = useState(null);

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
    const fetchUser = async () => {
      try {
        // Change localhost to server-link in production
        const res = await fetchWithAuth("http://localhost:5000/me", {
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

  const ProtectedRoute = ({ userId, redirectPath = "/" }) => {
    if (isAuthLoading) return <LoadingSpinner />;
    if (!userId) return <Navigate to={redirectPath} replace />;
    return <Outlet />;
  };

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

  return (
    <Router>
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
        <Route path="/test" element={<TestPage />} />
        <Route path="/forgotpassword" element={<ForgotPasswordPage />} />
        <Route path="/resetpassword" element={<ResetPasswordPage />} />
        <Route path="/verifyemail" element={<VerifyEmailPage />} />
        <Route path="/vault-setup" element={<VaultSetup />} />
        <Route path="/vault-unlock" element={<VaultUnlock setVaultKeys={setVaultKeys} />} />
        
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

        {/* <Route element={<ProtectedRoute userId={userId} />}> */}
        <Route element={<VaultGuardRoute userId={userId} vaultKeys={vaultKeys} />}>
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
          <Route path="/admin/logs" element={
            <AdminLogsPage setUserId={setUserId} />
          } />
        </Route>
      </Routes>
    </Router>
  );
}

export default App;
