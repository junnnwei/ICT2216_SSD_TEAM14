import React, { useState, useEffect, useRef } from "react";
import FriendProfilePopup from "./FriendProfilePopup"; // For friend profile popup
import AttachPhotoPopup from "./AttachPhotoPopup";
import { API_BASE } from '../utils/api';
import { fetchWithAuth } from "../utils/fetchWithAuth";
import he from "he";
import { encryptMessage, signMessage, decryptMessage, verifyMessage } from "../utils/crypto";
import { getAESKey, getPeerECDSAPub } from "../utils/e2eeKeyStore";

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
}) => {
  const [newMessage, setNewMessage] = useState("");
  const messagesEndRef = useRef(null);
  const [popupUserId, setPopupUserId] = useState(null); // For friend profile popup
  const isPremium = userIsPremium === 0 ? false : 1;
  const [decryptedMessages, setDecryptedMessages] = useState([]);

  useEffect(() => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, selectedChatId]);

  // useEffect(() => {
  //   console.log("selectedFile updated:", selectedFile);
  // }, [selectedFile]);

  useEffect(() => {
    const processMessages = async () => {
      const aesKey = getAESKey(selectedChatId);
      if (!aesKey) return;

      const processed = await Promise.all(
        messages.map(async (msg) => {
          if (msg.content_type_id === 1) {
            try {
              const decrypted = await decryptMessage(aesKey, msg.content, msg.iv);
              return { ...msg, content: decrypted };
            } catch (err) {
              console.error("Decryption failed:", err);
              return { ...msg, content: "[Decryption failed]" };
            }
          }
          return msg;
        })
      );
      setDecryptedMessages(processed);
    };

    processMessages();
  }, [messages, selectedChatId]);

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    const reader = new FileReader();
    reader.onloadend = () => {
      setSelectedFile(reader.result.split(",")[1]);
    };
    reader.readAsDataURL(file);
  };

  const handleSendMessage = async (content, messageType) => {
    if (!content.trim()) return; // do nothing if message is empty

    const aesKey = getAESKey(selectedChatId);
    const timestamp = Date.now().toString();

    // Step 1: Encrypt message
    const { ciphertext, iv } = await encryptMessage(aesKey, content);

    // Convert to base64

    function toBase64(u8arr) {
      return btoa(String.fromCharCode(...u8arr));
    }

    const ciphertextB64 = toBase64(ciphertext);
    const ivB64 = toBase64(iv);

    // Step 2: Sign the encrypted payload
    const signedData = JSON.stringify({ ciphertext: ciphertextB64, iv: ivB64, timestamp });
    const signature = await signMessage(vaultKeys.ecdsaPrivateKey, signedData);
    const signatureB64 = toBase64(signature);
  
    const payload = {
      chat_id: selectedChatId,
      sender_id: currentUserId,
      content: ciphertextB64,
      content_type_id: messageType,
      timestamp,
      iv: ivB64,
      signature: signatureB64,
    };

    try {
      await fetchWithAuth(`${API_BASE}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (socketRef && socketRef.current) {
        socketRef.current.emit("send_message", payload);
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
            <h2
              className="chat-header"
              onClick={() => setPopupUserId(selectedChatUserId)}
            >
              {selectedChatName} 👤
            </h2>
            <div className="messages">
              { /* To view encrypted messages, use messages.map instead of decryptedMessages.map */ } 
              {decryptedMessages.map((msg) => (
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
                      {he.decode(String(msg.content || "")).split("\n").map((line, index) => (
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
            <div className="message-input-container">
              {isPremium && (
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
                  handleUpload={() => {
                    handleSendMessage(selectedFile, 2);
                    setShowAttachPhoto(false);
                  }}
                  handleFileChange={handleFileChange}
                  onClose={() => {
                    setShowAttachPhoto(false);
                  }}
                />
              )}
            </div>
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

export default ChatBox;
