import ForgotPasswordForm from "../components/ForgotPasswordForm";
import { useNavigate } from "react-router-dom";
import '../styles/ForgotPasswordPage.css'; 

function ForgotPasswordPage() {
  return (
    <div className="resetpassword-page">
      <ForgotPasswordForm />
    </div>
  );
}

export default ForgotPasswordPage;