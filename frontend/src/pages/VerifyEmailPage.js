import React, { useState, useRef } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { API_BASE } from "../utils/api";
import "../styles/VerifyEmailPage.css";

const VerifyEmailPage = () => {
  const [params] = useSearchParams();
  const token = params.get("token");
  const [status, setStatus] = useState("Verifying...");
  const [showCheck, setShowCheck] = useState(false);
  const [showCross, setShowCross] = useState(false);
  const navigate = useNavigate();
  const hasVerified = useRef(false);

  const verify = async () => {
  if (!token || hasVerified.current) return;

  hasVerified.current = true;

  try {
    const res = await fetch(`${API_BASE}/verifyemail`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ token }),
    });

    const text = await res.text();

    if (res.ok) {
      setShowCheck(true);
      setStatus("Email verified! Redirecting to login in 3 seconds...");
      setTimeout(() => {
        navigate("/login");
      }, 3000);
    } else {
      setShowCross(true);
      setStatus(text);
    }
  } catch (err) {
    setShowCross(true);
    setStatus("Server error. Please try again later.");
  }
};

  return (
    <div className="verify-email-page">
      <div className="verify-email-box">
        {showCheck && (
          <div className="tick-animation">
            <svg viewBox="0 0 52 52">
              <circle className="circle" cx="26" cy="26" r="25" fill="none" />
              <path className="check" fill="none" d="M14 27l7 7 17-17" />
            </svg>
          </div>
        )}

        {showCross && (
          <div className="cross-animation">
            <svg viewBox="0 0 52 52">
              <circle className="circle" cx="26" cy="26" r="25" fill="none" />
              <path className="cross1" d="M18 18 L34 34" />
              <path className="cross2" d="M34 18 L18 34" />
            </svg>
          </div>
        )}

        {!showCheck && !showCross && (
          <>
          <h1 className="verify-title">Please verify your email</h1>
          <button className="verify-button" onClick={verify}>Verify My Email</button>
          </>
        )}

        {(showCheck || showCross) && (
          <h1 className={showCheck ? "verified-message" : "error-message"}>
            {status}
          </h1>
        )}

        {showCheck && <p className="subtext">Redirecting to login...</p>}
      </div>
    </div>
  );
};

export default VerifyEmailPage;
