import React from "react";
import LoginForm from "../components/LoginForm";

function LoginPage({ setUserId, setUserIsPremium, setUserIsAdmin }) {
  return (
    <div className="login-page">
      <LoginForm
        setUserId={setUserId}
        setUserIsPremium={setUserIsPremium}
        setUserIsAdmin={setUserIsAdmin}
      />
    </div>
  );
}

export default LoginPage;
