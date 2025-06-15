import React, { useState } from "react";
import { API_BASE } from "../utils/api";

const ResendVerificationPage = () => {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setStatus("");
    setLoading(true);

    const trimmedEmail = email.trim();

    // Basic validation
    const sitEmailRegex = /^[0-9]{7}@sit\.singaporetech\.edu\.sg$/;

     if (!sitEmailRegex.test(trimmedEmail)) {
        setStatus("Invalid email format. Must be your SIT email.");
        setLoading(false);
        return;
    }

    try {
      const res = await fetch(`${API_BASE}/resend-verification`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });

      const data = await res.text();

      if (res.ok) {
        setStatus("Verification email has been sent.");
      } else {
        setStatus(data);
      }
    } catch (err) {
      setStatus("Server error. Please try again later.");
    }

    setLoading(false);
  };

  return (
    <div className="resend-verification-page">
      <div className="resend-box">
        <h1>Resend Verification Email</h1>
        <p>Please enter your email to receive a new verification link.</p>
        <form onSubmit={handleSubmit}>
          <input
            type="email"
            placeholder="Enter your email"
            value={email}
            required
            onChange={(e) => {
                const val = e.target.value;
                if (!/['"<>\s]/.test(val)) {
                    setEmail(e.target.value)
                }
            }}
          />
          <button type="submit" disabled={loading}>
            {loading ? "Sending..." : "Send Email"}
          </button>
        </form>
        {status && (
          <p
            className={`status ${status.toLowerCase().includes("sent") ? "success" : "error"}`}
          >
            {status}
          </p>
        )}
      </div>
    </div>
  );
};

export default ResendVerificationPage;