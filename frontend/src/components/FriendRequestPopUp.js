import { useState, useEffect } from "react";
import { API_BASE } from "../utils/api";
import { fetchWithAuth } from "../utils/fetchWithAuth";
import PropTypes from "prop-types";

// popup for friend requests
const FriendRequestPopUp = ({
  currentUserId,
  onClose,
  onUpdateFriendRequestCount,
}) => {
  const [friendRequests, setFriendRequests] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const fetchFriendRequests = async () => {
      setLoading(true);
      try {
        const res = await fetchWithAuth(
          `${API_BASE}/friend_requests/${currentUserId}`
        );
        const data = await res.json();
        setFriendRequests(data);
      } catch (error) {
        console.error("Failed to fetch friend requests", error);
      } finally {
        setLoading(false);
      }
    };

    fetchFriendRequests();
  }, [currentUserId]);

  // accept friend request
  const handleAcceptRequest = async (sender_id) => {
    try {
      setLoading(true);
      const [user1_id, user2_id] =
        currentUserId < sender_id
          ? [currentUserId, sender_id]
          : [sender_id, currentUserId];

      await fetchWithAuth(`${API_BASE}/acceptFriend`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ user1_id, user2_id }),
      });

      // Remove accepted request from UI
      setFriendRequests((prev) =>
        prev.filter((request) => request.sender_id !== sender_id)
      );
      if (onUpdateFriendRequestCount) onUpdateFriendRequestCount();
    } catch {
      alert("Failed to accept request");
    } finally {
      setLoading(false);
    }
  };

  // Reject friend request
  const handleRejectRequest = async (sender_id) => {
    try {
      setLoading(true);
      await fetchWithAuth(`${API_BASE}/cancel_friend_request`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sender_id, receiver_id: currentUserId }),
      });

      // Remove rejected request from UI
      setFriendRequests((prev) =>
        prev.filter((request) => request.sender_id !== sender_id)
      );
      if (onUpdateFriendRequestCount) onUpdateFriendRequestCount();
    } catch {
      alert("Failed to reject request");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="friend-request-popup">
      <h3>Friend Requests</h3>
      {loading ? (
        <p>Loading...</p>
      ) : friendRequests.length === 0 ? (
        <p style={{ textAlign: "center", color: "#888" }}>
          No pending requests.
        </p>
      ) : (
        <ul>
          {friendRequests.map((request) => (
            <li key={request.sender_id}>
              <div className="requester-info">
                <span>{request.sender_name}</span>
                <span>@{request.sender_username}</span>
              </div>
              <div className="request-actions">
                <button
                  className="btn-green"
                  onClick={() => handleAcceptRequest(request.sender_id)}
                  disabled={loading}
                >
                  Accept
                </button>
                <button
                  className="btn-red"
                  onClick={() => handleRejectRequest(request.sender_id)}
                  disabled={loading}
                >
                  Reject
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

FriendRequestPopUp.propTypes = {
  currentUserId: PropTypes.oneOfType([PropTypes.string, PropTypes.number])
    .isRequired,
  onClose: PropTypes.func.isRequired,
  onUpdateFriendRequestCount: PropTypes.func,
};

export default FriendRequestPopUp;
