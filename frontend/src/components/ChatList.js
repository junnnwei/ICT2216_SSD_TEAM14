import React from "react";
import he from "he";

const ChatList = ({ selectedChatId, chatList, onSelect }) => {
  return (
    <div className="chat-list">
      {chatList.map((chat) => (
        <div
          key={chat.chat_id}
          className={`chat-item${
            chat.chat_id === selectedChatId ? "-selected" : ""
          }`}
          onClick={() => onSelect(chat.chat_id)}
        >
          <div className="chat-name">{chat.chat_name}</div>
        </div>
      ))}
    </div>
  );
};

export default ChatList;
