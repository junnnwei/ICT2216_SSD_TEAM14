import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { API_BASE } from "../utils/api";
import logoutIcon from "../assets/log-out.svg";
import "../styles/AdminPage.css";

const AdminLogsPage = ({ setUserId }) => {
  const [logs, setLogs] = React.useState([]);
  const [loading, setLoading] = React.useState(true);
  const [searchTerm, setSearchTerm] = React.useState("");
  const [currentPage, setCurrentPage] = React.useState(1);
  const logsPerPage = 10;
  const [selectedLevel, setSelectedLevel] = React.useState("ALL");
  const [sortOrder, setSortOrder] = React.useState("desc");
  const [sortBy, setSortBy] = React.useState("timestamp");
  const [startDate, setStartDate] = React.useState("");
  const [endDate, setEndDate] = React.useState("");
  const [pageWindowStart, setPageWindowStart] = useState(1);
  const visiblePageCount = 10;

  useEffect(() => {
    if (currentPage < pageWindowStart) {
      setPageWindowStart(currentPage);
    } else if (currentPage >= pageWindowStart + visiblePageCount) {
      setPageWindowStart(currentPage - visiblePageCount + 1);
    }
  }, [currentPage]);


  const toggleSortOrder = (column) => {
    if (sortBy === column) {
      // Flip order if clicking the same column
      setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      // Switch column and reset to descending
      setSortBy(column);
      setSortOrder("desc");
    }
  };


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

  React.useEffect(() => {
    const fetchLogs = async () => {
      try {
        const queryParams = new URLSearchParams();
        if (startDate) queryParams.append("startDate", startDate);
        if (endDate) queryParams.append("endDate", endDate);

        const res = await fetch(`${API_BASE}/admin/logs?${queryParams.toString()}`);

        const data = await res.json();
        if (res.ok) {
          setLogs(data.logs || []);
        } else {
          console.error("Failed to load logs:", data.error);
        }
      } catch (err) {
        console.error("Error fetching logs:", err);
      } finally {
        setLoading(false);
      }
    };

    fetchLogs();
  }, [startDate, endDate]);

  const filteredLogs = logs
    .filter((log) => {
      const logDate = new Date(log.timestamp);
      const matchesDate =
        (!startDate || logDate >= new Date(startDate)) &&
        (!endDate || logDate <= new Date(endDate + "T23:59:59"));
      const matchesSearch =
        log.message?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        log.timestamp?.includes(searchTerm);

      const matchesLevel =
        selectedLevel === "ALL" || log.level?.toUpperCase() === selectedLevel;

      return matchesDate && matchesSearch && matchesLevel;
    })
    .sort((a, b) => {
      const valA = sortBy === "timestamp" ? new Date(a.timestamp) : a.level?.toLowerCase();
      const valB = sortBy === "timestamp" ? new Date(b.timestamp) : b.level?.toLowerCase();

      if (valA < valB) return sortOrder === "asc" ? -1 : 1;
      if (valA > valB) return sortOrder === "asc" ? 1 : -1;
      return 0;
    });


  const totalPages = Math.ceil(filteredLogs.length / logsPerPage);

  const currentLogs = filteredLogs.slice(
    (currentPage - 1) * logsPerPage,
    currentPage * logsPerPage
  );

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

      {/* Search Bar */}
      <form
        onSubmit={(e) => e.preventDefault()}
        className="admin-search-form"
        style={{ marginBottom: "20px" }}
      >
        <input
          type="text"
          placeholder="Search logs by message"
          value={searchTerm}
          onChange={(e) => {
            setSearchTerm(e.target.value);
            setCurrentPage(1);
          }}
          className="admin-search-bar"
        />
      </form>
          
      <div
        className="filter-row"
        style={{
          display: "flex",
          gap: "20px",
          alignItems: "flex-start",
          flexWrap: "wrap",
          marginBottom: "20px",
        }}
      >
        {/* Start Date */}
        <div style={{ display: "flex", flexDirection: "column", gap: "5px" }}>
          <label style={{ fontSize: "14px", fontWeight: "500" }}>Start Date:</label>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            style={{
              padding: "10px",
              borderRadius: "8px",
              backgroundColor: "#1c1c1c",
              color: "white",
              border: "1px solid #333",
              minWidth: "200px",
            }}
          />
        </div>

        {/* End Date */}
        <div style={{ display: "flex", flexDirection: "column", gap: "5px" }}>
          <label style={{ fontSize: "14px", fontWeight: "500" }}>End Date:</label>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            style={{
              padding: "10px",
              borderRadius: "8px",
              backgroundColor: "#1c1c1c",
              color: "white",
              border: "1px solid #333",
              minWidth: "200px",
            }}
          />
        </div>

        {/* Severity Filter */}
        <div style={{ display: "flex", flexDirection: "column", gap: "5px" }}>
          <label htmlFor="log-level-filter" style={{ fontSize: "14px", fontWeight: "500" }}>
            Filter by Severity:
          </label>
          <select
            id="log-level-filter"
            className="admin-filter-select"
            style={{
              padding: "10px",
              borderRadius: "8px",
              backgroundColor: "#1c1c1c",
              color: "white",
              border: "1px solid #333",
              minWidth: "200px",
            }}
            value={selectedLevel}
            onChange={(e) => {
              setSelectedLevel(e.target.value);
              setCurrentPage(1);
            }}
          >
            <option value="ALL">All</option>
            <option value="INFO">Info</option>
            <option value="WARN">Warn</option>
            <option value="ERROR">Error</option>
          </select>
        </div>
      </div>

      {/* Log Table */}
      {loading ? (
        <p>Loading logs...</p>
      ) : currentLogs.length === 0 ? (
        <p>No logs found.</p>
      ) : (
        <table className="admin-table">
          <thead>
            <tr>
              <th>Log ID</th>
              <th onClick={() => toggleSortOrder("timestamp")} style={{ cursor: "pointer" }}>
                TIMESTAMP&nbsp;
                {sortBy === "timestamp" && (sortOrder === "asc" ? "▲" : "▼")}
              </th>
              <th onClick={() => toggleSortOrder("level")} style={{ cursor: "pointer" }}>
                Severity&nbsp;
                {sortBy === "level" && (sortOrder === "asc" ? "▲" : "▼")}
              </th>
              <th>Message</th>
              <th>IP</th>
              <th>Email</th>
            </tr>
          </thead>
          <tbody>
            {currentLogs.map((log, index) => {
              const formattedTime = log.timestamp && !isNaN(Date.parse(log.timestamp))
                ? new Date(log.timestamp).toLocaleString("en-SG", {
                    year: "numeric",
                    month: "short",
                    day: "2-digit",
                    hour: "2-digit",
                    minute: "2-digit",
                    second: "2-digit",
                    hour12: false,
                  })
                : "Invalid Date";

              const levelColor =
                log.level === "error" ? "red" :
                log.level === "warn" ? "orange" :
                "#00ffaa";

              return (
                <tr key={index}>
                  <td>{log.id}</td>
                  <td>{formattedTime}</td>
                  <td style={{ color: levelColor }}>
                    {log.level ? log.level.toUpperCase() : "INFO"}
                  </td>
                  <td>{log.message || "No message"}</td>
                  <td>{log.ip_address || "-"}</td>
                  <td>{log.email || "-"}</td>
                </tr>
              );
            })}
          </tbody>

        </table>
      )}

      {/* Pagination */}
      <div className="pagination">
        {/* Left Arrow */}
        {pageWindowStart > 1 && (
          <button
            onClick={() => setPageWindowStart((prev) => Math.max(prev - 1, 1))}
            className="pagination-button"
          >
            &lt;
          </button>
        )}

        {/* Page Buttons */}
        {Array.from({ length: Math.min(visiblePageCount, totalPages - pageWindowStart + 1) }, (_, index) => {
          const pageNum = pageWindowStart + index;
          return (
            <button
              key={pageNum}
              onClick={() => setCurrentPage(pageNum)}
              className={`pagination-button ${currentPage === pageNum ? "active" : ""}`}
            >
              {pageNum}
            </button>
          );
        })}

        {/* Right Arrow */}
        {pageWindowStart + visiblePageCount - 1 < totalPages && (
          <button
            onClick={() =>
              setPageWindowStart((prev) => Math.min(prev + 1, totalPages - visiblePageCount + 1))
            }
            className="pagination-button"
          >
            &gt;
          </button>
        )}
      </div>
    </div>
  );
};

export default AdminLogsPage;
