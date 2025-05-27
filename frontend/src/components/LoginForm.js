import React from "react";
import { useNavigate } from "react-router-dom";
import "../styles/Login.css";

const LoginForm = ({ setUserId, setUserIsPremium, setUserIsAdmin }) => {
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
      const response = await fetch("http://localhost:5000/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          username: username.trim(),
          password: password.trim(),
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data?.message || "Invalid credentials");
      }

      const userId = data.id || data.user_id;
      const isPremium = data.is_premium || data.is_premium_user;
      // const isAdmin = data.is_admin || data.is_admin_user;

      // const isPremium = data.is_premium === 1;
      const isAdmin = data.user_role_id === 1;

      localStorage.setItem("userId", userId);
      localStorage.setItem("isPremium", isPremium);
      localStorage.setItem("isAdmin", isAdmin);

      setUserId(userId);
      setUserIsPremium(isPremium);
      setUserIsAdmin(isAdmin);
      console.log("Login successful:", data);

      setError("");
      navigate("/chat");
    } catch (err) {
      console.error("Login error:", err.message);
      setError("Login failed. Please check your username and password.");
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
            required
          />
        </div>
        {submitted && error && <p className="error">{error}</p>}
        <button type="submit">Login</button>
      </form>
      <p>
        Don't have an account? <a href="/register">Register here</a>
      </p>
    </div>
  );
};

export default LoginForm;
