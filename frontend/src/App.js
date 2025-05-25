import logo from "./logo.svg";
import { useState, useEffect } from "react";
import "./App.css";
import MainChatPage from "./pages/MainChatPage";
import RegisterPage from "./pages/RegisterPage";
import TestPage from "./pages/TestPage";
import LoginPage from "./pages/LoginPage";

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
    return localStorage.getItem("isPremium") === "false";
  });

  const [userIsAdmin, setUserIsAdmin] = useState(() => {
    return localStorage.getItem("isAdmin") === "false";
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

  useEffect(() => {
    console.log("Logged-in userId:", userId);
  }, [userId]);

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
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/test" element={<TestPage />} />

        <Route element={<ProtectedRoute userId={userId} />}>
          <Route
            path="/chat"
            element={
              <MainChatPage
                currentUserId={userId}
                setCurrentUserId={setUserId}
                userIsPremium={userIsPremium}
                setUserPremium={setUserIsPremium}
                userIsAdmin={userIsAdmin}
              />
            }
          />
        </Route>
      </Routes>
    </Router>
  );
}

export default App;
