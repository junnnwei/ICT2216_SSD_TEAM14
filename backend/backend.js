require("dotenv").config();
const express = require("express");
const mysql = require("mysql");
const cors = require("cors");
const fs = require("fs");
const app = express();
const PORT = 5000;

app.use(cors());
app.use(express.json({ limit: "10mb" }));
// app.use(express.json());


const defaultProfilePic = fs.readFileSync(
  "backend/default_profile_pic.txt",
  "utf8"
);
const db = mysql.createConnection({
  user: process.env.DB_USER,
  host: process.env.DB_HOST,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
});

app.get("/", (req, res) => {
  res.json({ message: "Welcome to the backend!" });
});

// Chat functions -----------------------------------------------------------------------------------------
// To send message regardless of content type
app.post("/sendMessage", (req, res) => {
  const { chat_id, sender_id, content, content_type_id } = req.body;
  const query =
    "INSERT INTO message (chat_id, sender_id, content, content_type_id, sent_at) VALUES (?, ?, ?, ?, NOW())";
  db.query(
    query,
    [chat_id, sender_id, content, content_type_id],
    (err, result) => {
      if (err) return res.status(500).send(err);
      res.send({ id: result.insertId });
    }
  );
});

// To get list of chats of user by user_id
app.get("/chats/:userId", (req, res) => {
  const { userId } = req.params;
  const query = `
    SELECT chat.*
    FROM chat_member
    JOIN chat ON chat_member.chat_id = chat.id
    WHERE chat_member.user_id = ?
  `;
  db.query(query, [userId], (err, results) => {
    if (err) return res.status(500).send(err);
    res.json(results);
  });
});

// To get all messages of a chat by chat_id
app.get("/chatMessages/:chat_id", (req, res) => {
  const { chat_id } = req.params;
  db.query("SELECT * FROM message WHERE chat_id = ?", [id], (err, results) => {
    if (err || results.length === 0) return res.status(404).send("Not found");
    res.send(results[0]);
  });
});

// Create 1-1 chats
app.post("/chats/private", (req, res) => {
  const { user1_id, user2_id } = req.body;
  const query = `
    INSERT INTO chats (chat_type_id, created_by)
    VALUES (1, ?)
  `;
  db.query(query, [user1_id], (err, result) => {
    if (err) return res.status(500).send(err);
    const chatId = result.insertId;
    const memberQuery = `
      INSERT INTO chat_members (chat_id, user_id) VALUES (?, ?), (?, ?)
    `;
    db.query(memberQuery, [chatId, user1_id, chatId, user2_id], (err2) => {
      if (err2) return res.status(500).send(err2);
      res.send({ chat_id: chatId });
    });
  });
});

// Create group chat
app.post("/chats/group", (req, res) => {
  const { name, created_by, member_ids } = req.body;
  const query = `
    INSERT INTO chats (chat_type_id, name, created_by)
    VALUES (2, ?, ?)
  `;
  db.query(query, [name, created_by], (err, result) => {
    if (err) return res.status(500).send(err);
    const chatId = result.insertId;
    const values = member_ids.map((user_id) => [chatId, user_id]);
    const memberQuery = `
      INSERT INTO chat_members (chat_id, user_id) VALUES ?
    `;
    db.query(memberQuery, [values], (err2) => {
      if (err2) return res.status(500).send(err2);
      res.send({ chat_id: chatId });
    });
  });
});

// Login functions -----------------------------------------------------------------------------------------

// To login
app.post("/login", (req, res) => {
  const { username, password } = req.body;
  const query = "SELECT * FROM users WHERE username = ? AND password = ?";
  db.query(query, [username, password], (err, results) => {
    if (err) return res.status(500).send(err);
    if (results.length === 0)
      return res.status(401).send("Invalid credentials");
    res.json(results[0]);
  });
});

// Register functions -----------------------------------------------------------------------------------------

// Register user
app.post("/register", (req, res) => {
  const { username, display_name, email, password, dob, gender } = req.body;
  const query = `
    INSERT INTO users (username, display_name, email, password, dob, gender)
    VALUES (?, ?, ?, ?, ?, ?)
  `;
  db.query(
    query,
    [username, display_name, email, password, dob, gender],
    (err, result) => {
      if (err) return res.status(500).send(err);
      res.send({ id: result.insertId });
    }
  );
});

app.post("/registerTest", (req, res) => {
  const { username, display_name, email, password, dob, gender } = req.body;
  const query = `
    INSERT INTO users (username, display_name, email, password, dob, gender,profile_image)
    VALUES (?, ?, ?, ?, ?, ?)
  `;
  db.query(
    query,
    [username, display_name, email, password, dob, gender, defaultProfilePic],
    (err, result) => {
      if (err) return res.status(500).send(err);
      res.send({ id: result.insertId });
    }
  );
});

