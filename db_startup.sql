-- Database
CREATE DATABASE IF NOT EXISTS ict2216_sit_chat CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE ict2216_sit_chat;


-- Table deletions for fresh startup
DROP TABLE IF EXISTS `user_feature`;
DROP TABLE IF EXISTS `feature`;
DROP TABLE IF EXISTS `message`;
DROP TABLE IF EXISTS `chat_member`;
DROP TABLE IF EXISTS `chat`;
DROP TABLE IF EXISTS `chat_type`;
DROP TABLE IF EXISTS `friend`;
DROP TABLE IF EXISTS `friend_request`;
DROP TABLE IF EXISTS `user`;
DROP TABLE IF EXISTS `message_content_type`;

-- USER
CREATE TABLE user (
    id INT AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(50) NOT NULL UNIQUE,
    display_name VARCHAR(50),
    email VARCHAR(100) NOT NULL UNIQUE,
    password VARCHAR(255) NOT NULL,
    dob DATE,
    is_premium BOOLEAN DEFAULT FALSE,
    profile_image LONGTEXT ,
    gender ENUM('male', 'female', 'other') DEFAULT 'other',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
-- Sample USER data
LOCK TABLES `user` WRITE;
INSERT INTO `user` (id, username, display_name, email, password, dob, is_premium, gender, created_at) VALUES
(1, 'alex', 'IAmNotAlex', 'alex@gmail.com', 'abc', '2000-01-01', FALSE, 'female', NOW()),
(2, 'teoenming', 'IAmNotTeoEnMing', 'teoenming@gmail.com', 'abc', '1999-05-15', TRUE,  'male', NOW()),
(3, 'abc', 'Tester', 'abc@example.com', 'abc', '2002-03-30', TRUE, 'other', NOW()),
(4, 'stevenlim', 'Steven Lim', 'stevenlim@gmail.com', 'abc', '2001-07-21', FALSE, 'male', NOW()),
(5, 'xqc', 'xqc', 'xqc@example.com', 'abc', '1995-12-12', FALSE, 'female', NOW());
ALTER TABLE `user` AUTO_INCREMENT = 6;
UNLOCK TABLES;


-- FRIEND REQUESTS (pending only)
CREATE TABLE friend_request (
    id INT AUTO_INCREMENT PRIMARY KEY,
    sender_id INT NOT NULL,
    receiver_id INT NOT NULL,
    requested_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (sender_id) REFERENCES user(id),
    FOREIGN KEY (receiver_id) REFERENCES user(id),
    UNIQUE (sender_id, receiver_id)
);
-- Sample FRIEND REQUESTS data
LOCK TABLES `friend_request` WRITE;
INSERT INTO `friend_request` (id, sender_id, receiver_id, requested_at) VALUES
(1, 1, 2, '2025-06-24 10:00:00'), -- alex + teoenming
(2, 1, 3, NOW()), -- alex + abc
(3, 3, 3, NOW()), -- abc + stevenlim
(4, 4, 5, NOW()), -- stevenlim + xqc
(5, 5, 1, NOW()); -- xqc  alex
ALTER TABLE `friend_request` AUTO_INCREMENT = 6;
UNLOCK TABLES;

-- FRIEND (accepted)
CREATE TABLE friend (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user1_id INT NOT NULL,
    user2_id INT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user1_id) REFERENCES user(id),
    FOREIGN KEY (user2_id) REFERENCES user(id),
    CHECK (user1_id < user2_id),
    UNIQUE (user1_id, user2_id)
);
-- Sample FRIEND data
LOCK TABLES `friend` WRITE;
INSERT INTO `friend` (id, user1_id, user2_id, created_at) VALUES
(1, 3, 5, '2025-06-24 10:00:00'), -- abc + xqc
(2, 1, 3, NOW()); -- abc + teoenming
ALTER TABLE `friend` AUTO_INCREMENT = 3;
UNLOCK TABLES;

-- CHAT TYPE
CREATE TABLE chat_type (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(20) NOT NULL UNIQUE
);
-- Sample FRIEND data
LOCK TABLES `chat_type` WRITE;
INSERT INTO `chat_type` (id,name) VALUES
(1, 'private'),
(2, 'group'); 
ALTER TABLE `chat_type` AUTO_INCREMENT = 3;
UNLOCK TABLES;

-- CHAT
CREATE TABLE chat (
    id INT AUTO_INCREMENT PRIMARY KEY,
    chat_type_id INT NOT NULL,
    name VARCHAR(100) DEFAULT 'private',
    created_by INT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (chat_type_id) REFERENCES chat_type(id),
    FOREIGN KEY (created_by) REFERENCES user(id)
);
-- Sample CHAT data
LOCK TABLES `chat` WRITE;
INSERT INTO `chat` (id, chat_type_id, name, created_by, created_at) VALUES
(1, 1, DEFAULT, 3, '2024-06-01 10:00:00'),
(2, 1, DEFAULT, 3, '2024-06-01 10:05:00'),
(3, 2, 'School project 2025', 3, '2024-06-01 11:00:00');
ALTER TABLE `chat` AUTO_INCREMENT = 4;
UNLOCK TABLES;

