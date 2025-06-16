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

  const isPublicRoute = (path) =>
  ["/login", "/register", "/forgotpassword", "/resetpassword", "/verifyemail", "/resend-verification"].includes(path);
  const [isAuthLoading, setIsAuthLoading] = useState(true);


  useEffect(() => {
    const fetchUser = async () => {
      try {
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
        // Redirect to login if not authenticated
      } finally {
        setIsAuthLoading(false);
      }
    };

    fetchUser();
  }, []);
  /* 
  const [userId, setUserId] = useState(() => {
    return Number(localStorage.getItem("userId")) || 0;
  });

  const [userIsPremium, setUserIsPremium] = useState(() => {
    return localStorage.getItem("isPremium") === "true";
  });

  const [userIsAdmin, setUserIsAdmin] = useState(() => {
    return localStorage.getItem("isAdmin") === "true";
  });
  */

  const [userId, setUserId] = useState(null);
  const [userIsPremium, setUserIsPremium] = useState(false);
  const [userIsAdmin, setUserIsAdmin] = useState(false);
  const [setupToken, setSetupToken] = useState(null);
  const [totpToken, setTotpToken] = useState(null);

  /*
  useEffect(() => {
    localStorage.setItem("userId", userId);
  }, [userId]);

  useEffect(() => {
    localStorage.setItem("isPremium", userIsPremium);
  }, [userIsPremium]);

  useEffect(() => {
    localStorage.setItem("isAdmin", userIsAdmin);
  }, [userIsAdmin]);
  */
  const ProtectedRoute = ({ userId, redirectPath = "/" }) => {
    if (isAuthLoading) return <div>Loading session...</div>;
    if (!userId) {
      return <Navigate to={redirectPath} replace />;
    }
    return <Outlet />;
  };


  const ProtectedAdminRoute = ({ userId, userIsAdmin, isAuthLoading, redirectPath = "/" }) => {

    if (isAuthLoading) return <div>Loading...</div>;

    if (!userId || !userIsAdmin) {
      //console.warn("❌ Access denied to /admin. Redirecting...");
      return <Navigate to={redirectPath} replace />;
    }

    return <Outlet />;
  };
  //Prevent Authenticated Users from accessing /login etc.
  const PublicOnlyRoute = ({ isFullyAuthenticated, redirectPath = "/chat" }) => {
    console.log("PublicOnlyRoute:", { isFullyAuthenticated });
    return isFullyAuthenticated ? <Navigate to={redirectPath} replace /> : <Outlet />;
  };

  return (
    <Router>
        {isAuthLoading ? (
          <LoadingSpinner />
        ) : shouldRedirectToLogin ? (
          <Navigate to="/login" replace />
        ) : (
          
      <Routes>
        <Route element={<PublicOnlyRoute isFullyAuthenticated={isFullyAuthenticated} />}>
        <Route
          path="/"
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
        {/* ^ To change to login */}
        <Route element={<PublicOnlyRoute isFullyAuthenticated={isFullyAuthenticated} />}>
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

       <Route element={<ProtectedAdminRoute userId={userId} userIsAdmin={userIsAdmin} isAuthLoading={isAuthLoading}/>}>
        <Route
          path="/admin"
          element={
            <AdminPage
              setUserId={setUserId}
              userId={userId}
              userIsAdmin={userIsAdmin}
            />
          }
        />
      </Route>
      
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/test" element={<TestPage />} />
        <Route path="/forgotpassword" element={<ForgotPasswordPage />} />
        <Route path="/resetpassword" element={<ResetPasswordPage />} />
        <Route path="/verifyemail" element={<VerifyEmailPage />} />
        {/* <Route path="/totp-setup" element={<TOTPSetup setupToken={setupToken} setSetupToken={setSetupToken}/>} /> */}
        <Route path="/totp-setup" element={<TOTPSetup setupToken={setupToken}/>} />
        <Route path="/resend-verification" element={<ResendVerificationPage />} />

        <Route path="/totp-verify" element={
          <TOTPVerify
            totpToken={totpToken}
            setTotpToken={setTotpToken}
            setUserId={setUserId}
            setUserIsAdmin={setUserIsAdmin}
            setUserIsPremium={setUserIsPremium}
            setIsFullyAuthenticated={setIsFullyAuthenticated}
          />
        } />
    
  
        <Route element={<ProtectedRoute userId={userId} />}>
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
              />
            }
          />
        </Route>
        
      </Routes>
      )}
    </Router>
  );
}

export default App;
