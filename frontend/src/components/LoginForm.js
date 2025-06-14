import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import "../styles/Login.css";
import { API_BASE } from "../utils/api";
import { fetchWithAuth } from "../utils/fetchWithAuth";
import Turnstile from "react-turnstile";

const LoginForm = ({ setUserId, setUserIsAdmin, setUserIsPremium }) => {
  const [captchaKey, setCaptchaKey] = useState(0);
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [turnstileToken, setTurnstileToken] = useState("");
  const [submitted, setSubmitted] = React.useState(false);
  const [error, setError] = React.useState("");

  const navigate = useNavigate();

  // email
  const handleEmail = (e) => {
    setEmail(e.target.value);
    setSubmitted(false);
  };

  // passowrd
  const handlePassword = (e) => {
    setPassword(e.target.value);
    setSubmitted(false);
  };

  //submit
  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitted(true);

    try {
      const response = await fetch(`${API_BASE}/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          email: email.trim(),
          password: password.trim(),
          turnstileToken,
        }),
      });

      let data = {};
      try {
        data = await response.json();
      } catch (err) {
        console.error("Failed to parse server response:", err);
      }

      console.log("Response received:", response);
      console.log("Parsed data:", data);

      // Error messages
      if (!response.ok) {
        if (data?.message === "This account has been banned.") {
          setError("This account is banned. Please contact support.");
        } else if (data?.message === "Invalid credentials.") {
          setError("Wrong username or password. Please try again.");
        } else if (data?.message === "CAPTCHA verification failed.") {
          setError("CAPTCHA Failed. Please try again.");
        } else if (data?.message === "Please verify your email before logging in.") {
          setError("Email pending verification. Please verify your email before logging in.")
        } else {
          setError("Login failed. Please try again.");
        }

        setCaptchaKey(k => k + 1);
        setTurnstileToken("");      // clear your token state
        return;
      }
      // Check if token is present in response
      const cookieToken = await fetchWithAuth(`${API_BASE}/me`, {
        method: "GET",
        credentials: "include",
      });
      
      if (!cookieToken.ok) {
        console.error("Failed to fetch user data:", cookieToken.statusText);
        setError("Failed to retrieve user data. Please try again.");
        return;
      }
      const tokenData = await cookieToken.json();
      const userId = tokenData.id;
      const isPremium = tokenData.isPremium;
      const isAdmin = tokenData.role === 1;
      console.log("role ID:", isAdmin);
      //localStorage.setItem("token", token);


      // Successful login
      //const userId = data.id;
      //const isPremium = data.is_premium === 1;
      //const isAdmin = data.user_role_id === 1;

      //localStorage.setItem("userId", userId);
      //localStorage.setItem("isPremium", isPremium);
      //localStorage.setItem("isAdmin", isAdmin);
      console.log("User ID:", userId);
      setUserId(userId);
      setUserIsAdmin(isAdmin);
      setUserIsPremium(isPremium);

      setError("");

      if (isAdmin) {
        navigate("/admin");
      } else {
        console.log("Moving to /chat");
        navigate("/chat");
      }
    } catch (err) {
      console.error("Login error:", err.message);
      setError("Something went wrong. Please try again later.");
    }
  };

  return (
    <div className="login-form">
      <h2>Welcome Back</h2>
      <form onSubmit={handleSubmit}>
        <div className="form-group">
          <label htmlFor="email">Email:</label>
          <input
            type="email"
            id="email"
            value={email}
            onChange={handleEmail}
            placeholder="Enter your email"
            required
          />
        </div>
        <div className="form-group">
          <label htmlFor="password">Password:</label>
          <input
            type="password"
            id="password"
            value={password}
            onChange={handlePassword}
            placeholder="••••••••"
            required
          />
        </div>

        <div className="captcha-wrapper">
          <Turnstile
            key={captchaKey}
            sitekey="0x4AAAAAABggEHopXzOti5eu"
            onVerify={setTurnstileToken}
          />
        </div>

        {submitted && error && <p className="error">{error}</p>}
        <button type="submit">Login</button>
      </form>
      <p>
        Don't have an account? <a href="/register">Register here</a>
      </p>
      <p>
        Forgotten your password? <a href="/forgotpassword">Reset password</a>
      </p>
    </div>
  );
};

export default LoginForm;
