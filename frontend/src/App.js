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

import {
  BrowserRouter as Router,
  Routes,
  Route,
  Navigate,
  Outlet,
} from "react-router-dom";
import axios from "axios";

function App() {
  const [userId, setUserId] = useState(() => {
    return Number(localStorage.getItem("userId")) || 0;
  });

  const [userIsPremium, setUserIsPremium] = useState(() => {
    return localStorage.getItem("isPremium") === "true";
  });

  const [userIsAdmin, setUserIsAdmin] = useState(() => {
    return localStorage.getItem("isAdmin") === "true";
  });

  useEffect(() => {
    localStorage.setItem("userId", userId);
  }, [userId]);

  useEffect(() => {
    localStorage.setItem("isPremium", userIsPremium);
  }, [userIsPremium]);

  useEffect(() => {
    localStorage.setItem("isAdmin", userIsAdmin);
  }, [userIsAdmin]);

  const ProtectedRoute = ({ userId, redirectPath = "/" }) => {
    if (userId === 0) {
      return <Navigate to={redirectPath} replace />;
    }
    return <Outlet />;
  };

  return (
    <Router>
      <Routes>
        <Route
          path="/"
          element={
            <LoginPage
              setUserId={setUserId}
              setUserIsPremium={setUserIsPremium}
              setUserIsAdmin={setUserIsAdmin}
            />
          }
        />
        {/* ^ To change to login */}
        <Route
          path="/login"
          element={
            <LoginPage
              setUserId={setUserId}
              setUserIsPremium={setUserIsPremium}
              setUserIsAdmin={setUserIsAdmin}
            />
          }
        />

        <Route
          path="/admin"
          element={
            <AdminPage
              setUserId={setUserId}
              // setUserIsPremium={setUserIsPremium}
              // setUserIsAdmin={setUserIsAdmin}
            />
          }
        />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/test" element={<TestPage />} />
        <Route path="/forgotpassword" element={<ForgotPasswordPage />} />
        <Route path="/resetpassword" element={<ResetPasswordPage />} />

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
    </Router>
  );
}

export default App;
