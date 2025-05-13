import React, { useState } from "react";
import ChatList from "../components/ChatList";
import ChatBox from "../components/ChatBox";
import SettingsPopup from "../components/SettingsPopup";
import ProfilePopup from "../components/ProfilePopup";
import { mockChatList } from "../mockData/mockChatList";
import { mockChatMessages } from "../mockData/mockChatMessages";
import "../styles/MainChatPage.css";
import "../styles/SettingsPopUp.css";
import "../styles/ProfilePopUp.css";

const MainChatPage = () => {
  // const [selectedChat, setSelectedChat] = useState(mockChats[0]);
  const [selectedChatId, setSelectedChatId] = useState(null);
  const [showSettings, setShowSettings] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [currentUserId, setCurrentUserId] = useState(1);

  const closePopups = () => {
    setShowSettings(false);
    setShowProfile(false);
  };

  const isPopupActive = showSettings || showProfile;

  return (
    <div className="main-container">
      {isPopupActive && <div className="overlay" onClick={closePopups}></div>}
      <div className="sidebar">
        <div className="top-bar">
          <button onClick={() => setShowProfile(true)}>Profile</button>
          <button onClick={() => setShowSettings(true)}>Settings</button>
        </div>
        <ChatList
          selectedChatId={selectedChatId}
          chatList={mockChatList}
          onSelect={setSelectedChatId}
        />
      </div>
      <div className="chat-window">
        <ChatBox
          currentUserId={currentUserId}
          selectedChatId={selectedChatId}
          messages={mockChatMessages}
        />
      </div>

      {showSettings && <SettingsPopup onClose={() => setShowSettings(false)} />}
      {showProfile && <ProfilePopup onClose={() => setShowProfile(false)} />}
    </div>
  );
};

export default MainChatPage;
