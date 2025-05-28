import React from "react";
import { useNavigate } from "react-router-dom";
import { useState } from "react";
import "../styles/ForgotPasswordPage.css";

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
    setSubmitted(false);
    const trimmedEmail = email.trim();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  
    if (!trimmedEmail) {
      setError("Email is required");
      return;
    }
  
    if (!emailRegex.test(trimmedEmail)) {
      setError("Invalid email format");
      return;
    }
  
    try {
      const response = await fetch("http://localhost:5000/forgotpassword", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: trimmedEmail }),
      });
  
      // You might want to check the response status here as well
      setSubmitted(true);
    } catch (err) {
      console.error("Error:", err.message);
      setError("An error occurred. Please try again later.");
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
        Return <a href="/login">Login</a>
      </p>
    </form>
    </div>
  );
};

export default ForgotPasswordForm;
