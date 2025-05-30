import React, { useEffect, useState } from "react";
import { API_BASE } from '../utils/api';

// popup for friend list
const FriendListPopUp = ({ currentUserId, onClose }) => {
  const [friends, setFriends] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const fetchFriends = async () => {
      setLoading(true);
      try {
        const res = await fetch(
          `${API_BASE}/friends/${currentUserId}`
        );
        const data = await res.json();
        setFriends(data);
      } catch (error) {
        console.error("Failed to fetch friends", error);
      } finally {
        setLoading(false);
      }
    };

    fetchFriends();
  }, [currentUserId]);

  // selecting a chat with a friend
  const handleSelectChat = async (friendId) => {
    const [user1_id, user2_id] =
      currentUserId < friendId
        ? [currentUserId, friendId]
        : [friendId, currentUserId];

    await fetch(`${API_BASE}/chat/create`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ user1_id, user2_id }),
    });

    onClose();
    window.location.reload();
  };

  // removing a friend
  const handleRemoveFriend = async (friendId) => {
    const [user1_id, user2_id] =
      currentUserId < friendId
        ? [currentUserId, friendId]
        : [friendId, currentUserId];

    try {
      await fetch("http://localhost:5000/removeFriend", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ user1_id, user2_id }),
      });
      setFriends(friends.filter((f) => f.friend_id !== friendId));
    } catch (err) {
      console.error("Failed to remove friend", err);
      alert("Failed to remove friend.");
    }
  };

  return (
    <div className="friend-list-popup">
      <h3>Your Friends</h3>
      {loading ? (
        <p>Loading...</p>
      ) : friends.length === 0 ? (
        <p>You have no friends yet.</p>
      ) : (
        <ul>
          {friends.map((friend) => (
            <li key={friend.friend_id}>
              <img
                src={`data:image/jpeg;base64,${friend.profile_image}`}
                alt="Profile"
              />
              <span>
                {friend.display_name} (@{friend.username})
              </span>
              <div style={{ display: "flex", gap: "10px", marginTop: "8px" }}>
                <button
                  className="btn-blue"
                  onClick={() => handleSelectChat(friend.friend_id)}
                >
                  Chat
                </button>
                <button
                  className="btn-red"
                  onClick={() => handleRemoveFriend(friend.friend_id)}
                >
                  Remove
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <button className="btn-blue close-btn" onClick={onClose}>
        Close
      </button>
    </div>
  );
};

export default FriendListPopUp;
