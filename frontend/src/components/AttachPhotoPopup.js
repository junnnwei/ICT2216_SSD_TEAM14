import React from "react";

const AttachPhotoPopup = ({
  onClose,
  handleFileChange,
  handleUpload,
  selectedFile,
}) => {
  return (
    <div className="settings-popup">
      <h3>Attach Photo</h3>
      <input type="file" accept="image/*" onChange={handleFileChange} />
      <button onClick={handleUpload} disabled={!selectedFile}>
        Upload
      </button>
      <button onClick={onClose}>Close</button>
    </div>
  );
};

export default AttachPhotoPopup;
