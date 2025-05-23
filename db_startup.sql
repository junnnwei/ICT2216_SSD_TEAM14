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
DROP TABLE IF EXISTS `user_role`;


-- USER ROLE TYPE
CREATE TABLE user_role (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_role ENUM('admin', 'user') DEFAULT 'user'
);
-- Sample USER ROLE data
LOCK TABLES `user_role` WRITE;
INSERT INTO `user_role` (id, user_role) VALUES
(1, 'admin'),
(2, 'user');
ALTER TABLE `user_role` AUTO_INCREMENT = 3;
UNLOCK TABLES;

-- USER
CREATE TABLE user (
    id INT AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(50) NOT NULL UNIQUE,
    display_name VARCHAR(50),
    email VARCHAR(100) NOT NULL UNIQUE,
    password VARCHAR(255) NOT NULL,
    dob DATE,
    user_role_id INT NOT NULL,
    is_premium BOOLEAN DEFAULT FALSE,
    is_banned BOOLEAN DEFAULT FALSE,
    profile_image LONGTEXT ,
    gender ENUM('male', 'female', 'other') DEFAULT 'other',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_role_id) REFERENCES user_role(id)
);
-- Sample USER data
LOCK TABLES `user` WRITE;
INSERT INTO `user` (id, username, display_name, email, password, dob, user_role_id, is_premium, is_banned, gender, created_at) VALUES
(1, 'alex', 'IAmNotAlex', 'alex@gmail.com', 'abc', '2000-01-01', 1, FALSE, FALSE, 'female', NOW()),
(2, 'teoenming', 'IAmNotTeoEnMing', 'teoenming@gmail.com', 'abc', '1999-05-15', 2, TRUE, FALSE,  'male', NOW()),
(3, 'abc', 'Tester', 'abc@example.com', 'abc', '2002-03-30', 1, TRUE, FALSE, 'other', NOW()),
(4, 'stevenlim', 'Steven Lim', 'stevenlim@gmail.com', 'abc', '2001-07-21', 2, FALSE, FALSE, 'male', NOW()),
(5, 'xqc', 'xqc', 'xqc@example.com', 'abc', '1995-12-12', 2, FALSE, FALSE, 'female', NOW());
UPDATE user
SET profile_image = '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';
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
(1, 1, 2, 'Hello I am Teo En Ming, how are you?', 1, '2024-07-01 10:01:00'), 
(2, 1, 3, 'Hello I am Tester, how are you?', 1, '2024-07-01 10:01:00'), 
(3, 2, 3, 'Hello I am Tester, how are you?', 1, '2024-08-01 10:02:00'), 
(4, 2, 5, 'Hello I am xqc, how are you?', 1, '2024-08-01 10:02:00'), 
(5, 3, 2, 'Hello I am Teo En Ming, how are you?', 1, '2024-09-01 10:06:00'),  
(6, 3, 5, 'Hello I am xqc, how are you?', 1, '2024-09-01 11:07:00'), 
(7, 3, 3, 'Hello I am Tester, welcome to this group!', 1, '2024-09-01 11:10:00'), 
(8, 3, 3, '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', 2, '2024-09-01 11:15:00'); 

ALTER TABLE `message` AUTO_INCREMENT = 9;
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