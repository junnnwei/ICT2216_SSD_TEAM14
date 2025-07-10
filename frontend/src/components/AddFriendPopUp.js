import { useState, useEffect } from "react";
import { API_BASE } from "../utils/api";
import { fetchWithAuth } from "../utils/fetchWithAuth";
import PropTypes from "prop-types";

const AddFriend = ({ currentUserId, onClose }) => {
  const [query, setQuery] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [pendingRequests, setPendingRequests] = useState([]);
  const [friends, setFriends] = useState([]);
  const [incomingRequests, setIncomingRequests] = useState([]);
  const [error, setError] = useState("");

  const fetchPendingRequests = async () => {
    const sentRes = await fetchWithAuth(
      `${API_BASE}/friend_requests_sent/${currentUserId}`
    );
    const sent = await sentRes.json();

    const receivedRes = await fetchWithAuth(
      `${API_BASE}/friend_requests/${currentUserId}`
    );
    const receivedData = await receivedRes.json();
    const received = receivedData.map((r) => r.sender_id);

    return { sent, received };
  };

  // Get friends
  const fetchFriends = async () => {
    const res = await fetchWithAuth(`${API_BASE}/friends/${currentUserId}`);
    const data = await res.json();
    return data.map((f) => f.friend_id);
  };

  useEffect(() => {
    const preloadData = async () => {
      try {
        const pending = await fetchPendingRequests();
        setPendingRequests(pending.sent);
        setIncomingRequests(pending.received);

        const friendList = await fetchFriends();
        setFriends(friendList);
      } catch (err) {
        console.error("Failed to preload friend data:", err);
      }
    };

    preloadData();
  }, [currentUserId]);

  // Search query validation handler
  const handleQueryChange = (e) => {
    const value = e.target.value;

    // Enforce max length
    if (value.length > 50) {
      setError("Search query must be 50 characters or fewer.");
      return;
    }

    setQuery(value);
    setError(""); // Clear error if validation passes
  };

  // Search for users
  const handleSearch = async () => {
    const trimmedQuery = query.trim();

    // Frontend validation
    if (trimmedQuery === "") {
      setError("Please enter a search query.");
      return;
    }

    if (trimmedQuery.length > 50) {
      setError("Search query must be 50 characters or fewer.");
      return;
    }

    if (trimmedQuery.length < 1) {
      setError("Search query must be at least 1 character.");
      return;
    }

    if (!/^\w+$/.test(trimmedQuery)) {
      setError("Letters, numbers, underscores only.");
      return;
    }

    setLoading(true);
    setError(""); // Clear previous errors

    try {
      const [searchRes, pending, friendList] = await Promise.all([
        fetchWithAuth(`${API_BASE}/users/search?q=${trimmedQuery}`),
        fetchPendingRequests(),
        fetchFriends(),
      ]);

      if (!searchRes.ok) {
        // Handle error response
        try {
          const errorData = await searchRes.json();
          const message =
            errorData.error || errorData.message || "Search failed.";
          setError(message);
        } catch (jsonError) {
          // If response is not JSON, fall back to text
          const message = await searchRes.text();

          console.error("Search error:", jsonError);
          setError(message || "Search failed.");
        }
        return;
      }

      const users = await searchRes.json();
      const friendIds = friendList;

      setIncomingRequests(pending.received);
      setFriends(friendIds);

      // Remove current user
      const filteredResults = users.filter(
        (user) => user.id !== currentUserId && user.user_role_id !== 1
      );
      
      setSearchResults(filteredResults);
    } catch {
      alert("Search failed.");
    } finally {
      setLoading(false);
    }
  };

  // add friend
  const handleAddFriend = async (receiver_id) => {
    setPendingRequests((prev) => [...prev, receiver_id]);

    try {
      setLoading(true);
      await fetchWithAuth(`${API_BASE}/friend_requests`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sender_id: currentUserId,
          receiver_id,
        }),
      });
      const pending = await fetchPendingRequests();
      setPendingRequests(pending.sent);
      setIncomingRequests(pending.received);
    } catch {
      alert("Failed to send request");
    } finally {
      setLoading(false);
    }
  };

  //cancel friend request
  const handleCancelRequest = async (receiver_id) => {
    try {
      setLoading(true);
      await fetchWithAuth(`${API_BASE}/cancel_friend_request`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sender_id: currentUserId,
          receiver_id,
        }),
      });
      const pending = await fetchPendingRequests();
      setPendingRequests(pending.sent);
      setIncomingRequests(pending.received);
    } catch {
      alert("Failed to cancel request");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="addfriend-popup">
      <div className="header">Add Friend</div>
      {error && (
        <div className="message-overlay">
          <p className="error">{error}</p>
        </div>
      )}

      <div className="search">
        <input
          type="text"
          placeholder="Search by username..."
          value={query}
          maxLength={50}
          onChange={handleQueryChange}
          onKeyDown={(e) => e.key === "Enter" && handleSearch()}
        />
        <button onClick={handleSearch} disabled={loading}>
          {loading ? "Searching..." : "Search"}
        </button>
      </div>

      <div className="search-results">
        {searchResults.map((user) => (
          <div key={user.id} className="friend-item">
            <img
              src={`data:image/jpeg;base64,${user.profile_image}`}
              alt="Profile"
            />
            <div className="friend-info">
              <div className="friend-name">{user.display_name}</div>
              <div className="friend-username">@{user.username}</div>
            </div>
            {friends.includes(user.id) ? (
              <span className="friend-status">Already Friends</span>
            ) : pendingRequests.includes(user.id) ? (
              <button
                className="cancel-btn"
                onClick={() => handleCancelRequest(user.id)}
                disabled={loading}
              >
                Cancel Request
              </button>
            ) : incomingRequests.includes(user.id) ? (
              <span className="friend-status">Requested You</span>
            ) : (
              <button
                className="add-btn"
                onClick={() => handleAddFriend(user.id)}
                disabled={loading}
              >
                Add
              </button>
            )}
          </div>
        ))}
      </div>

      <button className="close-btn" onClick={onClose}>
        Close
      </button>
    </div>
  );
};

AddFriend.propTypes = {
  currentUserId: PropTypes.oneOfType([PropTypes.string, PropTypes.number])
    .isRequired,
  onClose: PropTypes.func.isRequired,
};

export default AddFriend;
