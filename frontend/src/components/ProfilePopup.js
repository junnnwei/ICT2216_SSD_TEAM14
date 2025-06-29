import React, { useEffect, useState } from "react";
import "../styles/ProfilePopUp.css";
import { API_BASE } from "../utils/api";
import { fetchWithAuth } from "../utils/fetchWithAuth";

const ProfilePopup = ({ onClose }) => {
  const [user, setUser] = useState(null);
  const [editMode, setEditMode] = useState(false);
  const [displayName, setDisplayName] = useState("");

  // Change Password states
  const [showChangePassword, setShowChangePassword] = useState(false);
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [confirmPasswordError, setConfirmPasswordError] = useState("");
  const [oldPasswordError, setOldPasswordError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const pwRegex = /^.{8,64}$/;

  function getNewPasswordError(newPassword, oldPassword) {
    if (newPassword === oldPassword) {
      return "New password cannot be the same as old password.";
    }
    if (!pwRegex.test(newPassword)) {
      return <>Password must be at least 8 characters (max 64).</>;
    }
    return "";
  }

  useEffect(() => {
    /*
    const userId = localStorage.getItem("userId");
    if(userId) {
      fetch(`${API_BASE}/user/${userId}`)
        .then((res) => res.json())
        .then ((data) => {
          setUser(data);
          setDisplayName(data.display_name || "");
        })
        .catch((err) => console.error("Failed to fetch user data", err));
    }
    */
    const fetchUser = async () => {
      try {
        const res = await fetchWithAuth(`${API_BASE}/me`, {
          credentials: "include",
        });

        if (!res.ok) {
          console.warn("User not authenticated or session expired.");
          return;
        }

        const data = await res.json();

        const userRes = await fetchWithAuth(`${API_BASE}/user/${data.id}`, {
          credentials: "include",
        });

        if (!userRes.ok) throw new Error("User fetch failed");

        const user = await userRes.json();
        setUser(user);
        setDisplayName(user.display_name || "");
      } catch (error) {
        console.error("Failed to fetch user data:", error);
      }
    };
    fetchUser();
  }, []);

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    if (!user) return;
    const res = await fetch(`${API_BASE}/user/${user.id}/display_name`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ display_name: displayName }),
    });
    const data = await res.json();
    if (data.success) {
      setUser({ ...user, display_name: displayName });
      setEditMode(false);
    } else {
      alert("Failed to update profile.");
    }
  };

  // Change Password handlers
  const checkOldPassword = async (value) => {
    setOldPasswordError(""); // Clear previous error
    //const userId = localStorage.getItem("userId");
    if (!value) return;
    const response = await fetchWithAuth(`${API_BASE}/user/check-password`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        //userId,
        oldPassword: value,
      }),
    });

    const data = await response.json();
    if (data.success) {
      setOldPasswordError("Old password match");
    } else if (
      data.message &&
      data.message.toLowerCase().includes("old password")
    ) {
      setOldPasswordError("Old password does not match");
    }
  };

  const checkConfirmPassword = (value) => {
    setConfirmPassword(value);
    if (newPassword && value !== newPassword) {
      setConfirmPasswordError("Passwords do not match");
    } else if (value) {
      setConfirmPasswordError("Passwords match");
    } else {
      setConfirmPasswordError("");
    }
  };

  const handleNewPasswordBlur = (e) => {
    const value = e.target.value;
    setPasswordError(getNewPasswordError(value, oldPassword));
  };

  const handleNewPassword = (e) => {
    const value = e.target.value;
    setNewPassword(value);

    // Also check confirm password if already entered
    if (confirmPassword && value !== confirmPassword) {
      setConfirmPasswordError("Passwords do not match");
    } else if (confirmPassword) {
      setConfirmPasswordError("Passwords match");
    }
  };

