import React from "react";
// import "../styles/RegisterPage.css";
import { useNavigate } from "react-router-dom";

const RegisterForm = () => {
  const [username, setUsername] = React.useState("");
  const [displayName, setDisplayName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [dateOfBirth, setDateOfBirth] = React.useState("");
  // const [profileimage, setProfileImage] = React.useState(null);
  const [gender, setGender] = React.useState("");

  const navigate = useNavigate();

  // check for errors
  const [submitted, setSubmitted] = React.useState(false);
  const [error, setError] = React.useState("");

  //handle username
  const handleUserName = (e) => {
    setUsername(e.target.value);
    setSubmitted(false);
    if (
      // duplicate username
      username === "existingUser"
    ) {
      setError("Username already exists");
    } else {
      setError("");
    }
  };

  // handle display name
  const handleDisplayName = (e) => {
    setDisplayName(e.target.value);
    setSubmitted(false);
  };

  // handle email
  const handleEmail = (e) => {
    setEmail(e.target.value);
    setSubmitted(false);

    const emailRegex = /\S+@\S+\.\S+/;
    if (!emailRegex.test(e.target.value)) {
      setError("Invalid email format");
    } else {
      setError("");
    }
  };

  // handle password
  const handlePassword = (e) => {
    setPassword(e.target.value);
    setSubmitted(false);
    if (password.length < 8) {
      // set complex pw
      setError("Password must be at least 8 characters long");
    } else setError("");
  };

  // cfm pw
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

  // DOB
  const handleDateOfBirth = (e) => {
    setDateOfBirth(e.target.value);
    setSubmitted(false);

    const dob = new Date(e.target.value);
    const minDate = new Date();
    const today = new Date();
    minDate.setFullYear(today.getFullYear() - 12);

    if (dob > today) {
      setError("Date of birth cannot be in the future");
    } else if (dob > minDate) {
      setError("You must be at least 12 years old to register");
    }
  };

  // Profile pic
  // const handleProfileImage = (e) => {
  //   const file = e.target.files[0];
  //   if (file) {
  //     const reader = new FileReader();
  //     reader.onloadend = () => {
  //       setProfileImage(reader.result);
  //     };
  //     reader.readAsDataURL(file);
  //   }
  // };

  // gender
  const handleGender = (e) => {
    setGender(e.target.value);
    setSubmitted(false);
  };

  // handle form submission
  const handleSubmit = async (e) => {
    e.preventDefault();

    if (password !== confirmPassword) {
      setError("Passwords do not match");
      return;
    }

    try {
      const response = await fetch("http://localhost:5000/register", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          username: username,
          display_name: displayName,
          email: email,
          password: password,
          dob: dateOfBirth,
          gender: gender,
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
          onChange={handleUserName}
          type="text"
          value={username}
          placeholder="Enter your username"
        />

        <br />
        <label className="input">DisplayName</label>
        <input
          onChange={handleDisplayName}
          type="text"
          value={displayName}
          placeholder="Enter your display name"
        />
        <br />
        <label className="input">Email</label>
        <input
          onChange={handleEmail}
          type="email"
          value={email}
          placeholder="Enter your email"
        />

        <br />
        <label className="label">Password</label>
        <input
          onChange={handlePassword}
          type="password"
          value={password}
          placeholder="Enter your password"
        />

        <br />
        <label className="label">Confirm Password</label>
        <input
          onChange={handleConfirmPassword}
          type="password"
          value={confirmPassword}
          placeholder="Confirm your password"
        />

        <br />

        <label className="label">Date of Birth</label>
        <input
          onChange={handleDateOfBirth}
          type="date"
          value={dateOfBirth}
          placeholder="Enter your date of birth"
        />

        <br />
        {/* <label className="label">Profile Image</label>
        <input onChange={handleProfileImage} type="file" accept="image/*" /> */}

        <br />
        <label className="label">Gender</label>
        <div className="gender">
          <input
            type="radio"
            id="Male"
            value="Male"
            checked={gender === "Male"}
            onChange={handleGender}
          />
          Male
          <input
            type="radio"
            id="Female"
            value="Female"
            checked={gender === "Female"}
            onChange={handleGender}
          />
          Female
          <input
            type="radio"
            id="Others"
            value="Others"
            checked={gender === "Others"}
            onChange={handleGender}
          />{" "}
          Others
        </div>

        <br />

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
