import { useEffect, useState } from "react";
import { API_BASE } from "../utils/api";
import { fetchWithAuth } from "../utils/fetchWithAuth";
import PropTypes from "prop-types";

// popup for friend list
const FriendListPopUp = ({ currentUserId, onClose, socketRef }) => {
  const [friends, setFriends] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const fetchFriends = async () => {
      setLoading(true);
      try {
        const res = await fetchWithAuth(`${API_BASE}/friends/${currentUserId}`);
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

    await fetchWithAuth(`${API_BASE}/chat/create`, {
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
      await fetchWithAuth(`${API_BASE}/removeFriend`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ user1_id, user2_id }),
      });
      setFriends(friends.filter((f) => f.friend_id !== friendId));
      if (socketRef?.current) {
        socketRef.current.emit("friend_removed", {
          remover_id: currentUserId,
          removed_id: friendId,
        });
      }
    } catch (err) {
      console.error("Failed to unfriend", err);
      alert("Failed to unfriend.");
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
              <div className="friend-info">
                <div className="friend-name">{friend.display_name}</div>
                <div className="friend-username">@{friend.username}</div>
              </div>
              <div className="friend-buttons">
                <button
                  className="btn-chat"
                  onClick={() => handleSelectChat(friend.friend_id)}
                >
                  Chat
                </button>
                <button
                  className="btn-red"
                  onClick={() => handleRemoveFriend(friend.friend_id)}
                >
                  Unfriend
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <button className="close-btn" onClick={onClose}>
        Close
      </button>
    </div>
  );
};

FriendListPopUp.propTypes = {
  currentUserId: PropTypes.oneOfType([PropTypes.string, PropTypes.number])
    .isRequired,
  onClose: PropTypes.func.isRequired,
  socketRef: PropTypes.shape({ current: PropTypes.any }).isRequired, // ✅ added this line
};
export default FriendListPopUp;
