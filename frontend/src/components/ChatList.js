import React from "react";

import { mockChatList } from "../mockData/mockChatList";

const ChatList = ({ selectedChatId, chatList, onSelect }) => {
  return (
    <div className="chat-list">
      {mockChatList.map((chat) => (
        <div
          key={chat.id}
          className={`chat-item${
            chat.id === selectedChatId ? "-selected" : ""
          }`}
          onClick={() => onSelect(chat.id)}
        >
          <div className="chat-name">{chat.name}</div>
          <div className="chat-last-message">{chat.lastMessage}</div>
        </div>
      ))}
    </div>
  );
};

export default ChatList;
