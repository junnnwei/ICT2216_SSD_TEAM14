import React, { useState, useEffect, useRef } from "react";
import FriendProfilePopup from "./FriendProfilePopup";// For friend profile popup
import AttachPhotoPopup from "./AttachPhotoPopup";
import axios from "axios";

const ChatBox = ({
  currentUserId,
  selectedChatId,
  messages,
  selectedChatName,
  selectedChatType,
  loadMessages,
  setSelectedFile,
  selectedFile,
  setShowAttachPhoto,
  showAttachPhoto,
  loadChatList,
  socketRef,
}) => {
  const [newMessage, setNewMessage] = useState("");
  const messagesEndRef = useRef(null);
  const [popupUserId, setPopupUserId] = useState(null); // For friend profile popup

  useEffect(() => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, selectedChatId]);

  // useEffect(() => {
  //   console.log("selectedFile updated:", selectedFile);
  // }, [selectedFile]);

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    const reader = new FileReader();
    reader.onloadend = () => {
      setSelectedFile(reader.result.split(",")[1]);
    };
    reader.readAsDataURL(file);
  };

  const handleSendMessage = async (content, messageType) => {
    // if (!newMessage.trim()) return;
    const payload = {
      chat_id: selectedChatId,
      sender_id: currentUserId,
      content: content,
      content_type_id: messageType,
    };

    try {
      await fetch("http://localhost:5000/sendMessage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (socketRef && socketRef.current) {
        socketRef.current.emit("send_message", payload);
      }
      setNewMessage("");
      if (loadMessages) loadMessages();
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
            <h2 className="chat-header">{selectedChatName}</h2>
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
                  {msg.sender_id !== currentUserId &&
                    selectedChatType === 2 && (
                      <div className="sender-name">
                        <strong
                          onClick={() => setPopupUserId(msg.sender_id)} // For friend profile popup
                        >
                          {msg.display_name}
                        </strong>
                      </div>
                    )}
                  {msg.content_type_id === 1 ? (
                    <p className="chat-message-text">
                      {msg.content.split("\n").map((line, index) => (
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
              <button
                className="attach-button"
                style={{ marginRight: "8px" }}
                title="Attach file"
                type="button"
                onClick={() => setShowAttachPhoto(true)}
              >
                📎
              </button>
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
          userId={popupUserId}
          onClose={() => setPopupUserId(null)}
        />
      )}
    </>
  );
};

export default ChatBox;
