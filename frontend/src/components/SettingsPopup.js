import React from "react";

const SettingsPopup = ({ onClose }) => {
  return (
    <div className="settings-popup">
      <h3>Settings</h3>
      <button onClick={onClose}>Close</button>
    </div>
  );
};

export default SettingsPopup;
