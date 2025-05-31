import React from "react";
import { useNavigate } from "react-router-dom";
import "../styles/Login.css";
import { API_BASE } from '../utils/api';

const LoginForm = ({ setUserId, setUserIsAdmin, setUserIsPremium }) => {
  const [username, setUsername] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [submitted, setSubmitted] = React.useState(false);
  const [error, setError] = React.useState("");

  const navigate = useNavigate();

  //username
  const handleUserName = (e) => {
    setUsername(e.target.value);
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
        body: JSON.stringify({
          username: username.trim(),
          password: password.trim(),
        }),
      });

      let data = {};
      try {
        data = await response.json();
      } catch (err) {
        console.error("Failed to parse server response:", err);
      }

      // Error messages
      if (!response.ok) {
        if (data?.message === "This account has been banned.") {
          setError("This account is banned. Please contact support.");
        } else if (data?.message === "Invalid credentials") {
          setError("Wrong password. Please try again.");
        } else if (data?.message === "User not found") {
          setError("Username does not exist.");
        } else {
          setError("Login failed. Please try again.");
        }
        return;
      }

      // Successful login
      const userId = data.id;
      const isPremium = data.is_premium === 1;
      const isAdmin = data.user_role_id === 1;

      localStorage.setItem("userId", userId);
      localStorage.setItem("isPremium", isPremium);
      localStorage.setItem("isAdmin", isAdmin);

      setUserId(userId);
      setUserIsAdmin(isAdmin);
      setUserIsPremium(isPremium);

      setError("");
      navigate("/chat");
    } catch (err) {
      console.error("Login error:", err.message);
      setError("Something went wrong. Please try again later.");
    }
  };

  return (
    <div className="login-form">
      <h2>Login</h2>
      <form onSubmit={handleSubmit}>
        <div className="form-group">
          <label htmlFor="username">Username:</label>
          <input
            type="text"
            id="username"
            value={username}
            onChange={handleUserName}
            placeholder="Enter your username"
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
            placeholder="Enter your password"
            required
          />
        </div>
        {submitted && error && <p className="error">{error}</p>}
        <button type="submit">Login</button>
      </form>
      <p>
        Don't have an account? <a href="/register">Register here</a>
      </p>
        <p>Forgotten your password? <a href="/forgotpassword">Reset password</a>
      </p>
    </div>
  );
};

export default LoginForm;
