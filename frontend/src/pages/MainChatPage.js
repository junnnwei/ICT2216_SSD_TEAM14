import { useState, useEffect, useRef } from "react";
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
import PropTypes from "prop-types";

import {
  getAESKey,
  setAESKey,
  getPeerECDSAPub,
  setPeerECDSAPub,
  clearE2EEKeystore,
} from "../utils/e2eeKeyStore";
import {
  deriveAESKeyFromECDH,
  decryptMessage,
  verifyMessage,
  fromBase64,
} from "../utils/crypto"; // fromBase64 for reverting Base64 conversion from database fetching of ECDH & ECDAS public keys

const MainChatPage = ({
  currentUserId,
  setCurrentUserId,
  userIsPremium,
  setUserIsPremium,
  userIsAdmin,
  vaultKeys,
  setVaultKeys,
}) => {
  // To track selected chat
  const [selectedChatId, setSelectedChatId] = useState(null);
  const [selectedChatName, setSelectedChatName] = useState(null);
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

  // E2EE: Wait for AES key to be ready before rendering
  const [aesReady, setAesReady] = useState(false);
  const chatIdRef = useRef(null);

  //For premium users
  const location = useLocation();

  useEffect(() => {
    const params = new URLSearchParams(location.search);

    if (currentUserId) {
      fetchWithAuth(`${API_BASE}/user/${currentUserId}`, {
        method: "GET",
        credentials: "include",
      })
        .then((response) => {
          if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
          }
          return response.json();
        })
        .then((userData) => {
          if (userData.is_premium === 1 || userData.is_premium === true) {
            setUserIsPremium(true);

            // Only show success popup if coming from payment
            if (params.get("subscribed") === "1") {
              setShowPremiumSuccess(true);
            }
          } else {
            setUserIsPremium(false);
          }

          if (params.get("subscribed") === "1") {
            window.history.replaceState({}, document.title, "/chat");
          }
        })
        .catch((error) => {
          console.error("Failed to fetch user data:", error);
        });
    }
  }, [currentUserId, setUserIsPremium]);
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
  useEffect(() => {
    socketRef.current.emit("authenticate", { userId: currentUserId });
  }, [currentUserId]);

  useEffect(() => {
    if (!socketRef.current) return;

    socketRef.current.on("force_logout", async () => {
      try {
        await fetch(`${API_BASE}/logout`, {
          method: "POST",
          credentials: "include",
        });
      } catch (err) {
        console.error("Logout failed:", err);
      } finally {
        setCurrentUserId(null);
        clearE2EEKeystore();
        setVaultKeys(null);
        window.location.href = "/login";
      }
    });

    return () => {
      socketRef.current.off("force_logout");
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

    // Websocket: Receive live message & perform decryption logic
    const handleReceiveMessage = async (msg) => {
      loadChatList();

      if (selectedChatId && msg.chat_id === selectedChatId) {
        try {
          const aesKey = getAESKey(msg.chat_id);
          if (!aesKey) {
            console.warn("Missing AES key for chat", msg.chat_id);
            return;
          }

          // WebSocket Receive: Digital Signature Verification
          const peerECDSAKey =
            msg.sender_id === currentUserId
              ? vaultKeys.ecdsaPublicKey
              : getPeerECDSAPub(msg.sender_id);

          if (!peerECDSAKey) {
            console.warn("Missing ECDSA public key for sender", msg.sender_id);
            return { ...msg, content: "[Missing sender public key]" };
          }

          const dataToVerify = JSON.stringify({
            ciphertext: msg.content,
            iv: msg.iv,
          });

          const signatureArray = fromBase64(msg.signature);

          const valid = await verifyMessage(
            peerECDSAKey,
            dataToVerify,
            signatureArray
          );

          if (!valid) {
            console.warn("Signature verification failed:", msg);
            return { ...msg, content: "[Signature verification failed]" };
          }

          // Digital Signature Verified -> Decrypt next
          const iv = fromBase64(msg.iv);
          const ciphertext = fromBase64(msg.content);
          const decrypted = await decryptMessage(aesKey, ciphertext, iv);

          const decryptedMsg = {
            ...msg,
            content: decrypted,
          };

          setMessages((prev) => [...prev, decryptedMsg]);
        } catch (err) {
          console.error("Live decryption failed:", err);
          setMessages((prev) => [
            ...prev,
            { ...msg, content: "[Decryption failed]" },
          ]);
          loadChatList();
        }
      }
    };

    socketRef.current.on("receive_message", handleReceiveMessage);

    const handleNewChatOrMessage = () => {
      loadChatList();
    };

    socketRef.current.on("new_chat_or_message", handleNewChatOrMessage);

    const handleFriendRequest = (data) => {
      if (data.user_id === currentUserId) {
        setFriendRequestCount((prevCount) => prevCount + 1);
      }
    };

    socketRef.current.on("friend_request", handleFriendRequest);

    const handleFriendRemoved = async ({ remover_id, removed_id }) => {
      if (removed_id === currentUserId || remover_id === currentUserId) {
        loadChatList();

        if (
          selectedChatUserId ===
          (removed_id === currentUserId ? remover_id : removed_id)
        ) {
          const stillFriends = await checkIfStillFriends();
          if (!stillFriends) {
            alert("You are no longer friends with this user.");
            setSelectedChatId(null);
            setSelectedChatUserId(null);
          }
        }
      }
    };

    socketRef.current.on("friend_removed", handleFriendRemoved);

    return () => {
      socketRef.current.off("receive_message", handleReceiveMessage);
      socketRef.current.off("friend_request", handleFriendRequest);
      socketRef.current.off("friend_removed", handleFriendRemoved);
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
  const checkIfStillFriends = async () => {
    if (!currentUserId || !selectedChatUserId) return false;
    try {
      const res = await fetchWithAuth(`${API_BASE}/friends/${currentUserId}`);
      const friends = await res.json();
      return friends.some((friend) => friend.friend_id === selectedChatUserId);
    } catch (err) {
      console.error("Failed to check friendship after removal", err);
      return false;
    }
  };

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
    fetchWithAuth(`${API_BASE}/chats/${currentUserId}`)
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) {
          setChatList(data);
        } else {
          setChatList([]); // fallback
        }
      })
      .catch((err) => console.error("Failed to fetch chats", err))
      .finally(() => setLoadingChats(false));
  };

  // To retrieve messages from DB & perform decryption logic
  const loadMessages = async () => {
    if (chatIdRef.current !== selectedChatId) {
      setMessages([]);
      return;
    }

    setLoadingMessages(true);

    try {
      const res = await fetch(`${API_BASE}/chatMessages/${selectedChatId}`);
      const data = await res.json();

      const decryptedMessages = await Promise.all(
        data.map(async (msg) => {
          try {
            const aesKey = getAESKey(selectedChatId);

            if (!aesKey) {
              console.warn("Missing AES key for chat", msg.chat_id);
              msg.decryptedContent = "[Missing key]";
              return msg;
            }

            // Digital Signature Verification Check
            const peerECDSAKey =
              msg.sender_id === currentUserId
                ? vaultKeys.ecdsaPublicKey
                : getPeerECDSAPub(msg.sender_id);

            if (!peerECDSAKey) {
              console.warn(
                "Missing ECDSA public key for sender",
                msg.sender_id
              );
              return { ...msg, content: "[Missing sender public key]" };
            }

            const dataToVerify = JSON.stringify({
              ciphertext: msg.content,
              iv: msg.iv,
            });

            const signatureArray = fromBase64(msg.signature);

            const valid = await verifyMessage(
              peerECDSAKey,
              dataToVerify,
              signatureArray
            );

            if (!valid) {
              return { ...msg, content: "[Signature verification failed]" };
            }

            // Digital Signature Verified -> Decrypt next
            const ciphertext = fromBase64(msg.content);
            const iv = fromBase64(msg.iv);

            const decrypted = await decryptMessage(aesKey, ciphertext, iv);

            return {
              ...msg,
              content: decrypted, // Replace encrypted with decrypted text
            };
          } catch (err) {
            console.warn("Decryption failed:", err);
            return {
              ...msg,
              content: "[Decryption failed]",
            };
          }
        })
      );

      setMessages(decryptedMessages);
    } catch (err) {
      console.error("Failed to fetch messages", err);
    } finally {
      setLoadingMessages(false);
    }
  };

  // Fetch chat list for current user
  useEffect(() => {
    setLoadingChats(true);
    loadChatList();
  }, [currentUserId]);

  // Fetch messages for selected chat
  useEffect(() => {
    if (aesReady && selectedChatId) loadMessages();
  }, [aesReady, selectedChatId]);

  const closePopups = () => {
    setShowProfile(false);
    setShowAddFriend(false);
    setShowFriendRequest(false);
    setShowFriendList(false);
  };

  const isPopupActive =
    //showSettings ||
    showProfile || showAddFriend || showFriendRequest || showFriendList;
  // showSideNavBar;
  if (loadingChats) {
    return <LoadingSpinner />;
  }

  const handleSelectChat = async (chat_id) => {
    const chat = chatList.find((c) => c.chat_id === chat_id);

    // Already viewing this chat, no need to reload
    if (chat_id === selectedChatId) {
      return;
    }

    setAesReady(false); // Reset readiness
    setMessages([]); // Clear old messages immediately
    setSelectedChatId(chat_id); // Mark the new selection
    chatIdRef.current = chat_id; // Track this chat for race detection
    setSelectedChatName(chat ? chat.chat_name : null);
    setSelectedChatUserId(chat.user_id);

    const peerId = chat.user_id;

    if (!getAESKey(chat_id)) {
      const res = await fetchWithAuth(`${API_BASE}/user/${peerId}/pubkeys`);
      const { ecdh, ecdsa } = await res.json();

      // Public keys were exported via 'spki' in VaultSetup.js
      const peerECDHPubKey = await crypto.subtle.importKey(
        "spki",
        fromBase64(ecdh).buffer,
        { name: "ECDH", namedCurve: "P-256" },
        true,
        []
      );

      const peerECDSAPubKey = await crypto.subtle.importKey(
        "spki",
        fromBase64(ecdsa).buffer,
        { name: "ECDSA", namedCurve: "P-256" },
        true,
        ["verify"]
      );

      const aesKey = await deriveAESKeyFromECDH(
        vaultKeys.ecdhPrivateKey,
        peerECDHPubKey
      );

      setAESKey(chat_id, aesKey);
      setPeerECDSAPub(peerId, peerECDSAPubKey);
    }

    setAesReady(true);
  };

  return (
    <div className="main-container">
      {isPopupActive && (
        <button
          className="overlay"
          onClick={closePopups}
          aria-label="Close popup"
          style={{
            all: "unset",
            position: "absolute",
            inset: 0,
            cursor: "pointer",
          }}
        >
          {}
        </button>
      )}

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
                clearE2EEKeystore();
                setVaultKeys(null);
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
                🌟 Premium User {""}
                <button
                  type="button"
                  className="info-icon push-right"
                  title="How to use premium"
                  onClick={() => setShowPremiumTutorial(true)}
                >
                  i
                </button>
              </div>
            ) : (
              <button
                onClick={async () => {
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
            vaultKeys={vaultKeys}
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
            checkIfStillFriends={checkIfStillFriends}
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
          socketRef={socketRef}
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

MainChatPage.propTypes = {
  currentUserId: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  setCurrentUserId: PropTypes.func.isRequired,
  userIsPremium: PropTypes.bool.isRequired,
  setUserIsPremium: PropTypes.func.isRequired,
  userIsAdmin: PropTypes.bool.isRequired,
  vaultKeys: PropTypes.object.isRequired,
  setVaultKeys: PropTypes.func.isRequired,
};

export default MainChatPage;
