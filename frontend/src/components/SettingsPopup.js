import React from "react";

const SettingsPopup = ({ onClose }) => {
  const handleBuyPremium = async () => {
    try {
      const response = await fetch("http://localhost:5000/create-checkout-session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });
      const data = await response.json();
      if (data.url) {
        window.location.href = data.url; // Redirect to Stripe Checkout
      } else {
        alert("Error: Could not get Stripe URL.");
      }
    } catch (error) {
      alert("Error connecting to payment service.");
    }
  };

  return (
    <div className="settings-popup">
      <h3>Settings</h3>
      <button onClick={handleBuyPremium}>Buy Premium</button>
      <button onClick={onClose}>Close</button>
    </div>
  );
};

export default SettingsPopup;
