import React from "react";
import PropTypes from "prop-types";

const ChatList = ({ selectedChatId, chatList, onSelect }) => {
  if (!Array.isArray(chatList)) {
    console.error("Invalid chatList in component:", chatList);
    return <div className="chat-list-error">⚠️ Could not load chat list.</div>;
  }

  return (
    <div className="chat-list">
      {chatList.map((chat) => (
        <button
          key={chat.chat_id}
          className={`chat-item${
            chat.chat_id === selectedChatId ? "-selected" : ""
          }`}
          onClick={() => onSelect(chat.chat_id)}
          type="button"
        >
          <div className="chat-name">{chat.chat_name}</div>
        </button>
      ))}
    </div>
  );
};

ChatList.propTypes = {
  selectedChatId: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  chatList: PropTypes.arrayOf(
    PropTypes.shape({
      chat_id: PropTypes.oneOfType([PropTypes.string, PropTypes.number])
        .isRequired,
      chat_name: PropTypes.string.isRequired,
    })
  ).isRequired,
  onSelect: PropTypes.func.isRequired,
};

export default ChatList;
