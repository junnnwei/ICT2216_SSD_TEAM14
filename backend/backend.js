require("dotenv").config();
const express = require("express");
const mysql = require("mysql2");
const cors = require("cors");
const fs = require("fs");
const app = express();
const PORT = 5000;

// To load default profile picture 
const defaultProfilePic = fs.readFileSync("default_profile_pic.txt", "utf8");

//Stripe
//need to install stripe package (npm install stripe)
const Stripe = require("stripe");
const stripe = Stripe(
  "sk_test_51RPyUA4KHyKmLPwyvjHGIDkx5b0d3SpUvJhZNyENtD9dgKcrZOkQOmLkprMFeVZZXOIRqbirZKpqUIdOZVBb8fUo00O97EdEib"
); // Replace with your real secret key

// Setup Socket.io 
const http = require("http");
const server = http.createServer(app);
const { Server } = require("socket.io");
const io = new Server(server, {
  cors: { origin: "*" },
});

// // socket.io for friend requests
// socket.on("send_friend_request", (data) => {
//   io.emit("receive_friend_request", data);
// });

// socket.on("accept_friend_request", (data) => {
//   io.emit("friend_request_accepted", data);
// });

// app.listen(PORT, () => {
//   console.log(`Server running on http://localhost:${PORT}`);
// });

server.listen(5000, () => {
  console.log("Server running on http://localhost:5000");
});

io.on("connection", (socket) => {
  console.log("A user connected:", socket.id);

  socket.on("join_chat", (chatId) => {
    socket.join(`chat_${chatId}`);
  });

  socket.on("send_message", (data) => {
    io.to(`chat_${data.chat_id}`).emit("receive_message", data);
  });

  socket.on("disconnect", () => {
    console.log("User disconnected:", socket.id);
  });
});

app.use(cors());
app.use(express.json({ limit: "10mb" }));