// Setting functions -----------------------------------------------------------------------------------------
// Get user info by user ID
app.get("/user/:id", (req, res) => {
  const { id } = req.params;
  const query = "SELECT * FROM users WHERE id = ?";
  db.query(query, [id], (err, results) => {
    if (err) return res.status(500).send(err);
    if (results.length === 0) return res.status(404).send("User not found");
    res.json(results[0]);
  });
});

// Update display name
app.put("/user/:id/display_name", (req, res) => {
  const { id } = req.params;
  const { display_name } = req.body;
  const query = "UPDATE users SET display_name = ? WHERE id = ?";
  db.query(query, [display_name, id], (err, result) => {
    if (err) return res.status(500).send(err);
    res.send({ success: true });
  });
});

// Update premium status
app.put("/user/:id/is_premium", (req, res) => {
  const { id } = req.params;
  const { is_premium } = req.body;
  const query = "UPDATE users SET is_premium = ? WHERE id = ?";
  db.query(query, [is_premium, id], (err, result) => {
    if (err) return res.status(500).send(err);
    res.send({ success: true });
  });
});

// Update profile image
app.put("/user/:id/profile_image", (req, res) => {
  const { id } = req.params;
  const { profile_image } = req.body;
  const query = "UPDATE users SET profile_image = ? WHERE id = ?";
  db.query(query, [profile_image, id], (err, result) => {
    if (err) return res.status(500).send(err);
    res.send({ success: true });
  });
});

// Update profile image
app.put("/user/:id/profile_image", (req, res) => {
  const { id } = req.params;
  const { profile_image } = req.body;
  const query = "UPDATE users SET profile_image = ? WHERE id = ?";
  db.query(query, [profile_image, id], (err, result) => {
    if (err) return res.status(500).send(err);
    res.send({ success: true });
  });
});

// Add new purchased feature
app.post("/purchaseFeature", (req, res) => {
  const { user_id, feature_id } = req.body;
  const query = `
    INSERT INTO user_features (user_id, feature_id, purchased_at)
    VALUES (?, ?, NOW())
  `;
  db.query(query, [user_id, feature_id], (err, result) => {
    if (err) return res.status(500).send(err);
    res.send({ id: result.insertId });
  });
});

// Friend functions -----------------------------------------------------------------------------------------

// Send friend request
app.post("/friend_requests", (req, res) => {
  const { sender_id, receiver_id } = req.body;
  const query = `
    INSERT INTO friend_requests (sender_id, receiver_id, requested_at)
    VALUES (?, ?, NOW())
  `;
  db.query(query, [sender_id, receiver_id], (err, result) => {
    if (err) return res.status(500).send(err);
    res.send({ id: result.insertId });
  });
});

// Accept friend request / add friend (Includes deleting the request)
app.post("/acceptFriend", (req, res) => {
  const { user1_id, user2_id } = req.body;
  const insertQuery = `
    INSERT INTO friends (user1_id, user2_id, created_at)
    VALUES (?, ?, NOW())
  `;
  db.query(insertQuery, [user1_id, user2_id], (err, result) => {
    if (err) return res.status(500).send(err);
    const deleteQuery = `
      DELETE FROM friend_requests
      WHERE (sender_id = ? AND receiver_id = ?)
         OR (sender_id = ? AND receiver_id = ?)
    `;
    db.query(deleteQuery, [user1_id, user2_id, user2_id, user1_id], (err2) => {
      if (err2) return res.status(500).send(err2);
      res.send({ id: result.insertId, deleted: true });
    });
  });
});

// Get all users
app.get("/users", (req, res) => {
  const query = "SELECT * FROM users";
  db.query(query, (err, results) => {
    if (err) return res.status(500).send(err);
    res.json(results);
  });
});

// Get users with pagination (limit and offset)
app.get("/users/paginated", (req, res) => {
  const offset = parseInt(req.query.offset) || 0; // Starting index
  const query = "SELECT * FROM users LIMIT 10 OFFSET ?";
  db.query(query, [offset], (err, results) => {
    if (err) return res.status(500).send(err);
    res.json(results);
  });
});

// Search users by username or display_name
app.get("/users/search", (req, res) => {
  const { q } = req.query;
  const query = `
    SELECT * FROM users
    WHERE username LIKE ? OR display_name LIKE ?
  `;
  const searchTerm = `%${q}%`;
  db.query(query, [searchTerm, searchTerm], (err, results) => {
    if (err) return res.status(500).send(err);
    res.json(results);
  });
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
