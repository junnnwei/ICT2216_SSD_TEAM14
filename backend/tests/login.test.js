require('dotenv').config({ path: './.env' });
const chai = require('chai');
const expect = chai.expect;
const request = require('supertest');
const bcrypt = require('bcrypt');
const mysql = require('mysql2');
const app = require('../app');

let db;

const saltRounds = 10;

before(async () => {
  db = await mysql.createConnection({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    port: process.env.DB_PORT,
  });

  const hashedPassword = await bcrypt.hash('Test1234!', saltRounds);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS user (
    id INT AUTO_INCREMENT PRIMARY KEY,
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
  `);

    await db.execute(`
    INSERT INTO user (
        username, display_name, email, password, user_role_id, is_verified, totp_enabled, lockout_expiry
    ) VALUES (?, ?, ?, ?, ?, true, false, NULL)
    `, ['testuser', 'Test User', '0000000@sit.edu.sg', hashedPassword, 1]);
    });

after(async () => {
  await db.execute("DROP TABLE IF EXISTS user");
  await db.end();
});

describe('POST /login', () => {
  it('should login and return JWT tokens', async () => {
    const res = await request(app)
      .post('/login')
      .send({
        email: '0000000@sit.edu.sg',
        password: 'Test1234!',
        turnstileToken: 'mock-turnstile'
      });

    expect(res.statusCode).to.equal(200);
  });

  it('should reject wrong password', async () => {
    const res = await request(app)
      .post('/login')
      .send({
        email: '0000000@sit.edu.sg',
        password: 'WrongPassword123!',
        turnstileToken: 'mock-turnstile'
      });

    expect(res.statusCode).to.equal(401);
  });
});
