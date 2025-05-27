import RegisterForm from "../components/RegisterForm";
import { useNavigate } from "react-router-dom";
import '../styles/RegisterPage.css'; 

function RegisterPage() {
  return (
    <div className="register-page">
      <RegisterForm />
    </div>
  );
}

export default RegisterPage;