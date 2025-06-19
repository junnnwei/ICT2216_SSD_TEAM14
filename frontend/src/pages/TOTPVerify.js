import { useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { API_BASE } from "../utils/api";
import "../styles/TOTPVerify.css";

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

      const data = res.data;

      setTotpToken(null); // clear temp token
      setUserId(data.id);
      setUserIsAdmin(data.role === 1);
      setUserIsPremium(data.isPremium);
      setIsFullyAuthenticated(true);
      // navigate("/chat");
      navigate(data.role === 1 ? "/admin" : "/chat");
    } catch (err) {
      console.error("Verification failed:", err);
      setError("Invalid code. Please try again.");
    }
  };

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

export default TOTPVerify;
