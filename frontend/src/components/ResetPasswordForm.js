import React, { useState, useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { API_BASE } from "../utils/api";
import "../styles/ResetPasswordPage.css";

const ChangePassword = () => {
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
    const [searchParams] = useSearchParams();

  const navigate = useNavigate();

  const token = searchParams.get("token");

  //verify token once page has been loaded
  useEffect(() => {
    if (!token) {
      navigate("/forgotpassword");
      return;
    }

    const verifyToken = async () => {
      try {
        const res = await fetch(`${API_BASE}/verifytoken?token=${token}`);
        const data = await res.json();
        
        if (!res.ok || !data.valid) {
          alert(data.message || "Reset link expired or invalid.");
          setTimeout(() => navigate("/forgotpassword"), 3000);
        }
      } catch (err) {
        alert("Error verifying reset link.");
        navigate("/forgotpassword");
      }
    };

    verifyToken();
  }, [token, navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setMessage("");

    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    // const userId = localStorage.getItem("userId");
try{
    const res = await fetch(`${API_BASE}/resetpassword`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, newPassword, confirmPassword }),
    });

    const data = await res.json();
    if (!res.ok) {
      setError(data.message || "Error.");
    } else {
      setMessage("Password has been updated. Redirecting to login page...");
      setTimeout(() => navigate("/login"), 2000);
    }
    } catch (err) {
      setError("Something went wrong.");
    }
  };

  return (
    <div className="change-password-form">
      <h2>Change Password</h2>
      {error && <p className="error">{error}</p>}
      {message && <p className="success">{message}</p>}
      <form onSubmit={handleSubmit}>
        <div>
          <label>New Password:</label>
          <input
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="Enter new password"
            required
          />
        </div>
        <div>
          <label>Confirm New Password:</label>
          <input
            type="password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Re-enter new password"
            required
          />
        </div>
        <button type="submit">Reset Password</button>
        <p className="back-login">
          Return to <a href="/login">Login</a>
        </p>
      </form>
    </div>
  );
};

export default ChangePassword;
