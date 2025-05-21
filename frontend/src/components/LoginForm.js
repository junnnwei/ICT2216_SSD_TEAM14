import React from "react";
// import "../styles/RegisterPage.css";
import { useNavigate } from "react-router-dom";

const LoginForm = () => {
  const [username, setUsername] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [submitted, setSubmitted] = React.useState(false);
  const [error, setError] = React.useState("");

  const navigate = useNavigate();

  // // route to reset password page
  // function resetPassword() {
  //   const navigation = useNavigate();

  //   const handleResetPassword = () => {
  //     navigation("/reset-password");
  //   };
  // }

  // // route to register page
  // function register() {
  //   const navigation = useNavigate();

  //   const handleRegister = () => {
  //     navigation("/register");
  //   };
  // }

  // handle username
  const handleUserName = (e) => {
    setUsername(e.target.value);
    setSubmitted(false);
  };

  // handle pw
  const handlePassword = (e) => {
    setPassword(e.target.value);
    setSubmitted(false);
  };

  // handle submit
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
        username,
        password,
      }),
    });

    if (!response.ok) {
      throw new Error("Invalid credentials");
    }

    const data = await response.json();
    console.log("Login success:", data);
    setError("");
    // back to main page
    navigate("/main");
  } catch (err) {
    console.error(err);
    setError("Login failed. Please check your username and password.");
  }
};


  // create the login form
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
      {submitted && !error && <p className="success">Login successful!</p>}
      <p>
        Don't have an account? <a href="/register">Register here</a>
      </p>
      <p>
        Forgot your password? <a href="/reset-password">Reset it here</a>
      </p>
    </div>
  );
};

export default LoginForm;
