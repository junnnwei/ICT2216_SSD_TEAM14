import React, { useState, useEffect, useRef } from "react";
import FriendProfilePopup from "./FriendProfilePopup"; // For friend profile popup
import AttachPhotoPopup from "./AttachPhotoPopup";
import { API_BASE } from "../utils/api";
import { fetchWithAuth } from "../utils/fetchWithAuth";
import he from "he";
import { encryptMessage, signMessage, toBase64 } from "../utils/crypto";
import { getAESKey } from "../utils/e2eeKeyStore";
import "../styles/MainChatPage.css";
import PropTypes from "prop-types";

const ChatBox = ({
  vaultKeys,
  currentUserId,
  selectedChatId,
  messages,
  selectedChatName,
  setSelectedFile,
  selectedFile,
  setShowAttachPhoto,
  showAttachPhoto,
  loadChatList,
  socketRef,
  selectedChatUserId,
  userIsPremium,
  userIsAdmin,
  checkIfStillFriends,
}) => {
  const [newMessage, setNewMessage] = useState("");
  const messagesEndRef = useRef(null);
  const [popupUserId, setPopupUserId] = useState(null); // For friend profile popup

  const [isFriend, setIsFriend] = useState(true); // Add friendship status

  useEffect(() => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, selectedChatId]);

  useEffect(() => {
    if (!checkIfStillFriends) return;

    const verifyFriendship = async () => {
      const stillFriend = await checkIfStillFriends();
      setIsFriend(stillFriend);
    };

    verifyFriendship();
  }, [messages]);

  // Check friendship status whenever selectedChatUserId changes
  useEffect(() => {
    const checkFriendshipStatus = async () => {
      if (!selectedChatUserId || selectedChatUserId === currentUserId) {
        setIsFriend(true);
        return;
      }

      try {
        const res = await fetchWithAuth(`${API_BASE}/friends/${currentUserId}`);
        const friends = await res.json();
        const friendExists = friends.some(
          (friend) => friend.friend_id === selectedChatUserId
        );
        setIsFriend(friendExists);
      } catch (error) {
        console.error("Failed to check friendship status", error);
        setIsFriend(false);
      }
    };

    if (selectedChatUserId) {
      checkFriendshipStatus();
    }
  }, [selectedChatUserId, currentUserId]);

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    const reader = new FileReader();
    reader.onloadend = () => {
      setSelectedFile(reader.result.split(",")[1]);
    };
    reader.readAsDataURL(file);
  };

  const handleSendMessage = async (content, messageType) => {
    // Check friendship status before sending
    if (!isFriend) {
      alert("You need to be friends to send messages.");
      return;
    }

    if (!content.trim()) return; // do nothing if message is empty

    const aesKey = getAESKey(selectedChatId);
    const timestamp = Date.now().toString();

    let ciphertext, iv;

    // Step 1: Encrypt message, additional check for TEXT only (see reasons at crypto.js)
    try {
      const encrypted = await encryptMessage(aesKey, content, messageType);
      ciphertext = encrypted.ciphertext;
      iv = encrypted.iv;
    } catch {
      alert("Your message is too long. Please shorten it before sending.");
      return;
    }

    // Step 2: Sign the encrypted payload
    const signedData = JSON.stringify({ ciphertext: ciphertext, iv: iv });
    const signature = await signMessage(vaultKeys.ecdsaPrivateKey, signedData);
    const signatureB64 = await toBase64(signature);

    const payload = {
      chat_id: selectedChatId,
      sender_id: currentUserId,
      content: ciphertext,
      content_type_id: messageType,
      timestamp,
      iv,
      signature: signatureB64,
    };

    try {
      // Database Payload Validation
      const data = await fetchWithAuth(`${API_BASE}/me`, {
        credentials: "include",
      });

      if (!data.ok) {
        console.warn("User not authenticated or session expired.");
        return;
      }

      const res = await fetchWithAuth(`${API_BASE}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const errorData = await res.json();
        console.error(
          "Server rejected message:",
          errorData.error || "Unknown error"
        );
        alert(`Server rejected message: ${errorData.error || "Unknown error"}`);
        return;
      }

      // WebSocket Payload Validation
      if (socketRef?.current) {
        socketRef.current.emit("send_message", payload, (response) => {
          if (response?.error) {
            alert(`WebSocket Reject: ${response.error}`);
          }
        });
      }

      setNewMessage("");
      if (loadChatList) loadChatList();
    } catch (err) {
      console.error("Failed to send message", err);
    }
  };

  return (
    <>
      <div className="chat-box">
        {selectedChatId ? (
          <>
            <button
              onClick={() => setPopupUserId(selectedChatUserId)}
              className="chat-header-button"
              style={{ all: "unset", cursor: "pointer" }}
            >
              <h2 className="chat-header">{selectedChatName} 👤</h2>
            </button>

            <div className="messages">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`message ${
                    msg.sender_id === currentUserId
                      ? "chat-message-sent"
                      : "chat-message-receive"
                  }`}
                >
                  {msg.content_type_id === 1 ? (
                    <p className="chat-message-text">
                      {he
                        .decode(String(msg.content || ""))
                        .split("\n")
                        .map((line, index) => (
                          <React.Fragment key={index}>
                            {line}
                            <br />
                          </React.Fragment>
                        ))}
                    </p>
                  ) : msg.content_type_id === 2 ? (
                    <img
                      className="chat-message-image"
                      src={`data:image/*;base64,${msg.content}`}
                      alt="attachment"
                      style={{
                        maxWidth: "200px",
                        maxHeight: "200px",
                        borderRadius: "8px",
                      }}
                    />
                  ) : null}
                </div>
              ))}
              <div ref={messagesEndRef} />
            </div>

            {isFriend ? (
              <div className="message-input-container">
                {userIsPremium && (
                  <button
                    className="attach-button"
                    style={{ marginRight: "8px" }}
                    title="Attach file"
                    type="button"
                    onClick={() => setShowAttachPhoto(true)}
                  >
                    📎
                  </button>
                )}
                <textarea
                  type="text"
                  className="message-input"
                  placeholder="Type a message..."
                  value={newMessage}
                  onChange={(e) => setNewMessage(e.target.value)}
                  rows={1}
                  maxLength={45000}
                />
                <button
                  className="send-button"
                  onClick={() => handleSendMessage(newMessage, 1)}
                >
                  Send
                </button>

                {showAttachPhoto && (
                  <AttachPhotoPopup
                    selectedFile={selectedFile}
                    handleUpload={async () => {
                      try {
                        if (!selectedFile) return;

                        await handleSendMessage(selectedFile, 2);
                        setSelectedFile(null);
                        setShowAttachPhoto(false);
                      } catch (err) {
                        console.error("Error uploading photo:", err);
                        alert("Failed to send the photo. Please try again.");
                        setSelectedFile(null);
                      }
                    }}
                    handleFileChange={handleFileChange}
                    onClose={() => {
                      setShowAttachPhoto(false);
                    }}
                  />
                )}
              </div>
            ) : (
              <div className="chat-disabled-container">
                <p>You are no longer friends with this user.</p>
                <p>Add them as a friend to continue chatting.</p>
              </div>
            )}
          </>
        ) : (
          <div>Please choose a chat</div>
        )}
      </div>
      {/* Friend Profile Popup */}
      {popupUserId && (
        <FriendProfilePopup
          userIsAdmin={userIsAdmin}
          userId={popupUserId}
          onClose={() => setPopupUserId(null)}
        />
      )}
    </>
  );
};

ChatBox.propTypes = {
  vaultKeys: PropTypes.object.isRequired,
  currentUserId: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  selectedChatId: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  messages: PropTypes.array.isRequired,
  selectedChatName: PropTypes.string,
  setSelectedFile: PropTypes.func,
  selectedFile: PropTypes.string,
  setShowAttachPhoto: PropTypes.func,
  showAttachPhoto: PropTypes.bool,
  loadChatList: PropTypes.func,
  socketRef: PropTypes.shape({ current: PropTypes.any }),
  selectedChatUserId: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  userIsPremium: PropTypes.bool,
  userIsAdmin: PropTypes.bool,
  checkIfStillFriends: PropTypes.func,
};

export default ChatBox;
