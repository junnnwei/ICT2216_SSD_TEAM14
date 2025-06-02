import React, { useEffect, useState } from "react";
import { API_BASE } from "../utils/api";

const AdminControlPopUp = ({ currentUserId, onClose }) => {
  const [allUsers, setAllUsers] = useState([]);
  const [loadingUsers, setLoadingUsers] = useState(false);

  // Fetch all users
  const fetchAllUsers = async () => {
    setLoadingUsers(true);
    try {
      const res = await fetch(`${API_BASE}/users`);
      const data = await res.json();
      setAllUsers(data);
    } catch (err) {
      setAllUsers([]);
    }
    setLoadingUsers(false);
  };

  useEffect(() => {
    fetchAllUsers();
  }, []);

  // Delete user
  const handleDeleteUser = async (userId) => {
    if (!window.confirm("Are you sure you want to delete this user?")) return;

    try {
      const response = await fetch(`${API_BASE}/user/${userId}`, {
        method: "DELETE",
      });

      if (!response.ok) {
        throw new Error("Delete failed.");
      }

      await new Promise((res) => setTimeout(res, 300));
      fetchAllUsers();
    } catch (err) {
      alert("Failed to delete user.");
    }
  };

  // Ban & Unban user
  const handleToggleBan = async (userId, isBanned) => {
    const action = isBanned ? "unban" : "ban";
    if (!window.confirm(`Are you sure you want to ${action} this user?`))
      return;

    try {
      const endpoint = `${API_BASE}/user/${userId}/${action}`;
      await fetch(endpoint, { method: "PUT" });
      fetchAllUsers();
    } catch (err) {
      alert("Failed to update ban status.");
    }
  };

  return (
    <div className="admin-popup">
      <h2>Admin Panel</h2>
      {loadingUsers ? (
        <p>Loading users...</p>
      ) : (
        <ul className="user-list">
          {allUsers
            .filter((user) => user.id !== currentUserId)
            .map((user) => {
              const isBanned = Number(user.is_banned) === 1;
              return (
                <li key={user.id} className="user-item">
                  <div className="user-info">
                    <strong>{user.username}</strong> ({user.email})
                  </div>
                  <div className="button-group">
                    <button
                      className="btn-red"
                      onClick={() => handleDeleteUser(user.id)}
                    >
                      Delete
                    </button>
                    <button
                      className={isBanned ? "btn-green" : "btn-blue"}
                      onClick={() => handleToggleBan(user.id, isBanned)}
                    >
                      {isBanned ? "Unban" : "Ban"}
                    </button>
                  </div>
                </li>
              );
            })}
        </ul>
      )}
      <button className="close-btn" onClick={onClose}>
        Close
      </button>
    </div>
  );
};

export default AdminControlPopUp;