const db = mysql.createConnection({
  user: process.env.DB_USER,
  host: process.env.DB_HOST,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  port: process.env.DB_PORT,
});
db.connect((err) => {
  if (err) {
    console.error("Database connection failed:", err);
    return;
  }
  console.log("Connected to database.");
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
  SELECT 
    c.id AS chat_id,
    u_other.display_name AS chat_name,
    u_other.profile_image AS profile_image,
    m.content AS last_message,
    m.content_type_id AS last_message_type,
    m.sent_at AS last_message_time
  FROM chat c
  JOIN user u_other ON u_other.id = (CASE WHEN c.user1_id = ? THEN c.user2_id ELSE c.user1_id END)
  LEFT JOIN (
    SELECT m2.*
    FROM message m2
    INNER JOIN (
      SELECT chat_id, MAX(id) AS max_id
      FROM message
      GROUP BY chat_id
    ) m3 ON m2.chat_id = m3.chat_id AND m2.id = m3.max_id
  ) m ON m.chat_id = c.id
  WHERE c.user1_id = ? OR c.user2_id = ?
  ORDER BY m.sent_at DESC
    `;
  const query1 = `
    SELECT 
      c.id AS chat_id,
      c.chat_type_id,
      CASE 
        WHEN ct.name = 'private' THEN MAX(u2.display_name)
        ELSE c.name
      END AS chat_name,
      MAX(m.content) AS last_message,
      MAX(m.content_type_id) AS last_message_type,
      CASE 
        WHEN ct.name = 'private' THEN MAX(u2.profile_image)
        ELSE (
          SELECT u3.profile_image
          FROM chat_member cm3
          JOIN user u3 ON cm3.user_id = u3.id
          WHERE cm3.chat_id = c.id AND u3.id != ?
          LIMIT 1
        )
      END AS profile_image
    FROM chat_member cm
    JOIN chat c ON cm.chat_id = c.id
    JOIN chat_type ct ON c.chat_type_id = ct.id
    LEFT JOIN (
      SELECT m1.*
      FROM message m1
      INNER JOIN (
        SELECT chat_id, MAX(sent_at) AS max_sent_at
        FROM message
        GROUP BY chat_id
      ) m2 ON m1.chat_id = m2.chat_id AND m1.sent_at = m2.max_sent_at
    ) m ON m.chat_id = c.id
    LEFT JOIN chat_member cm2 ON ct.name = 'private' AND cm2.chat_id = c.id AND cm2.user_id != ?
    LEFT JOIN user u2 ON ct.name = 'private' AND u2.id = cm2.user_id
    WHERE cm.user_id = ?
    GROUP BY c.id
    ORDER BY MAX(m.sent_at) DESC
  `;
  db.query(query, [userId, userId, userId], (err, results) => {
    if (err) return res.status(500).send(err);
    res.json(results);
  });
});

// To get all messages of a chat by chat_id
app.get("/chatMessages/:chat_id", (req, res) => {
  const { chat_id } = req.params;
  db.query(
    `SELECT m.*, u.display_name
     FROM message m
     JOIN user u ON m.sender_id = u.id
     WHERE m.chat_id = ?
     ORDER BY m.sent_at ASC`,
    [chat_id],
    (err, results) => {
      if (err) return res.status(500).send(err);
      res.json(results);
    }
  );
});

// Create 1-1 chats
app.post("/chat/create", (req, res) => {
  const { user1_id, user2_id } = req.body;
  const [uid1, uid2] =
    user1_id < user2_id ? [user1_id, user2_id] : [user2_id, user1_id];
  const query = `
    INSERT INTO chat (user1_id, user2_id)
    VALUES (?, ?)
  `;
  db.query(query, [uid1, uid2], (err, result) => {
    if (err) return res.status(500).send(err);
    res.send({ chat_id: result.insertId });
  });
});

// Login functions -----------------------------------------------------------------------------------------

// To login
app.post("/login", (req, res) => {
  const { username, password } = req.body;
  const query = "SELECT * FROM user WHERE username = ? AND password = ?";
  db.query(query, [username, password], (err, results) => {
    if (err) return res.status(500).send(err);
    if (results.length === 0)
      return res.status(401).send("Invalid credentials");
    res.json(results[0]);
  });
});

// Register functions -----------------------------------------------------------------------------------------

const user_role_id = 1;

// Register user
app.post("/register", (req, res) => {
  const { username, display_name, email, password, dob, gender } = req.body;
  const query = `
    INSERT INTO user (username, display_name, email, password, dob, gender,profile_image, user_role_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `;
  db.query(
    query,
    [
      username,
      display_name,
      email,
      password,
      dob,
      gender,
      defaultProfilePic,
      user_role_id,
    ],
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
  const query = "SELECT * FROM user WHERE id = ?";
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
  const query = "UPDATE user SET display_name = ? WHERE id = ?";
  db.query(query, [display_name, id], (err, result) => {
    if (err) return res.status(500).send(err);
    res.send({ success: true });
  });
});

// Update premium status
app.put("/user/:id/is_premium", (req, res) => {
  const { id } = req.params;
  const { is_premium } = req.body;
  const query = "UPDATE user SET is_premium = ? WHERE id = ?";
  db.query(query, [is_premium, id], (err, result) => {
    if (err) return res.status(500).send(err);
    res.send({ success: true });
  });
});

// Update profile image
app.put("/user/:id/profile_image", (req, res) => {
  const { id } = req.params;
  const { profile_image } = req.body;
  const query = "UPDATE user SET profile_image = ? WHERE id = ?";
  db.query(query, [profile_image, id], (err, result) => {
    if (err) return res.status(500).send(err);
    res.send({ success: true });
  });
});

// Update profile image
app.put("/user/:id/profile_image", (req, res) => {
  const { id } = req.params;
  const { profile_image } = req.body;
  const query = "UPDATE user SET profile_image = ? WHERE id = ?";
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
    INSERT INTO friend_request (sender_id, receiver_id, requested_at)
    VALUES (?, ?, NOW())
  `;
  db.query(query, [sender_id, receiver_id], (err, result) => {
    if (err) return res.status(500).send(err);
    res.send({ id: result.insertId });
  });
});

// Get friend requests received by a user
app.get("/friend_requests/:userId", (req, res) => {
  const { userId } = req.params;
  const query = `
    SELECT fr.sender_id, u.display_name AS sender_name
    FROM friend_request fr
    JOIN user u ON fr.sender_id = u.id
    WHERE fr.receiver_id = ?
  `;
  db.query(query, [userId], (err, results) => {
    if (err) return res.status(500).send(err);
    res.json(results);
  });
});

// Accept friend request
app.post("/acceptFriend", (req, res) => {
  const { user1_id, user2_id } = req.body;
  const query = `
    INSERT INTO friend (user1_id, user2_id, created_at)
    VALUES (?, ?, NOW())
  `;
  db.query(query, [user1_id, user2_id], (err, result) => {
    if (err) return res.status(500).send(err);
    
    // Remove the friend request after accepting
    const deleteQuery = `
      DELETE FROM friend_request
      WHERE (sender_id = ? AND receiver_id = ?)
         OR (sender_id = ? AND receiver_id = ?)
    `;
    db.query(deleteQuery, [user1_id, user2_id, user2_id, user1_id], (err2) => {
      if (err2) return res.status(500).send(err2);
      res.send({ success: true });
    });
  });
});

// cancel friend request
app.post("/cancelFriendRequest", (req, res) => {
  const { sender_id, receiver_id } = req.body;
  const query = `
    DELETE FROM friend_request
    WHERE sender_id = ? AND receiver_id = ?
  `;
  db.query(query, [sender_id, receiver_id], (err, result) => {
    if (err) return res.status(500).send(err);
    res.send({ success: true });
  });
});

// Get friend requests for a user
app.get("/friend_requests/:userId", (req, res) => {
  const { userId } = req.params;
  const query = `
    SELECT fr.sender_id, u.display_name AS sender_name
    FROM friend_request fr
    JOIN user u ON fr.sender_id = u.id
    WHERE fr.receiver_id = ?
  `;
  db.query(query, [userId], (err, results) => {
    if (err) return res.status(500).send(err);
    res.json(results);
  });
});

// Get all users
app.get("/users", (req, res) => {
  const query = "SELECT * FROM user";
  db.query(query, (err, results) => {
    if (err) return res.status(500).send(err);
    res.json(results);
  });
});

// Get users with pagination (limit and offset)
app.get("/users/paginated", (req, res) => {
  const offset = parseInt(req.query.offset) || 0; // Starting index
  const query = "SELECT * FROM user LIMIT 10 OFFSET ?";
  db.query(query, [offset], (err, results) => {
    if (err) return res.status(500).send(err);
    res.json(results);
  });
});

// Search users by username or display_name
app.get("/users/search", (req, res) => {
  const { q } = req.query;
  const query = `
    SELECT * FROM user
    WHERE username LIKE ? OR display_name LIKE ?
  `;
  const searchTerm = `%${q}%`;
  db.query(query, [searchTerm, searchTerm], (err, results) => {
    if (err) return res.status(500).send(err);
    res.json(results);
  });
});

// Stripe payment route
app.post("/create-checkout-session", async (req, res) => {
  try {
    const { userId } = req.body;
    const session = await stripe.checkout.sessions.create({
      payment_method_types: ["card"],
      line_items: [
        {
          price: "price_1RRbth4KHyKmLPwyBzHcC1Vd", // Replace with your actual Stripe Price ID
          quantity: 1,
        },
      ],
      mode: "payment", // Use 'payment' for one-time, 'subscription' for recurring
      success_url: "http://localhost:3000/chat?subscribed=1",
      cancel_url: "http://localhost:3000/cancel",
      metadata: { userId: userId },
    });
    res.json({ url: session.url });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});
