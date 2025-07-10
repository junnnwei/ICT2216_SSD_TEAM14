import { useState, useEffect, useRef } from "react";
import { useNavigate, Link } from "react-router-dom";
import { API_BASE } from "../utils/api";
import logoutIcon from "../assets/log-out.svg";
import "../styles/AdminPage.css";
import { fetchWithAuth } from "../utils/fetchWithAuth";
import { io } from "socket.io-client";
import PropTypes from "prop-types";

const AdminPage = ({ userId, userIsAdmin, setUserId }) => {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const socketRef = useRef(null);
  const usersPerPage = 6;

  const indexOfLastUser = currentPage * usersPerPage;
  const indexOfFirstUser = indexOfLastUser - usersPerPage;
  const [filteredUsers, setFilteredUsers] = useState([]);
  const currentUsers = filteredUsers.slice(indexOfFirstUser, indexOfLastUser);

  const totalPages = Math.ceil(filteredUsers.length / usersPerPage);
  const navigate = useNavigate();

  useEffect(() => {
    socketRef.current = io(API_BASE, {
      withCredentials: true,
      transports: ["websocket"],
    });

    return () => {
      socketRef.current.disconnect();
    };
  }, []);

  useEffect(() => {
    if (!userId || !userIsAdmin) {
      navigate("/chat");
    }
  }, [userId, userIsAdmin, navigate]);

  useEffect(() => {
    if (socketRef.current && userId) {
      socketRef.current.emit("authenticate", { userId });
      console.log("Socket authenticated with user ID:", userId);
    }
  }, [userId]);

  useEffect(() => {
    if (!socketRef.current) return;

    socketRef.current.on("force_logout", async () => {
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
    });

    return () => {
      socketRef.current.off("force_logout");
    };
  }, []);

  const fetchUsers = async () => {
    setLoading(true);
    try {
      const response = await fetchWithAuth(`${API_BASE}/users`, {
        credentials: "include",
      });
      if (!response.ok) throw new Error(`Failed to fetch users.`);
      const data = await response.json();
      const filteredData = data.filter((user) => user.id !== userId);
      setUsers(filteredData);
    } catch (err) {
      setError(err.message || "Something went wrong.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  useEffect(() => {
    const filtered = users.filter(
      (user) =>
        user.display_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        user.email.toLowerCase().includes(searchTerm.toLowerCase())
    );
    setFilteredUsers(filtered);
    setCurrentPage(1);
  }, [searchTerm, users]);

  const handleSearch = (e) => {
    e.preventDefault();
    const term = searchTerm.toLowerCase();
    const filtered = users.filter(
      (user) =>
        user.display_name.toLowerCase().startsWith(term) ||
        user.email.toLowerCase().startsWith(term)
    );
    setFilteredUsers(filtered);
    setCurrentPage(1);
  };

  const handleBanToggle = async (id, isBanned) => {
    const endpoint = isBanned ? "unban" : "ban";
    try {
      const res = await fetchWithAuth(`${API_BASE}/me`, {
        credentials: "include",
      });

      if (!res.ok) {
        console.warn("User not authenticated or session expired.");
        return;
      }

      await fetchWithAuth(`${API_BASE}/user/${id}/${endpoint}`, {
        credentials: "include",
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
      const res = await fetchWithAuth(`${API_BASE}/me`, {
        credentials: "include",
      });

      if (!res.ok) {
        console.warn("User not authenticated or session expired.");
        return;
      }
      await fetchWithAuth(`${API_BASE}/user/${id}`, {
        method: "DELETE",
        credentials: "include",
      });
      fetchUsers();
    } catch {
      alert("Failed to delete user.");
    }
  };

  if (loading) return <div>Loading...</div>;
  if (error) return <div className="error-message">{error}</div>;

  return (
    <div className="admin-page">
      <div className="admin-tabs-full">
        <Link to="/admin" className="admin-tab-full active">
          Dashboard
        </Link>
        <Link to="/admin/logs" className="admin-tab-full">
          Logs
        </Link>
      </div>
      <div className="admin-header">
        <h1>Admin Dashboard</h1>
        <button
          className="logout-button"
          onClick={async () => {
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
          }}
        >
          <img src={logoutIcon} alt="Logout" />
        </button>
      </div>

      <form onSubmit={handleSearch} className="admin-search-form">
        <input
          type="text"
          placeholder="Search by name or email (starts with)"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="admin-search-bar"
        />
      </form>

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
            {currentUsers.map((user) => (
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

      <div className="pagination">
        {Array.from({ length: totalPages }, (_, index) => (
          <button
            key={index + 1}
            onClick={() => setCurrentPage(index + 1)}
            className={`pagination-button ${
              currentPage === index + 1 ? "active" : ""
            }`}
          >
            {index + 1}
          </button>
        ))}
      </div>
    </div>
  );
};

export default AdminPage;

AdminPage.propTypes = {
  userId: PropTypes.number,
  userIsAdmin: PropTypes.bool,
  setUserId: PropTypes.func,
};
