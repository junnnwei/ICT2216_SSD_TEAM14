import React from "react";
import LoginForm from "../components/LoginForm";

function LoginPage({ setUserId, setUserIsAdmin, setUserIsPremium }) {
  return (
    <div className="login-page">
      <LoginForm
        setUserId={setUserId}
        setUserIsAdmin={setUserIsAdmin}
        setUserIsPremium={setUserIsPremium} />
    </div>
  );
}

export default LoginPage;
