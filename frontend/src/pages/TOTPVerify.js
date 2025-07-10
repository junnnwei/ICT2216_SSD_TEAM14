import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { API_BASE } from "../utils/api";
import { setCsrfToken } from "../utils/csrfStore";
import { fetchWithAuth } from "../utils/fetchWithAuth";
import "../styles/TOTPVerify.css";
import PropTypes from "prop-types";

const TOTPVerify = ({
  totpToken,
  setTotpToken,
  setUserId,
  setUserIsAdmin,
  setUserIsPremium,
  setIsFullyAuthenticated,
}) => {
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [redirectToLogin, setRedirectToLogin] = useState(false);
  const navigate = useNavigate();

  const handleVerify = async () => {
    try {
      const res = await axios.post(
        `${API_BASE}/totp/verify-login`,
        { token: code },
        {
          headers: {
            Authorization: `Bearer ${totpToken}`,
          },
          withCredentials: true,
        }
      );

      // Obtain backend verification using temporary token from TOTP
      const data = res.data;
      console.log("TOTP verification response:", data);
      setTotpToken(null); // clear temp token
      setUserId(data.id);
      setUserIsAdmin(data.role === 1);
      setUserIsPremium(data.isPremium);
      setIsFullyAuthenticated(true);

      setCsrfToken(data.csrf_token);
      console.log("CSRF token set:", data.csrf_token);
      // Next: check if vault is already set up
      const vaultCheck = await fetchWithAuth(`${API_BASE}/vault/exists`, {
        method: "GET",
        credentials: "include", // send session cookie
      });

      const { exists } = await vaultCheck.json();

      if (!exists) {
        navigate(data.role === 1 ? "/admin" : "/vault-setup");
      } else {
        navigate(data.role === 1 ? "/admin" : "/vault-unlock");
      }
    } catch (err) {
      const responseMessage = err.response?.data?.message || "Invalid token. Please try again.";

      if (responseMessage.startsWith("Account locked")) {
        setError(responseMessage);
        setRedirectToLogin(true);
      } else if (responseMessage === "Invalid TOTP format. Must be a 6-digit number.") {
        setError("Invalid format. Please enter a 6-digit code.");
      } else if (responseMessage === "Invalid or expired TOTP login token." || responseMessage === "Missing TOTP token.") {
        setError("Invalid token. Please try again.");
        
        try {
          await fetch(`${API_BASE}/logout`, {
            method: "POST",
            credentials: "include",
          });
        } catch (err) {
          console.error("Logout failed:", err);

        } finally {
          setUserId(null);
          window.location.href = "/login";
        }

      } else {
        setError("Verification failed. Please try again.");
      }
    }
  };

  // Navigate back to /login
  useEffect(() => {
    if (redirectToLogin) {
      const timer = setTimeout(() => {
        navigate("/login");
      }, 3000);
      return () => clearTimeout(timer);
    }
  }, [redirectToLogin, navigate]);

  return (
    <div className="totp-verify-container">
      <h2>Enter 2FA Code</h2>
      <input
        type="text"
        inputMode="numeric"
        pattern="\d{6}"
        maxLength={6}
        value={code}
        onChange={(e) => {
          const onlyDigits = e.target.value.replace(/\D/g, ""); // remove non-digits
          setCode(onlyDigits);
        }}
        placeholder="6-digit code"
      />
      <button onClick={handleVerify}>Verify</button>
      {error && <p className="error">{error}</p>}
    </div>
  );
};

TOTPVerify.propTypes = {
  totpToken: PropTypes.string.isRequired,
  setTotpToken: PropTypes.func.isRequired,
  setUserId: PropTypes.func.isRequired,
  setUserIsAdmin: PropTypes.func.isRequired,
  setUserIsPremium: PropTypes.func.isRequired,
  setIsFullyAuthenticated: PropTypes.func.isRequired,
};

export default TOTPVerify;
