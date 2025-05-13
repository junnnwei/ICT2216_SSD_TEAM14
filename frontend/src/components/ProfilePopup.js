import React from "react";

const ProfilePopup = ({ onClose }) => {
  return (
    <div className="profile-popup">
      <h3>Profile</h3>
      <button onClick={onClose}>Close</button>
    </div>
  );
};

export default ProfilePopup;
