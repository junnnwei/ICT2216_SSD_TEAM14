import React from "react";

import { mockChatList } from "../mockData/mockChatList";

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
          <div className="chat-last-message">
            {chat.last_message_type === 2
              ? "<image>"
              : chat.last_message && chat.last_message.length > 25
              ? chat.last_message.slice(0, 25) + "..."
              : chat.last_message}  
          </div>
        </div>
      ))}
    </div>
  );
};

export default ChatList;
