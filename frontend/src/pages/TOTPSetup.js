import { useEffect, useState } from "react";
import axios from "axios";
import { QRCodeSVG } from "qrcode.react";
import { useNavigate } from "react-router-dom";
import { API_BASE } from "../utils/api";
import "../styles/TOTPSetup.css";
import LoadingSpinner from "../components/LoadingSpinner";
import PropTypes from "prop-types";

const TOTPSetup = ({ setupToken, setSetupToken }) => {
  const [otpUrl, setOtpUrl] = useState("");
  const [token, setToken] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    if (!setupToken) {
      setError("No setup token provided.");
      navigate("/login");
      return;
    }

    const init = async () => {
      try {
        const statusRes = await axios.get(`${API_BASE}/totp/status`, {
          headers: {
            Authorization: `Bearer ${setupToken}`,
          },
        });

        if (statusRes.data?.totp_enabled) {
          setError("TOTP is already enabled. Please log in again.");
          setLoading(false);
          return;
        }

        const qrRes = await axios.post(
          `${API_BASE}/totp/setup`,
          {},
          {
            headers: {
              Authorization: `Bearer ${setupToken}`,
            },
          }
        );

        setOtpUrl(qrRes.data.otpauth_url);
      } catch (err) {
        console.error("TOTP setup error:", err);
        setError("Failed to initialize TOTP setup.");
      } finally {
        setLoading(false);
      }
    };

    init();

    return () => {
      if (typeof setSetupToken === "function") setSetupToken(null);
    };
  }, [setupToken, navigate, setSetupToken]);

  const handleVerify = async () => {
    try {
      await axios.post(
        `${API_BASE}/totp/verify`,
        { token },
        {
          headers: {
            Authorization: `Bearer ${setupToken}`,
          },
        }
      );

      if (typeof setSetupToken === "function") setSetupToken(null);
      setError("");
      setSuccess("2FA setup complete. Redirecting back to login.");

      setLoading(true);

      setTimeout(() => {
        navigate("/login");
      }, 2000);
    } catch (err) {
      console.error("TOTP verification error:", err);
      setError("Invalid TOTP code. Please try again.");
    }
  };

  if (loading && !success) return <LoadingSpinner />;

  return (
    <div className="totp-setup-container">
      <h2>Set Up Two-Factor Authentication</h2>
      {otpUrl && (
        <div className="qr-section">
          <QRCodeSVG value={otpUrl} />
          <p>Scan with Google Authenticator or Authy</p>
        </div>
      )}
      <input
        type="text"
        inputMode="numeric"
        pattern="\d{6}"
        maxLength={6}
        placeholder="6-digit code"
        value={token}
        onChange={(e) => {
          const onlyDigits = e.target.value.replace(/\D/g, ""); // remove non-digits
          setToken(onlyDigits);
        }}
      />
      <button onClick={handleVerify}>Verify</button>
      {success && <p className="success">{success}</p>}
      {error && <p className="error">{error}</p>}
    </div>
  );
};

TOTPSetup.propTypes = {
  setupToken: PropTypes.string,
  setSetupToken: PropTypes.func.isRequired,
};

export default TOTPSetup;
