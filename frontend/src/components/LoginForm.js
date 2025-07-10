import React, { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import "../styles/Login.css";
import { API_BASE } from "../utils/api";
import { fetchWithAuth } from "../utils/fetchWithAuth";
import Turnstile from "react-turnstile";
import { Link } from "react-router-dom";
import PropTypes from "prop-types";

const LoginForm = ({
  setUserId,
  setUserIsAdmin,
  setUserIsPremium,
  setSetupToken,
  setTotpToken,
}) => {
  const [captchaKey, setCaptchaKey] = useState(0);
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [turnstileToken, setTurnstileToken] = useState("");
  const [submitted, setSubmitted] = React.useState(false);
  const [error, setError] = React.useState("");
  const [rememberMe, setRememberMe] = useState(false);

  const navigate = useNavigate();

  // email
  const handleEmail = (e) => {
    setEmail(e.target.value);
    setSubmitted(false);
  };

  // password
  const handlePassword = (e) => {
    setPassword(e.target.value);
    setSubmitted(false);
  };

  //submit
  const handleSubmit = async (e) => {
    setError("");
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
          rememberMe,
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
        } else if (data?.message === "Invalid credentials.") {
          setError("Wrong username or password. Please try again.");
        } else if (data?.message === "CAPTCHA verification failed.") {
          setError("CAPTCHA Failed. Please try again.");
        } else if (
          data?.message === "Please verify your email before logging in."
        ) {
          setError(
            <>
              Email pending verification. Didn&apos;t receive it?
              <br />
              <br />
              <Link to="/resend-verification" className="link-glow">
                Resend Verification
              </Link>
            </>
          );
        } else if (data?.message?.startsWith("Account locked")) {
          setError(data.message);
        } else {
          setError("Login failed. Please try again.");
        }

        setCaptchaKey((k) => k + 1);
        setTurnstileToken(""); // clear your token state
        return;
      }

      // Already authenticated via refresh_token
      if (data.alreadyAuthenticated) {
        const meRes = await fetchWithAuth(`${API_BASE}/me`, {
          method: "GET",
          credentials: "include",
        });

        if (!meRes.ok) {
          setError("Failed to retrieve user session. Try again.");
          return;
        }

        const user = await meRes.json();
        setUserId(user.id);
        setUserIsAdmin(user.role === 1);
        setUserIsPremium(user.isPremium);

        // Next: check if vault is already set up
        const vaultCheck = await fetchWithAuth(`${API_BASE}/vault/exists`, {
          method: "GET",
          credentials: "include", // send session cookie
        });

        const { exists } = await vaultCheck.json();

        if (!exists) {
          navigate("/vault-setup");
        } else {
          navigate(user.role === 1 ? "/admin" : "/vault-unlock");
        }

        return;
      }

      // TOTP not setup yet
      if (data.requireTotpSetup && data.setupToken) {
        setUserId(data.userId);
        setSetupToken(data.setupToken);
        navigate("/totp-setup");
        return;
      }

      // If TOTP is already enabled:
      if (data.totpRequired && data.totpToken) {
        setUserId(data.userId);
        setTotpToken(data.totpToken);
        navigate("/totp-verify");
        return;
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
            theme="dark"
          />
        </div>
        <div>
          <input
            type="checkbox"
            checked={rememberMe}
            onChange={(e) => setRememberMe(e.target.checked)}
          />{" "}
          Remember Me
        </div>
        {submitted && error && <div className="error">{error}</div>}
        <button type="submit">Login</button>
      </form>
      <p>
        Don&apos;t have an account? <a href="/register">Register here</a>
      </p>
      <p>
        Forgotten your password? <a href="/forgotpassword">Reset password</a>
      </p>
    </div>
  );
};

LoginForm.propTypes = {
  setUserId: PropTypes.func.isRequired,
  setUserIsAdmin: PropTypes.func.isRequired,
  setUserIsPremium: PropTypes.func.isRequired,
  setSetupToken: PropTypes.func.isRequired,
  setTotpToken: PropTypes.func.isRequired,
};

export default LoginForm;
