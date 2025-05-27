import React, { useEffect, useState } from "react";

const SettingsPopup = ({ onClose }) => {
  const [user, setUser] = useState(null);
  const [oldPasswordError, setOldPasswordError] = useState("");
  const [showChangePassword, setShowChangePassword] = useState(false);

  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [passwordError, setPasswordError] = useState("");
  const [confirmPasswordError, setConfirmPasswordError] = useState("");

  const [successMessage, setSuccessMessage] = useState("");
  

  // Fetch user info
  const fetchUser = async () => {
    const userId = localStorage.getItem("userId");
    if (userId) {
      const res = await fetch(`http://localhost:5000/user/${userId}`);
      const data = await res.json();
      setUser(data);
    }
  };

  useEffect(() => {
    fetchUser();
  }, []);

  // Buy Premium handler
  const handleBuyPremium = async () => {
    const userId = localStorage.getItem("userId");
    const response = await fetch("http://localhost:5000/create-checkout-session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId }),
    });
    const data = await response.json();
    if (data.url) {
      window.location.href = data.url;
    } else {
      alert("Error: Could not get Stripe URL.");
    }
  };

  const checkOldPassword = async (value) => {
  setOldPasswordError(""); // Clear previous error
  const userId = localStorage.getItem("userId");
  if (!value) return;
  const response = await fetch("http://localhost:5000/user/check-password", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      userId,
      oldPassword: value
    }),
  });

    const data = await response.json();
    if (data.success) {
      setOldPasswordError("Old password match");
    } else if (data.message && data.message.toLowerCase().includes("old password")) {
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

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setPasswordError("");
    setOldPasswordError("");
    if (newPassword !== confirmPassword) {
      setPasswordError("New password and confirm password do not match.");
      return;
    }
    const userId = localStorage.getItem("userId");
    const response = await fetch("http://localhost:5000/user/change-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userId,
        oldPassword,
        newPassword,
      }),
    });
    const data = await response.json();
      if (data.success) {
        setSuccessMessage("Password changed successfully!");
        setShowChangePassword(false);
        setOldPassword("");
        setNewPassword("");
        setConfirmPassword("");
      } else {
        // Check for old password error
        if (data.message && data.message.toLowerCase().includes("old password")) {
          setOldPasswordError(data.message);
        } else {
          setPasswordError(data.message || "Failed to change password.");
        }
      }
    };

    return (
    <div className="settings-popup">
      <h3>Settings</h3>
      {showChangePassword ? (
        <form onSubmit={handleChangePassword}>
            <label>
              Old Password:
              <input
                type="password"
                value={oldPassword}
                onChange={e => setOldPassword(e.target.value)}
                onBlur={e => checkOldPassword(e.target.value)}
                required
              />
            </label>
            {oldPasswordError && (
              <div
                style={{
                  color: oldPasswordError === "Old password match" ? "green" : "red",
                  fontSize: "0.9em"
                }}
              >
                {oldPasswordError}
              </div>
            )}
            <br />
            <label>
              New Password:
              <input
                type="password"
                value={newPassword}
                onChange={e => setNewPassword(e.target.value)}
                onFocus={() => checkOldPassword(oldPassword)}
                required
              />
            </label>
            <br />
            <label>
              Confirm New Password:
              <input
                type="password"
                value={confirmPassword}
                onChange={e => checkConfirmPassword(e.target.value)}
                required
              />
              {confirmPasswordError && (
                <div
                  style={{
                    color: confirmPasswordError === "Passwords match" ? "green" : "red",
                    fontSize: "0.9em"
                  }}
                >
                  {confirmPasswordError}
                </div>
              )}
            </label>
            <br />
            {passwordError && <p style={{ color: "red" }}>{passwordError}</p>}
            <button type="submit"> Change Password</button>
            <button type="button" onClick={() => setShowChangePassword(false)}>
              Cancel
            </button>
          </form>

      ) : (
        <>
        <div className="settings-flex-row">
          <div className="settings-section">
             {user && user.is_premium ? (
        <div>
          <p style={{ fontWeight: "bold", color: "gold" }}>Premium User</p>
                <p>
                  As a premium user, you can enjoy
                  sending media in your chats!
                </p>
        </div>
        
      ) : (
        <button onClick={handleBuyPremium}>Buy Premium</button>
        
      )}

      {successMessage && (
        <div className="success-message">
          {successMessage}
        </div>
        
      )}
    
      </div>
        <div className="settings-divider"></div>
          <div className="settings-section" style={{ alignItems: "center" }}>
          <button onClick={() => {
            setShowChangePassword(true);
            setSuccessMessage("");
            setOldPassword("");
            setNewPassword("");
            setConfirmPassword("");
            setOldPasswordError("");
            setPasswordError("");
            setConfirmPasswordError("");
          }}>
            Change Password
            
          </button>
          </div>
        </div>
         <div style={{ display: "flex", justifyContent: "center", marginTop: "24px" }}>
          <button onClick={onClose}>Close</button>
        </div>
        
        </>
      )}
    
    </div>
    
    
  );
};

export default SettingsPopup;