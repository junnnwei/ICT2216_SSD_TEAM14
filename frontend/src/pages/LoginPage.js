import React from "react";
import PropTypes from "prop-types";
import LoginForm from "../components/LoginForm";

function LoginPage({
  setUserId,
  setUserIsAdmin,
  setUserIsPremium,
  setSetupToken,
  setTotpToken,
}) {
  return (
    <div className="login-page">
      <LoginForm
        setUserId={setUserId}
        setUserIsAdmin={setUserIsAdmin}
        setUserIsPremium={setUserIsPremium}
        setSetupToken={setSetupToken}
        setTotpToken={setTotpToken}
      />
    </div>
  );
}

LoginPage.propTypes = {
  setUserId: PropTypes.func.isRequired,
  setUserIsAdmin: PropTypes.func.isRequired,
  setUserIsPremium: PropTypes.func.isRequired,
  setSetupToken: PropTypes.func.isRequired,
  setTotpToken: PropTypes.func.isRequired,
};

export default LoginPage;
