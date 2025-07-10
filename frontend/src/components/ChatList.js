import React from "react";
import PropTypes from "prop-types";

const ChatList = ({ selectedChatId, chatList, onSelect }) => {
  if (!Array.isArray(chatList)) {
    console.error("Invalid chatList in component:", chatList);
    return <div className="chat-list-error">⚠️ Could not load chat list.</div>;
  }

  return (
    <div
      key={chat.chat_id}
      className={`chat-item${
        chat.chat_id === selectedChatId ? "-selected" : ""
      }`}
      role="button"
      tabIndex={0}
      onClick={() => onSelect(chat.chat_id)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect(chat.chat_id);
        }
      }}
    >
      <div className="chat-name">{chat.chat_name}</div>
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
