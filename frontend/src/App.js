import logo from './logo.svg';
import { useState, useEffect } from "react";
import './App.css';
import MainChatPage from "./pages/MainChatPage";
import RegisterPage from "./pages/RegisterPage";
import TestPage from "./pages/TestPage";
import {
  BrowserRouter as Router,
  Routes,
  Route,
  Navigate,
  Outlet,
} from "react-router-dom";
import axios from "axios";

function App() {
  const [userId, setUserId] = useState(0);

  const ProtectedRoute = ({ userId, redirectPath = "/login" }) => {
    if (userId === 0) {
      return <Navigate to={redirectPath} replace />;
    }
    return <Outlet />;
  };

  return (
    <Router>
      <Routes>
        <Route path="/login" element={<RegisterPage />} />
        {/* ^ To change to login */}
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/test" element={<TestPage />} />

        <Route element={<ProtectedRoute userId={userId} />}>
          <Route path="/chat" element={<MainChatPage />} />
        </Route>
      </Routes>
    </Router>
  );
}

export default App;
