import React, { useEffect, useState } from "react";

const FriendProfilePopup = ({ userId, onClose, userIsAdmin }) => {
  const [user, setUser] = useState(null);

  useEffect(() => {
    if (userId) {
      fetch(`http://localhost:5000/user/${userId}`)
        .then((res) => res.json())
        .then((data) => setUser(data))
        .catch((err) => console.error("Failed to fetch user data", err));
    }
  }, [userId]);

  if (!userId) return null;

  return (
    <div className="profile-popup">
      <h3>{user ? `${user.display_name}'s Profile` : "Friend Profile"}</h3>
{user ? (
      <div>
        <div className="profile-header-row">
          {user.profile_image && (
            <img
              src={`data:image/jpeg;base64,${user.profile_image}`}
              alt="Profile"
              className="profile-image"
            />
          )}
        </div>
        <p><strong>Username:</strong> {user.username}</p>
        <p><strong>Email:</strong> {user.email}</p>
        <p><strong>Date of Birth:</strong> {user.dob ? user.dob.split("T")[0] : ""}</p>
        <p><strong>Gender:</strong> {user.gender}</p>
      </div>
    ) : (
      <p>Loading...</p>
    )}
    <button onClick={onClose}>Close</button>

    
      {userIsAdmin && (
        <button
          onClick={async () => {
            try {
              await fetch(`http://localhost:5000/user/${userId}/ban`, {
                method: "PUT",
              });
              alert("User has been banned.");
              onClose();
            } catch (err) {
              alert("Failed to ban user.");
            }
          }}
          style={{ backgroundColor: "red", color: "white", marginLeft: "10px" }}
        >
          Ban User
        </button>
      )}
    </div>
  );
};

export default FriendProfilePopup;