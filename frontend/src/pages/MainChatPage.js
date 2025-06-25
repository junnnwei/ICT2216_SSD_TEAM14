import React, { useState, useEffect, useRef } from "react";
import { io } from "socket.io-client";
import ChatList from "../components/ChatList";
import ChatBox from "../components/ChatBox";
import ProfilePopup from "../components/ProfilePopup";
import LoadingSpinner from "../components/LoadingSpinner";
import AddFriend from "../components/AddFriendPopUp";
import FriendRequestPopUp from "../components/FriendRequestPopUp";
import FriendList from "../components/FriendListPopUp";
import "../styles/MainChatPage.css";
import "../styles/ProfilePopUp.css";
import "../styles/AddFriend.css";
import "../styles/FriendRequestPopUp.css";
import "../styles/FriendList.css";
import logoutIcon from "../assets/log-out.svg";
import { useLocation } from "react-router-dom"; // for premium users
import { API_BASE, WS_BASE } from "../utils/api";
import { fetchWithAuth } from "../utils/fetchWithAuth";

const MainChatPage = ({
  currentUserId,
  setCurrentUserId,
  userIsPremium,
  setUserIsPremium,
  userIsAdmin,
  setUserIsAdmin,
}) => {
  // To track selected chat
  const [selectedChatId, setSelectedChatId] = useState(null);
  const [selectedChatName, setSelectedChatName] = useState(null);
  const [selectedChatType, setSelectedChatType] = useState(null);
  const [selectedChatUserId, setSelectedChatUserId] = useState(null);

  // Manage popups
  // const [showSettings, setShowSettings] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [showAttachPhoto, setShowAttachPhoto] = useState(false);
  const [showAddFriend, setShowAddFriend] = useState(false);
  const [showFriendRequest, setShowFriendRequest] = useState(false);
  const [showFriendList, setShowFriendList] = useState(false);
  const [showSideNavBar, setShowSideNavBar] = useState(false);
  const [showPremiumTutorial, setShowPremiumTutorial] = useState(false);

  // Track current user's data
  // const [currentUserId, setCurrentUserId] = useState(userId);
  const [chatList, setChatList] = useState([]);
  const [messages, setMessages] = useState([]);
  const [friendRequestCount, setFriendRequestCount] = useState(0);

  const [showPremiumSuccess, setShowPremiumSuccess] = useState(false);

  //For premium users
  const location = useLocation();
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get("subscribed") === "1" && currentUserId) {
      fetch(`${API_BASE}/user/${currentUserId}/is_premium`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_premium: 1 }),
      }).then(() => setUserIsPremium(true));
      setShowPremiumSuccess(true);
    }
  }, [location.search, currentUserId]);

  // Loading states
  const [loadingChats, setLoadingChats] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);

  const [selectedFile, setSelectedFile] = useState(null);

  const socketRef = useRef(null);
  useEffect(() => {
    socketRef.current = io(WS_BASE, { transports: ["websocket"] });
    return () => {
      socketRef.current.disconnect();
    };
  }, []);

  // Join chat room when chat loads
  useEffect(() => {
    if (socketRef.current && chatList.length > 0) {
      chatList.forEach((chat) => {
        socketRef.current.emit("join_chat", chat.chat_id);
      });
    }
  }, [chatList]);

  // Join chat room when selectedChatId changes
  useEffect(() => {
    if (selectedChatId && socketRef.current) {
      socketRef.current.emit("join_chat", selectedChatId);
    }
  }, [selectedChatId]);

  // Listen for new messages and update UI
  useEffect(() => {
    if (!socketRef.current || !currentUserId) return;

    // receive new chat message
    const handleReceiveMessage = (msg) => {
      // setLoadingChats(true);
      // loadChatList();
      if (selectedChatId && msg.chat_id === selectedChatId) {
        // loadMessages();
        // React state update that adds a new message to the existing list of messages -> to support UI dynamic update
        setMessages((prevMessages) => [...prevMessages, msg]);
      }

      loadChatList();
    };

    socketRef.current.on("receive_message", handleReceiveMessage);

    const handleFriendRequest = (data) => {
      if (data.receiver_id === currentUserId) {
        setFriendRequestCount((prevCount) => prevCount + 1);
      }
    };

    socketRef.current.on("friend_request", handleFriendRequest);

    return () => {
      socketRef.current.off("receive_message", handleReceiveMessage);
      socketRef.current.off("friend_request", handleFriendRequest);
    };
    // eslint-disable-next-line
  }, [selectedChatId, currentUserId]);

  // Friend request count
  useEffect(() => {
    const fetchFriendRequestCount = async () => {
      if (!currentUserId) return; // move condition inside async fn
      try {
        const res = await fetchWithAuth(
          `${API_BASE}/friend_requests/${currentUserId}`
        );
        const data = await res.json();
        setFriendRequestCount(data.length);
      } catch (error) {
        console.error("Failed to fetch friend request count:", error);
      }
    };

    fetchFriendRequestCount();
  }, [currentUserId]);

  const refreshFriendRequestCount = async () => {
    try {
      const res = await fetchWithAuth(
        `${API_BASE}/friend_requests/${currentUserId}`
      );
      const data = await res.json();
      setFriendRequestCount(data.length);
    } catch (error) {
      console.error("Failed to refresh friend request count:", error);
    }
  };

  const loadChatList = () => {
    fetch(`${API_BASE}/chats/${currentUserId}`)
      .then((res) => res.json())
      .then((data) => setChatList(data))
      .catch((err) => console.error("Failed to fetch chats", err))
      .finally(() => setLoadingChats(false));
  };
  const loadMessages = () => {
    if (selectedChatId) {
      setLoadingMessages(true);
      fetch(`${API_BASE}/chatMessages/${selectedChatId}`)
        .then((res) => res.json())
        .then((data) => setMessages(Array.isArray(data) ? data : [data]))
        .catch((err) => console.error("Failed to fetch messages", err))
        .finally(() => setLoadingMessages(false));
    } else {
      setMessages([]);
    }
  };

  // Fetch chat list for current user
  useEffect(() => {
    setLoadingChats(true);
    loadChatList();
  }, [currentUserId]);

  // Fetch messages for selected chat
  useEffect(() => {
    loadMessages();
  }, [selectedChatId]);

  const closePopups = () => {
    //setShowSettings(false);
    setShowProfile(false);
    setShowAddFriend(false);
    setShowFriendRequest(false);
    setShowFriendList(false);
    // setShowSideNavBar(false);
  };

  const isPopupActive =
    //showSettings ||
    showProfile || showAddFriend || showFriendRequest || showFriendList;
  // showSideNavBar;
  if (loadingChats) {
    return <LoadingSpinner />;
  }

  const handleSelectChat = (chat_id) => {
    const chat = chatList.find((c) => c.chat_id === chat_id);
    setSelectedChatId(chat_id);
    setSelectedChatName(chat ? chat.chat_name : null);
    setSelectedChatType(chat.chat_type_id);
    setSelectedChatUserId(chat.user_id);
  };

  return (
    <div className="main-container">
      {isPopupActive && <div className="overlay" onClick={closePopups}></div>}
      <div className={`sidebar ${isPopupActive ? "sidebar-dimmed" : ""}`}>
        <div className="top-bar" style={{ justifyContent: "space-between" }}>
          <button
            onClick={() => setShowSideNavBar((open) => !open)}
            style={{
              background: "none",
              border: "none",
              fontSize: "1.5em",
              cursor: "pointer",
              marginRight: 8,
            }}
            aria-label="Open menu"
          >
            ☰
          </button>

          <button
            onClick={async () => {
              try {
                await fetch(`${API_BASE}/logout`, {
                  method: "POST",
                  credentials: "include",
                });
              } catch (err) {
                console.error("Logout failed:", err);
              } finally {
                setCurrentUserId(null);
                window.location.href = "/login";
              }
            }}
            style={{
              padding: "2px 5px",
              margin: 0,
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              border: "none",
            }}
          >
            <img
              src={logoutIcon}
              alt="Logout"
              style={{ width: 22, height: 22 }}
            />
          </button>
        </div>
        {showSideNavBar && (
          <div
            className="side-nav-menu"
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 8,
              margin: "16px 0",
            }}
          >
            <div
              style={{
                fontWeight: "bold",
                fontSize: "1.1em",
                margin: "8px 0 4px 0",
                textAlign: "center",
              }}
            >
              Settings
            </div>
            <button
              onClick={() => {
                setShowProfile(true);
                setShowSideNavBar(false);
              }}
            >
              👤 Profile
            </button>
            <button
              onClick={() => {
                setShowAddFriend(true);
                setShowSideNavBar(false);
              }}
            >
              ➕ Add Friend
            </button>
            <button
              onClick={() => {
                setShowFriendRequest(true);
                setShowSideNavBar(false);
              }}
            >
              📩 Friend Request
              {friendRequestCount > 0 && (
                <span
                  style={{
                    backgroundColor: "red",
                    color: "white",
                    fontSize: "12px",
                    fontWeight: "bold",
                    borderRadius: "50%",
                    padding: "2px 6px",
                    marginLeft: "8px",
                  }}
                >
                  {friendRequestCount}
                </span>
              )}
            </button>
            <button
              onClick={() => {
                setShowFriendList(true);
                setShowSideNavBar(false);
              }}
            >
              🧑‍🤝‍🧑 Friend List
            </button>
            {userIsPremium ? (
              <div className="premium-badge premium-badge-flex">
                🌟 Premium User
                <span
                  className="info-icon push-right"
                  title="How to use premium"
                  onClick={() => setShowPremiumTutorial(true)}
                >
                  i
                </span>
              </div>
            ) : (
              <button
                onClick={async () => {
                  //const userId = localStorage.getItem("userId");
                  const response = await fetchWithAuth(
                    `${API_BASE}/create-checkout-session`,
                    {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      credentials: "include",
                    }
                  );
                  const data = await response.json();
                  if (data.url) {
                    window.location.href = data.url;
                  } else {
                    alert("Error: Could not get Stripe URL.");
                  }
                }}
              >
                ➕ Buy Premium
              </button>
            )}
          </div>
        )}
        <ChatList
          selectedChatId={selectedChatId}
          chatList={chatList}
          onSelect={handleSelectChat}
        />
      </div>

      <div className="chat-window">
        {loadingMessages ? (
          <LoadingSpinner />
        ) : (
          <ChatBox
            currentUserId={currentUserId}
            selectedChatId={selectedChatId}
            selectedChatName={selectedChatName}
            loadMessages={loadMessages}
            loadChatList={loadChatList}
            setSelectedFile={setSelectedFile}
            selectedFile={selectedFile}
            setShowAttachPhoto={setShowAttachPhoto}
            showAttachPhoto={showAttachPhoto}
            socketRef={socketRef}
            messages={messages}
            selectedChatUserId={selectedChatUserId}
            userIsPremium={userIsPremium}
            userIsAdmin={userIsAdmin}
          />
        )}
      </div>

      {showProfile && (
        <ProfilePopup
          userIsAdmin={userIsAdmin}
          userId={currentUserId}
          onClose={() => setShowProfile(false)}
        />
      )}
      {showAddFriend && (
        <AddFriend
          currentUserId={currentUserId}
          onClose={() => setShowAddFriend(false)}
        />
      )}
      {showFriendRequest && (
        <FriendRequestPopUp
          userIsAdmin={userIsAdmin}
          currentUserId={currentUserId}
          onClose={() => setShowFriendRequest(false)}
          onUpdateFriendRequestCount={refreshFriendRequestCount}
        />
      )}

      {showFriendList && (
        <FriendList
          currentUserId={currentUserId}
          onClose={() => setShowFriendList(false)}
        />
      )}

      {showPremiumSuccess && (
        <div className="premium-popup-overlay">
          <div className="premium-popup-content">
            <h2>🎉 Payment Successful!</h2>
            <p>You are now a Premium User. Enjoy your new features!</p>
            <button
              onClick={() => {
                setShowPremiumSuccess(false);
                setShowPremiumTutorial(true);
              }}
            >
              Close
            </button>
          </div>
        </div>
      )}
      {showPremiumTutorial && (
        <div className="premium-popup-overlay">
          <div className="premium-popup-content">
            <h2>How to Use Premium: Send Media</h2>
            <ol style={{ textAlign: "left", color: "#fff", margin: "20px 0" }}>
              <li>Open any chat.</li>
              <li>
                Click the <b>📎 Attach</b> button next to the message input.
              </li>
              <li>Select an image or media file from your device.</li>
              <li>
                Click <b>Send</b> to share your media in the chat.
              </li>
            </ol>
            <button onClick={() => setShowPremiumTutorial(false)}>
              Got it!
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default MainChatPage;
