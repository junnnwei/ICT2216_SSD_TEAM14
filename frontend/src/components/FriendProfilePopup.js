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
      <h3>Friend Profile</h3>
      {user ? (
        <div>
          <p>
            <strong>ID:</strong> {user.id}
          </p>
          <p>
            <strong>Username:</strong> {user.username}
          </p>
          <p>
            <strong>Display Name:</strong> {user.display_name}
          </p>
          <p>
            <strong>Email:</strong> {user.email}
          </p>
          <p>
            <strong>Date of Birth:</strong>{" "}
            {user.dob ? user.dob.split("T")[0] : ""}
          </p>
          <p>
            <strong>Premium:</strong> {user.is_premium ? "Yes" : "No"}
          </p>
          <p>
            <strong>Gender:</strong> {user.gender}
          </p>
          <p>
            <strong>Created At:</strong>{" "}
            {user.created_at ? user.created_at.split("T")[0] : ""}
          </p>
          {user.profile_image && (
            <div>
              <strong>Profile Image:</strong>
              <br />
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