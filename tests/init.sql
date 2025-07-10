CREATE TABLE active_sessions (
  user_id INT NOT NULL PRIMARY KEY,
  socket_id VARCHAR(255) NOT NULL,
  login_time DATETIME DEFAULT CURRENT_TIMESTAMP,
  is_valid TINYINT(1) DEFAULT 1
);

CREATE TABLE IF NOT EXISTS app_logs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
  level VARCHAR(10),
  message TEXT NOT NULL,
  user_id INT,
  ip_address VARCHAR(45),
  email VARCHAR(100),
  socketId VARCHAR(100)
);

CREATE TABLE IF NOT EXISTS app_logs_archive (
  id INT AUTO_INCREMENT PRIMARY KEY,
  timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
  level VARCHAR(10),
  message TEXT NOT NULL,
  user_id INT,
  ip_address VARCHAR(45),
  email VARCHAR(100),
  socketId VARCHAR(100)
  -- , FOREIGN KEY (user_id) REFERENCES user(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS chat (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user1_id INT NOT NULL,
  user2_id INT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX (user1_id),
  INDEX (user2_id)
  -- , FOREIGN KEY (user1_id) REFERENCES user(id) ON DELETE CASCADE,
  --   FOREIGN KEY (user2_id) REFERENCES user(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS chat_type (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(20) NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS feature (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL UNIQUE,
  description TEXT,
  price DECIMAL(10,2) NOT NULL DEFAULT 0.00
);

CREATE TABLE IF NOT EXISTS friend (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user1_id INT NOT NULL,
  user2_id INT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX (user1_id),
  INDEX (user2_id)
);

CREATE TABLE IF NOT EXISTS friend_request (
  id INT AUTO_INCREMENT PRIMARY KEY,
  sender_id INT NOT NULL,
  receiver_id INT NOT NULL,
  requested_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX (sender_id),
  INDEX (receiver_id)
);

CREATE TABLE IF NOT EXISTS login_attempts (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(100) NOT NULL,
  ip VARCHAR(45),
  attempt_time DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS message (
  id INT AUTO_INCREMENT PRIMARY KEY,
  chat_id INT NOT NULL,
  sender_id INT NOT NULL,
  content LONGTEXT NOT NULL,
  content_type_id INT NOT NULL,
  sent_at BIGINT NOT NULL,
  iv VARCHAR(255) NOT NULL,
  signature LONGTEXT NOT NULL,
  INDEX (chat_id),
  INDEX (sender_id),
  INDEX (content_type_id)
);

CREATE TABLE IF NOT EXISTS message_content_type (
  id INT AUTO_INCREMENT PRIMARY KEY,
  content_type ENUM('text','image','video','audio') DEFAULT 'text'
);

CREATE TABLE IF NOT EXISTS password_history (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  changed_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  INDEX (user_id)
);

CREATE TABLE IF NOT EXISTS reset_tokens (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  token VARCHAR(512) NOT NULL,
  used TINYINT NOT NULL DEFAULT 0,
  expires_at DATETIME NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX (user_id)
);

CREATE TABLE IF NOT EXISTS totp_attempts (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  ip VARCHAR(45),
  attempt_time DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE user (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(50) NOT NULL UNIQUE,
  display_name VARCHAR(50),
  email VARCHAR(100) NOT NULL UNIQUE,
  password VARCHAR(255) NOT NULL,
  dob DATE,
  user_role_id INT NOT NULL,
  is_premium TINYINT(1) DEFAULT 0,
  is_banned TINYINT(1) DEFAULT 0,
  profile_image LONGTEXT,
  gender ENUM('male', 'female', 'other') DEFAULT 'other',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  is_verified TINYINT(1) DEFAULT 0,
  verification_token VARCHAR(255),
  token_expiry DATETIME,
  totp_secret VARCHAR(255),
  totp_enabled TINYINT(1) DEFAULT 0,
  vault_blob JSON,
  ecdh_public TEXT,
  ecdsa_public TEXT,
  lockout_expiry DATETIME,
  totp_lockout_expiry DATETIME,
  vault_lockout_expiry DATETIME
);

INSERT INTO user (
  username, display_name, email, password, dob, user_role_id,
  is_premium, is_banned, gender, is_verified, totp_enabled
) VALUES (
  'testuser', 'testuser', '2300000@sit.singaporetech.edu.sg',
  '$2b$10$IMon9il0NGwOiLQOmM0NCeExAiMKxoQE7mG5BjdCUFZgO7TUmgSsK',
  '2000-01-01', 1,
  0, 0, 'other', 1, 0
);

INSERT INTO user (
  username, display_name, email, password, dob, user_role_id,
  is_premium, is_banned, gender, is_verified, totp_enabled
) VALUES (
  'hiewtest', 'hiewtest', '1231231@sit.singaporetech.edu.sg',
  '$2b$10$.ZQAI2Z9t.oxMEvYyXmAA.6di5mGsGMcjuDjqOPsu.GusdDErX3c.',
  '2001-12-01', 2,
  0, 0, 'female', 1, 0
);


DELETE FROM user WHERE username = 'admin';
-- DELETE FROM user WHERE username = 'hiewtest';


INSERT INTO user (
  username, display_name, email, password, dob, user_role_id,
  is_premium, is_banned, gender, is_verified, totp_enabled
) VALUES (
  'admin', 'admin', '1234567@sit.singaporetech.edu.sg',
  '$2b$10$bdhcNvrDN574uB3vbBkhJ.ecdrMtgarXj9N179JCqZVlgO/BtdSm2',
  '2001-12-01', 1,
  0, 0, 'female', 1, 0
);

INSERT INTO user (
  username, display_name, email, password, dob, user_role_id,
  is_premium, is_banned, gender, is_verified, totp_enabled
) VALUES (
  'hiewtesting', 'hiewtesting', '2302193@sit.singaporetech.edu.sg',
  '$2b$10$.ZQAI2Z9t.oxMEvYyXmAA.6di5mGsGMcjuDjqOPsu.GusdDErX3c.',
  '2001-12-01', 1,
  0, 0, 'female', 1, 0
);

INSERT INTO user (
  username, display_name, email, password, dob, user_role_id,
  is_premium, is_banned, gender, is_verified, totp_enabled
) VALUES (
  'userT', 'userT', '1098765@sit.singaporetech.edu.sg',
  'TengTeng123!', '2000-01-01', 1,
  0, 0, 'other', 1, 0
);

INSERT INTO user (
  username, display_name, email, password, dob, user_role_id,
  is_premium, is_banned, gender, is_verified, totp_enabled
) VALUES (
  'userTest', 'userTest', '0987654@sit.singaporetech.edu.sg',
  'TengTeng123!',
  '2000-01-01', 2,
  0, 0, 'other', 1, 0
);

CREATE TABLE IF NOT EXISTS user_feature (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  feature_id INT NOT NULL,
  purchased_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX (user_id),
  INDEX (feature_id)
);

CREATE TABLE IF NOT EXISTS user_role (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_role ENUM('admin', 'user') DEFAULT 'user'
);

CREATE TABLE IF NOT EXISTS vault_attempts (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  ip VARCHAR(45),
  attempt_time DATETIME DEFAULT CURRENT_TIMESTAMP,
  INDEX (user_id)
);