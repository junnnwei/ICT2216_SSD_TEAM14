import React from "react";
import LoginForm from "../components/LoginForm";

function LoginPage({ setUserId }) {
  return (
    <div className="login-page">
      <LoginForm setUserId={setUserId} />
    </div>
  );
}

export default LoginPage;
