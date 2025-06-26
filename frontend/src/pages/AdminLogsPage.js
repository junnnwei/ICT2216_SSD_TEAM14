import React from "react";
import { Link } from "react-router-dom";
import { API_BASE } from "../utils/api";
import logoutIcon from "../assets/log-out.svg";
import "../styles/AdminPage.css";

const AdminLogsPage = ({ setUserId }) => {
  const handleLogout = async () => {
    try {
      await fetch(`${API_BASE}/logout`, {
        method: "POST",
        credentials: "include",
      });
    } catch (err) {
      console.error("Logout failed:", err);
    } finally {
      setUserId(null);
      window.location.href = "/login";
    }
  };

  return (
    <div className="admin-page">
      {/* Top Tabs */}
      <div className="admin-tabs-full">
        <Link to="/admin" className="admin-tab-full">Dashboard</Link>
        <Link to="/admin/logs" className="admin-tab-full active">Logs</Link>
      </div>

      {/* Header */}
      <div className="admin-header">
        <h1>Logs</h1>
        <button className="logout-button" onClick={handleLogout}>
          <img src={logoutIcon} alt="Logout" />
        </button>
      </div>

      {/* Placeholder for log content */}
      <div style={{ padding: "20px", color: "#fff" }}>
        <p>(Logs display coming soon...)</p>
      </div>
    </div>
  );
};

export default AdminLogsPage;
