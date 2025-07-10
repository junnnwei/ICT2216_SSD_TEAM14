import React from "react";
import PropTypes from "prop-types";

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

AttachPhotoPopup.propTypes = {
  onClose: PropTypes.func.isRequired,
  handleFileChange: PropTypes.func.isRequired,
  handleUpload: PropTypes.func.isRequired,
  selectedFile: PropTypes.string,
};

export default AttachPhotoPopup;