const handleChangePassword = async (e) => {
  e.preventDefault();
  setPasswordError("");
  setOldPasswordError("");
  setSuccessMessage("");
  
  const error = getNewPasswordError(newPassword, oldPassword);
  if (error) {
    setPasswordError(error);
    return;
  }
  
  if (newPassword !== confirmPassword) {
    setPasswordError("New password and confirm password do not match.");
    return;
  }

  try {
    console.log("Attempting password change..."); // Debug log
    
    const response = await fetchWithAuth(`${API_BASE}/user/change-password`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        oldPassword,
        newPassword,
      }),
    });

    console.log("Response status:", response.status); // Debug log
    
    const data = await response.json();
    console.log("Response data:", data); // Debug log
    
    if (response.ok && data.success) { // Check both response.ok AND data.success
      setSuccessMessage("Password changed successfully!");
      setShowChangePassword(false);
      setOldPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } else {
      // Handle different error types
      if (data.message) {
        if (data.message.toLowerCase().includes("old password")) {
          setOldPasswordError(data.message);
        } else {
          setPasswordError(data.message);
        }
      } else {
        setPasswordError("Failed to change password.");
      }
    }
  } catch (error) {
    console.error("Password change error:", error);
    setPasswordError("Failed to change password. Please try again.");
  }
};

  return (
    <div className="profile-popup">
      <h3>Profile</h3>
      {user ? (
        editMode ? (
          <form onSubmit={handleEditSubmit}>
            <label>
              Display Name:
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
              />
            </label>
            <br />
            <div className="profile-btn-row">
              <button type="submit">Save</button>
              <button type="button" onClick={() => setEditMode(false)}>
                Cancel
              </button>
            </div>
          </form>
        ) : showChangePassword ? (
          <form onSubmit={handleChangePassword}>
            <label>
              Old Password:
              <input
                type="password"
                value={oldPassword}
                onChange={(e) => setOldPassword(e.target.value)}
                onBlur={(e) => checkOldPassword(e.target.value)}
                required
              />
            </label>
            {oldPasswordError && (
              <div style={{ minHeight: "32px", fontSize: "0.9em" }}>
                <span
                  style={{
                    color:
                      oldPasswordError === "Old password match"
                        ? "green"
                        : "red",
                  }}
                >
                  {oldPasswordError}
                </span>
              </div>
            )}
            <br />
            <label>
              New Password:
              <input
                type="password"
                value={newPassword}
                onChange={handleNewPassword}
                onBlur={handleNewPasswordBlur}
                onFocus={() => checkOldPassword(oldPassword)}
                required
              />
              <div style={{ minHeight: "32px", fontSize: "0.9em" }}>
                {passwordError && (
                  <span style={{ color: "red" }}>{passwordError}</span>
                )}
              </div>
            </label>
            <br />
            <label>
              Confirm New Password:
              <input
                type="password"
                value={confirmPassword}
                onChange={(e) => checkConfirmPassword(e.target.value)}
                required
              />
              <div style={{ minHeight: "18px", fontSize: "0.9em" }}>
                {confirmPassword && (
                  <span
                    style={{
                      color:
                        confirmPasswordError === "Passwords match"
                          ? "green"
                          : "red",
                    }}
                  >
                    {confirmPasswordError}
                  </span>
                )}
              </div>
            </label>
            <br />
            <div className="profile-btn-row">
              <button type="submit">Change Password</button>
              <button
                type="button"
                onClick={() => setShowChangePassword(false)}
              >
                Cancel
              </button>
            </div>
          </form>
        ) : (
          <div>
            {user.profile_image && (
              <div className="profile-header-row">
                <img
                  src={`data:image/jpeg;base64,${user.profile_image}`}
                  alt="Profile"
                  className="profile-image"
                />
                <span className="display-name">{user.display_name}</span>
              </div>
            )}

            <p>
              <strong>Username:</strong> {user.username}
            </p>
            <p>
              <strong>Date of Birth:</strong>{" "}
              {user.dob ? user.dob.slice(0, 10) : ""}
            </p>
            <p>
              <strong>Premium:</strong> {user.is_premium ? "Yes" : "No"}
            </p>
            <p>
              <strong>Gender:</strong> {user.gender}
            </p>
            <p>
              <strong>Created At:</strong>{" "}
              {user.created_at ? user.created_at.split("T")[0] : ""}
            </p>

            {successMessage && (
              <div className="success-message">{successMessage}</div>
            )}

            <div className="profile-btn-row">
              <button
                className="firstPopUpButton"
                onClick={() => setEditMode(true)}
              >
                Edit Profile
              </button>
              <button
                className="firstPopUpButton"
                onClick={() => {
                  setShowChangePassword(true);
                  setSuccessMessage("");
                  setOldPassword("");
                  setNewPassword("");
                  setConfirmPassword("");
                  setOldPasswordError("");
                  setPasswordError("");
                  setConfirmPasswordError("");
                }}
              >
                Change Password
              </button>
              <button className="firstPopUpButton" onClick={onClose}>
                Close
              </button>
            </div>
          </div>
        )
      ) : (
        <p>Loading...</p>
      )}
    </div>
  );
};

export default ProfilePopup;
