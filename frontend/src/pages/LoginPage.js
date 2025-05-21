import React from "react";
import LoginForm from "../components/LoginForm";
import { useNavigate } from "react-router-dom";
import { useEffect } from "react";

function LoginPage() {
  return (
    <div className="login-page">
      <LoginForm />
    </div>
  );
}

export default LoginPage;
