import React, { useEffect, useState } from "react";

const SettingsPopup = ({ onClose }) => {
  const [user, setUser] = useState(null);

  // Fetch user info
  const fetchUser = async () => {
    const userId = localStorage.getItem("userId");
    if (userId) {
      const res = await fetch(`http://localhost:5000/user/${userId}`);
      const data = await res.json();
      setUser(data);
    }
  };

  useEffect(() => {
    fetchUser();
  }, []);

  // Buy Premium handler
  const handleBuyPremium = async () => {
    const userId = localStorage.getItem("userId");
    const response = await fetch("http://localhost:5000/create-checkout-session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId }),
    });
    const data = await response.json();
    if (data.url) {
      window.location.href = data.url;
    } else {
      alert("Error: Could not get Stripe URL.");
    }
  };

    return (
    <div className="settings-popup">
      <h3>Settings</h3>
      {user && user.is_premium ? (
        <div>
          <p style={{ fontWeight: "bold", color: "gold" }}>Premium User</p>
          <button onClick={() => alert("Filter Group clicked!")}>Filter Group</button>
          <button onClick={() => alert("Create Group clicked!")} style={{ marginLeft: 8 }}>Create Group</button>
        </div>
      ) : (
        <button onClick={handleBuyPremium}>Buy Premium</button>
      )}
      <button style={{ marginLeft: 8 }} onClick={onClose}>Close</button>
    </div>
    );
};

export default SettingsPopup;