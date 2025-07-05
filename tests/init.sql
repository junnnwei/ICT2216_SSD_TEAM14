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
  'testuser', 'Test User', '2300000@sit.singaporetech.edu.sg',
  '$2b$10$IMon9il0NGwOiLQOmM0NCeExAiMKxoQE7mG5BjdCUFZgO7TUmgSsK',
  '2000-01-01', 1,
  0, 0, 'other', 1, 0
);

CREATE TABLE IF NOT EXISTS login_attempts (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(100) NOT NULL,
  ip VARCHAR(45),
  attempt_time DATETIME DEFAULT CURRENT_TIMESTAMP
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