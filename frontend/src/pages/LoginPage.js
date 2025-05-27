import React from "react";
import LoginForm from "../components/LoginForm";

function LoginPage({ setUserId, setUserIsAdmin }) {
  return (
    <div className="login-page">
      <LoginForm setUserId={setUserId} setUserIsAdmin={setUserIsAdmin} />
    </div>
  );
}

export default LoginPage;
