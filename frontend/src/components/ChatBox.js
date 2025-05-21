import React, { useState, useEffect, useRef } from "react";

const ChatBox = ({ currentUserId, selectedChatId, messages, selectedChatName, selectedChatType }) => {
  const [newMessage, setNewMessage] = useState("");
  const messagesEndRef = useRef(null);

  const filteredMessages = messages.filter(
    (msg) => msg.chatId === selectedChatId
  );

  

  useEffect(() => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, selectedChatId]);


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
                  <div className="sender-name"><strong>{msg.display_name}</strong></div>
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
            <button className="send-button">Send</button>
          </div>
        </>
      ) : (
        <div>Please choose a chat</div>
      )}
    </div>
  );
};

export default ChatBox;
