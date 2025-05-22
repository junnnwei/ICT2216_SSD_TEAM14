import React, { useEffect, useState } from "react";

const ProfilePopup = ({ onClose }) => {
  const [user, setUser] = useState(null);

  useEffect(() => {
    const userId = localStorage.getItem("userId");
    if(userId) {
      fetch(`http://localhost:5000/user/${userId}`)
        .then((res) => res.json())
        .then ((data) => setUser(data))
        .catch((err) => console.error("Failed to fetch user data", err));
    }
  }, []);

  return (
    <div className="profile-popup">
      <h3>Profile</h3>
      {user ? (
        <div>
          <p><strong>Username:</strong> {user.username}</p>
          <p><strong>Display Name:</strong> {user.display_name}</p>
          <p><strong>Email:</strong> {user.email}</p>
                    <p><strong>Date of Birth:</strong> {user.dob ? user.dob.split('T')[0] : ''}</p>
          <p><strong>Premium:</strong> {user.is_premium ? "Yes" : "No"}</p>
          <p><strong>Gender:</strong> {user.gender}</p>
          <p><strong>Created At:</strong> {user.created_at ? user.created_at.split('T')[0] : ''}</p>
          {user.profile_image && (
            <div>
              <strong>Profile Image:</strong><br />
              <img
                src={`data:image/jpeg;base64,${user.profile_image}`}
                alt="Profile"
                style={{ width: "100px", height: "100px", objectFit: "cover" }}
              />
            </div>
          )}
        </div>
      ) : (
        <p>Loading...</p>
      )}
      <button onClick={onClose}>Close</button>
    </div>
  );
};

export default ProfilePopup;
