import React from "react";
import LoginForm from "../components/LoginForm";

function LoginPage({ setUserId, setUserIsAdmin, setUserIsPremium, setSetupToken, setTotpToken }) {
  return (
    <div className="login-page">
      <LoginForm
        setUserId={setUserId}
        setUserIsAdmin={setUserIsAdmin}
        setUserIsPremium={setUserIsPremium}
        setSetupToken={setSetupToken}
        setTotpToken={setTotpToken} />
    </div>
  );
}

export default LoginPage;
