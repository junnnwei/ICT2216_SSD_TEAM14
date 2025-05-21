import React, { useState, useEffect, useRef } from "react";

const ChatBox = ({ currentUserId, selectedChatId, messages, selectedChatName, selectedChatType, loadMessages }) => {
  const [newMessage, setNewMessage] = useState("");
  const messagesEndRef = useRef(null);


  useEffect(() => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, selectedChatId]);


  const handleSendMessage = async () => {
    if (!newMessage.trim()) return;
    const payload = {
      chat_id: selectedChatId,
      sender_id: currentUserId,
      content: newMessage,
      content_type_id: 1,
    };
    try {
      await fetch("http://localhost:5000/sendMessage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      setNewMessage("");
      if (loadMessages) loadMessages();
    } catch (err) {
      console.error("Failed to send message", err);
    }
  };

  return (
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
                {msg.sender_id !== currentUserId && selectedChatType === 2 && (
                  <div className="sender-name">
                    <strong>{msg.display_name}</strong>
                  </div>
                )}
                <p className="chat-message-text">
                  {msg.content.split("\n").map((line, index) => (
                    <React.Fragment key={index}>
                      {line}
                      <br />
                    </React.Fragment>
                  ))}
                </p>
              </div>
            ))}
            <div ref={messagesEndRef} />
          </div>
          <div className="message-input-container">
            <textarea
              type="text"
              className="message-input"
              placeholder="Type a message..."
              value={newMessage}
              onChange={(e) => setNewMessage(e.target.value)}
              rows={1}
            />
            <button className="send-button" onClick={handleSendMessage}>
              Send
            </button>
          </div>
        </>
      ) : (
        <div>Please choose a chat</div>
      )}
    </div>
  );
};

export default ChatBox;
