import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { API_BASE } from "../utils/api";
import logoutIcon from "../assets/log-out.svg";
import "../styles/AdminPage.css";
import { fetchWithAuth } from "../utils/fetchWithAuth";

const AdminPage = ({ userId, userIsAdmin }) => {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const navigate = useNavigate();

  /*
  useEffect(() => {
    const isAdmin = localStorage.getItem("isAdmin") === "true";
    if (!isAdmin) {
      navigate("/chat");
    }
  }, [navigate]);
  */
  useEffect(() => {
    if (!userId || !userIsAdmin) {
      navigate("/chat");
    }
    console.log(
      "AdminPage mounted with userId:",
      userId,
      "isAdmin:",
      userIsAdmin
    );
  }, [userId, userIsAdmin, navigate]);

  const fetchUsers = async () => {
    setLoading(true);
    try {
      const response = await fetch(`${API_BASE}/users`);
      if (!response.ok) throw new Error(`Failed to fetch users.`);
      const data = await response.json();
      setUsers(data);
    } catch (err) {
      setError(err.message || "Something went wrong.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  const handleBanToggle = async (id, isBanned) => {
    const endpoint = isBanned ? "unban" : "ban";
    try {
      await fetchWithAuth(`${API_BASE}/user/${id}/${endpoint}`, {
        method: "PUT",
      });
      fetchUsers();
    } catch {
      alert("Failed to update ban status.");
    }
  };

  const handleDeleteUser = async (id) => {
    const confirmDelete = window.confirm(
      "Are you sure you want to delete this user?"
    );
    if (!confirmDelete) return;

    try {
      await fetchWithAuth(`${API_BASE}/user/${id}`, { method: "DELETE" });
      fetchUsers();
    } catch {
      alert("Failed to delete user.");
    }
  };

  if (loading) return <div>Loading...</div>;
  if (error) return <div className="error-message">{error}</div>;

  return (
    <div className="admin-page">
      <h1>Admin Dashboard</h1>
      <h2>User List</h2>
      {users.length === 0 ? (
        <p>No users found.</p>
      ) : (
        <table className="admin-table">
          <thead>
            <tr>
              <th>Profile</th>
              <th>Username</th>
              <th>Name</th>
              <th>Email</th>
              <th>Date Of Birth</th>
              <th>Role</th>
              <th>Premium</th>
              <th>Banned</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {users.map((user) => (
              <tr key={user.id}>
                <td>
                  <img
                    src={`data:image/jpeg;base64,${user.profile_image}`}
                    alt="profile"
                    className="admin-profile-pic"
                  />
                </td>
                <td>{user.username}</td>
                <td>{user.display_name}</td>
                <td>{user.email}</td>
                <td>
                  {new Date(user.dob).toLocaleDateString("en-SG", {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  })}
                </td>
                <td>{user.user_role_id === 1 ? "Admin" : "User"}</td>
                <td>{user.is_premium ? "Yes" : "No"}</td>
                <td>{user.is_banned ? "Yes" : "No"}</td>
                <td className="admin-actions">
                  <button
                    className={user.is_banned ? "unban-button" : "ban-button"}
                    onClick={() => handleBanToggle(user.id, user.is_banned)}
                  >
                    {user.is_banned ? "Unban" : "Ban"}
                  </button>
                  <button
                    className="delete-button"
                    onClick={() => handleDeleteUser(user.id)}
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <button
        onClick={() => {
          localStorage.clear();
          navigate("/login");
        }}
        style={{
          padding: "2px 5px",
          marginTop: "20px",
          cursor: "pointer",
          display: "flex",
          alignItems: "center",
          border: "none",
        }}
      >
        <img src={logoutIcon} alt="Logout" style={{ width: 22, height: 22 }} />
      </button>
    </div>
  );
};

export default AdminPage;
