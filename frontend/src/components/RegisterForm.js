import React from "react";
import { useNavigate } from "react-router-dom";
import "../styles/RegisterPage.css";

const RegisterForm = () => {
  const [username, setUsername] = React.useState("");
  const [displayName, setDisplayName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [dateOfBirth, setDateOfBirth] = React.useState("");
  const [gender, setGender] = React.useState("");

  const navigate = useNavigate();

  const [submitted, setSubmitted] = React.useState(false);
  const [error, setError] = React.useState("");

  //username
  const handleUserName = async (e) => {
    const value = e.target.value;
    setUsername(value);
    setSubmitted(false);

    const res = await fetch(
      `http://localhost:5000/check_username?username=${value}`
    );
    const data = await res.json();
    if (data.exists) {
      setError("Username already exists. Please choose another.");
    } else {
      setError("");
    }
  };

  // display name
  const handleDisplayName = (e) => {
    setDisplayName(e.target.value);
    setSubmitted(false);
  };

  // email
  const handleEmail = async (e) => {
    const value = e.target.value;
    setEmail(value);
    setSubmitted(false);

    const emailRegex = /^[0-9]{7}@sit\.singaporetech\.edu\.sg$/;
    if (!emailRegex.test(value)) {
      setError("Email must be in the format 7digits@sit.singaporetech.edu.sg");
      return;
    }

    const res = await fetch(`http://localhost:5000/check_email?email=${value}`);
    const data = await res.json();
    if (data.exists) {
      setError("Email already exists. Please use another.");
    } else {
      setError("");
    }
  };

  // password
  const handlePassword = (e) => {
    const value = e.target.value;
    setPassword(value);
    setSubmitted(false);

    const pwRegex =
      /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?#&])[A-Za-z\d@$!%*?#&]{8,}$/;
    if (!pwRegex.test(value)) {
      setError(
        "Password must be at least 8 characters, including upper, lower, number, and special char."
      );
    } else {
      setError("");
    }
  };

  // confirm password
  const handleConfirmPassword = (e) => {
    const value = e.target.value;
    setConfirmPassword(value);
    setSubmitted(false);

    if (value !== password) {
      setError("Passwords do not match");
    } else {
      setError("");
    }
  };

  // date of birth
  const handleDateOfBirth = (e) => {
    const value = e.target.value;
    setDateOfBirth(value);
    setSubmitted(false);

    const dob = new Date(value);
    const today = new Date();
    const minAgeDate = new Date(
      today.getFullYear() - 18,
      today.getMonth(),
      today.getDate()
    );

    if (dob > today) {
      setError("Date of birth cannot be in the future");
    } else if (dob > minAgeDate) {
      setError("You must be at least 18 years old to register");
    } else {
      setError("");
    }
  };

  // gender
  const handleGender = (e) => {
    setGender(e.target.value);
    setSubmitted(false);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (
      !username ||
      !displayName ||
      !email ||
      !password ||
      !confirmPassword ||
      !dateOfBirth ||
      !gender
    ) {
      setError("Please fill in all required fields.");
      return;
    }

    const emailRegex = /^[0-9]{7}@sit\.singaporetech\.edu\.sg$/;
    const pwRegex =
      /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?#&])[A-Za-z\d@$!%*?#&]{8,}$/;
    const dob = new Date(dateOfBirth);
    const today = new Date();
    const minAgeDate = new Date(
      today.getFullYear() - 18,
      today.getMonth(),
      today.getDate()
    );

    // validation 
    
    // email validation
    if (!emailRegex.test(email)) {
      setError("Invalid email format.");
      return;
    }

    // password validation
    if (!pwRegex.test(password)) {
      setError("Password is too weak.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    // age validation
    if (dob > minAgeDate) {
      setError("You must be at least 18 years old.");
      return;
    }

    try {
      const response = await fetch("http://localhost:5000/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username,
          display_name: displayName,
          email,
          password,
          dob: dateOfBirth,
          gender,
        }),
      });

      if (!response.ok) {
        const message = await response.text();
        throw new Error(message || "Failed to register.");
      }

      const data = await response.json();
      console.log("Registration successful:", data);
      setSubmitted(true);
      navigate("/login");
    } catch (error) {
      console.error("Error:", error.message);
      setError("Registration failed. " + error.message);
    }
  };

  return (
    <div className="form">
      <div>
        <h1>Registration</h1>
      </div>
      <div className="messages">
        {error && <p className="error">{error}</p>}
        {submitted && <p className="success">Registration successful!</p>}
      </div>
      <form>
        <label className="input">Username</label>
        <input
          type="text"
          value={username}
          onChange={handleUserName}
          placeholder="Enter your username"
        />
        <label className="input">Display Name</label>
        <input
          type="text"
          value={displayName}
          onChange={handleDisplayName}
          placeholder="Enter your display name"
        />
        <label className="input">Email</label>
        <input
          type="email"
          value={email}
          onChange={handleEmail}
          placeholder="Enter your email"
        />
        <label className="label">Password</label>
        <input
          type="password"
          value={password}
          onChange={handlePassword}
          placeholder="Enter your password"
        />
        <label className="label">Confirm Password</label>
        <input
          type="password"
          value={confirmPassword}
          onChange={handleConfirmPassword}
          placeholder="Confirm your password"
        />
        <label className="label">Date of Birth</label>
        <input type="date" value={dateOfBirth} onChange={handleDateOfBirth} />
        <label className="label">Gender</label>
        <div className="gender">
          <input
            type="radio"
            value="male"
            checked={gender === "male"}
            onChange={handleGender}
          />{" "}
          Male
          <input
            type="radio"
            value="female"
            checked={gender === "female"}
            onChange={handleGender}
          />{" "}
          Female
          <input
            type="radio"
            value="other"
            checked={gender === "other"}
            onChange={handleGender}
          />{" "}
          Other
        </div>
        <div className="subButton">
          <button type="submit" onClick={handleSubmit}>
            Register
          </button>
        </div>
        <p className="haveAccount">
          Already have an account? <a href="/login">Login</a>
        </p>
      </form>
    </div>
  );
};

export default RegisterForm;