-- CHAT MEMBERS
CREATE TABLE chat_member (
    id INT AUTO_INCREMENT PRIMARY KEY,
    chat_id INT NOT NULL,
    user_id INT NOT NULL,
    joined_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (chat_id) REFERENCES chat(id),
    FOREIGN KEY (user_id) REFERENCES user(id),
    UNIQUE (chat_id, user_id)
);
-- Sample CHAT MEMBERS data
LOCK TABLES `chat_member` WRITE;
INSERT INTO `chat_member` (id, chat_id, user_id, joined_at) VALUES
(1, 1, 3, '2024-06-01 10:00:00'),
(2, 1, 2, '2024-06-01 10:00:00'),
(3, 2, 3, '2024-07-01 10:05:00'),
(4, 2, 5, '2024-07-01 10:05:00'),
(5, 3, 3, '2024-08-01 11:00:00'),
(6, 3, 2, '2024-08-01 11:00:00'),
(7, 3, 5, '2024-08-01 11:00:00');
ALTER TABLE `chat_member` AUTO_INCREMENT = 8;
UNLOCK TABLES;

-- CREATE TABLE user_settings (
--     id INT AUTO_INCREMENT PRIMARY KEY,
--     user_id INT NOT NULL,
--     theme VARCHAR(20) DEFAULT 'light',
--     notifications_enabled BOOLEAN DEFAULT TRUE,
--     preferred_language VARCHAR(10) DEFAULT 'en',
--     FOREIGN KEY (user_id) REFERENCES user(id),
--     UNIQUE (user_id)
-- );

-- MESSAGE CONTENT TYPE
CREATE TABLE message_content_type (
    id INT AUTO_INCREMENT PRIMARY KEY,
    content_type ENUM('text', 'image', 'video', 'audio') DEFAULT 'text'
);
-- Sample MESSAGE CONTENT TYPE data
LOCK TABLES `message_content_type` WRITE;
INSERT INTO `message_content_type` (id, content_type) VALUES
(1, 'text'),
(2, 'image');
ALTER TABLE `message_content_type` AUTO_INCREMENT = 3;
UNLOCK TABLES;

-- MESSAGE (can be text or media)
CREATE TABLE message (
    id INT AUTO_INCREMENT PRIMARY KEY,
    chat_id INT NOT NULL,
    sender_id INT NOT NULL,
    content LONGTEXT NOT NULL,
    content_type_id INT NOT NULL,
    sent_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (chat_id) REFERENCES chat(id),
    FOREIGN KEY (sender_id) REFERENCES user(id),
    FOREIGN KEY (content_type_id) REFERENCES message_content_type(id)
);
-- Sample MESSAGE data
LOCK TABLES `message` WRITE;
INSERT INTO `message` (id, chat_id, sender_id, content, content_type_id, sent_at) VALUES
(1, 1, 2, 'Hello I am Teo En Ming, how are you?', 1, '2024-07-01 10:01:00'),      -- text message
(2, 1, 3, 'Hello I am Tester, how are you?', 1, '2024-07-01 10:01:00'),      -- text message
(3, 2, 3, 'Hello I am Tester, how are you?', 1, '2024-08-01 10:02:00'),       -- text message
(4, 2, 5, 'Hello I am xqc, how are you?', 1, '2024-08-01 10:02:00'),       -- text message
(5, 3, 2, 'Hello I am Teo En Ming, how are you?', 1, '2024-09-01 10:06:00'),    -- text message
(6, 3, 5, 'Hello I am xqc, how are you?', 2, '2024-09-01 11:07:00'),     -- image message
(7, 3, 3, 'Hello I am Tester, welcome to this group!', 1, '2024-09-01 11:10:00');      -- text message
ALTER TABLE `message` AUTO_INCREMENT = 8;
UNLOCK TABLES;

-- PAYMENTS
CREATE TABLE feature (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE,
    description TEXT,
    price DECIMAL(10, 2) NOT NULL DEFAULT 0.00
);
-- Sample FEATURE data
LOCK TABLES `feature` WRITE;
INSERT INTO `feature` (id, name, description, price) VALUES
(1, 'Send Pictures', 'Upload images in chat', 1.49);
-- (2, 'Custom Themes', 'Unlock additional color themes for the chat interface.', 2.99),
ALTER TABLE `feature` AUTO_INCREMENT = 2;
UNLOCK TABLES;

-- USER WITH FEATURE
CREATE TABLE user_feature (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    feature_id INT NOT NULL,
    purchased_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES user(id),
    FOREIGN KEY (feature_id) REFERENCES feature(id),
    UNIQUE (user_id, feature_id)
);
-- Sample user_feature data
LOCK TABLES `user_feature` WRITE;
INSERT INTO `user_feature` (id, user_id, feature_id, purchased_at) VALUES
(1, 1, 1, '2024-05-01 11:00:00');
-- (2, 'Custom Themes', 'Unlock additional color themes for the chat interface.', 2.99),
ALTER TABLE `user_feature` AUTO_INCREMENT = 2;
UNLOCK TABLES;