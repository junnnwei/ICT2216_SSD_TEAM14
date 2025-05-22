import React from "react";
import LoginForm from "../components/LoginForm";
import { useNavigate } from "react-router-dom";
import { useEffect } from "react";

function LoginPage({setUserId}) {
  return (
    <div className="login-page">
      <LoginForm setUserId={setUserId}/>
    </div>
  );
}

export default LoginPage;
