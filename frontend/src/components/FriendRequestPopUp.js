import React, { useState, useEffect } from "react";

const FriendRequestPopUp = ({ currentUserId, onClose }) => {
  const [friendRequests, setFriendRequests] = useState([]);
  const [loading, setLoading] = useState(false);

  const fetchFriendRequests = async () => {
    setLoading(true);
    try {
      const res = await fetch(
        `http://localhost:5000/friend_requests/${currentUserId}`
      );
      const data = await res.json();
      setFriendRequests(data);
    } catch (error) {
      console.error("Failed to fetch friend requests", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchFriendRequests();
  }, [currentUserId]);

  const handleAcceptRequest = async (sender_id) => {
    try {
      setLoading(true);
      await fetch("http://localhost:5000/acceptFriend", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user1_id: currentUserId,
          user2_id: sender_id,
        }),
      });
      fetchFriendRequests();
    } catch (error) {
      alert("Failed to accept request");
    } finally {
      setLoading(false);
    }
  };

  const handleRejectRequest = async (sender_id) => {
    try {
      setLoading(true);
      await fetch("http://localhost:5000/cancelFriendRequest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sender_id,
          receiver_id: currentUserId,
        }),
      });
      fetchFriendRequests();
    } catch (error) {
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
      ) : (
        <ul>
          {friendRequests.map((request) => (
            <li key={request.sender_id}>
              <p>{request.sender_name}</p>
              <button onClick={() => handleAcceptRequest(request.sender_id)}>
                Accept
              </button>
              <button onClick={() => handleRejectRequest(request.sender_id)}>
                Reject
              </button>
            </li>
          ))}
        </ul>
      )}
      <button onClick={onClose}>Close</button>
    </div>
  );
};

export default FriendRequestPopUp;
