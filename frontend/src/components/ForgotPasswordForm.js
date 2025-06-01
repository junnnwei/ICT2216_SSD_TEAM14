import React from "react";
import { useNavigate } from "react-router-dom";
import { useState } from "react";
import "../styles/ForgotPasswordPage.css";
import { API_BASE } from "../utils/api";


const ForgotPasswordForm = () => {
  const [email, setEmail] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");

  const navigate = useNavigate();

  const handleEmail = async (e) => {
    const value = e.target.value;
    setEmail(value);
    setError("");
    setSubmitted(false);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSubmitted(false);

    try {
      const response = await fetch(`${API_BASE}/forgotpassword`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });

      const data = await response.json();

      // Debugging (temp): Log raw response to console
    console.log("Forgot password response:", data);
    
      if (!response.ok) {
      // If response status is not OK (e.g., 400 or 500)
      setError(data.message || "Something went wrong.");
      setSubmitted(false);
    } else {
      // Success response (status 200)
      setSubmitted(true);
      setError("");
    }
      //resetpassword page will be redirected from users email
        // setTimeout(() => {
        //   navigate("/resetpassword");
        // }, 2500); // Timeout to redirect to reset password page

    } catch (err) {
       console.error("Network or server error:", err); // For debugging
       setSubmitted(true); 
    }
  };

  return (
    <div className="reset-form">
      <h1>Forgot Password</h1>
      <div className="messages">
        {error && <p className="error">{error}</p>}
        {submitted && (
          <p className="success">
            If the email exists in our system, we will send you a reset link.
          </p>
        )}
      </div>
      <form onSubmit={handleSubmit}>
        <label className="input">Enter your email</label>
        <input
          type="email"
          value={email}
          onChange={handleEmail}
          placeholder="e.g. 1234567@sit.singaporetech.edu.sg"
        />
        <div className="subButton">
          <button type="submit">Submit</button>
        </div>
        <p className="haveAccount">
          Return to <a href="/login">Login</a>
        </p>
      </form>
    </div>
  );
};

export default ForgotPasswordForm;
