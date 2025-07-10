/* Dependencies */
require("dotenv").config();
const express = require("express");
const http = require("http");
const cors = require("cors");
const { Server } = require("socket.io");
const jwt = require("jsonwebtoken");
const cookieParser = require("cookie-parser");
const helmet = require("helmet");
const logger = require("./logger");
const cron = require("node-cron");
const db = require("./dbConnection");
const redis = require("./redis");

// Import controllers
const authController = require("./controllers/authController");
const userController = require("./controllers/userController");
const chatController = require("./controllers/chatController");
const friendController = require("./controllers/friendController");
const vaultController = require("./controllers/vaultController");
const paymentController = require("./controllers/paymentController");
const adminController = require("./controllers/adminController");
const totpController = require("./controllers/totpController");

/* Initialize App */
const app = express();
app.set("trust proxy", "loopback");
app.disable("x-powered-by");
const server = http.createServer(app);
const PORT = 5000;
const { FRONTEND_BASE_URL } = require("./config");

const { MAX_ALLOWED_CONTENT_LENGTH } = require("./config");

app.use(helmet());

app.use(
  helmet.contentSecurityPolicy({
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "https:"],
      imgSrc: ["'self'", "data:"],
      objectSrc: ["'none'"],
      upgradeInsecureRequests: [],
      frameAncestors: ["'none'"],
    },
  })
);

/* WebSocket IO */
const io = new Server(server, {
  // Defined to strictly frontend port for security
  cors: { origin: FRONTEND_BASE_URL },
  methods: ["GET", "POST"],
  credentials: true,
  maxHttpBufferSize: 5e6, // 5MB
});

app.set("io", io);

// Rate Limiter
const rateLimit = require("express-rate-limit");

// Provide exception for test environment
let authLimiter;

// If test environment, increase max count so that it doesn't restrict test cases
if (process.env.NODE_ENV === "test") {
  authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 1000,
    message: { message: "Too many attempts, please try again later." },
    handler: (req, res, next, options) => {
      console.warn(`Rate limit exceeded for IP: ${req.ip}`);
      res.status(options.statusCode).json(options.message);
    },
  });
}

// Normal environment
else {
  authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 30,
    message: { message: "Too many attempts, please try again later." },
    handler: (req, res, next, options) => {
      console.warn(`Rate limit exceeded for IP: ${req.ip}`);
      logger.warn(`Rate limit exceeded for IP: ${req.ip}`);
      res.status(options.statusCode).json(options.message);
    },
  });
}

app.use(express.json({ limit: "10mb" }));

app.use(
  cors({
    origin: FRONTEND_BASE_URL, // Use the configured frontend base URL
    credentials: true,
  })
);

app.use(cookieParser());

// Global error handler for uncaught backend exceptions
// Keep 'next' in signature for Express to recognize it as an error handler
// Ignore this error in ESLint
app.use((err, req, res, next) => {
  logger.error("Unhandled error occurred", {
    error: err.message,
    stack: err.stack,
    path: req.originalUrl,
    ip: req.ip,
  });
  res.status(500).send("Internal Server Error");
});

/* No errors above, log that server is currently running */
server.listen(5000, () => {
  console.log(`Server running on port`, PORT);
});

// WebSocket Portion
io.on("connection", (socket) => {
  console.log("User connected:", socket.id);

  socket.on("authenticate", async ({ userId }) => {
    if (!userId) return;

    // Check if there's an existing session
    const checkQuery =
      "SELECT socket_id FROM active_sessions WHERE user_id = ? AND is_valid = TRUE";
    db.query(checkQuery, [userId], (err, results) => {
      if (err) return console.error("DB error:", err);

      if (results.length > 0) {
        const existingSocketId = results[0].socket_id;

        // Force logout old session if it's different
        if (existingSocketId !== socket.id) {
          console.log(
            `Forcing logout of user ${userId} on socket ${existingSocketId}`
          );
          io.to(existingSocketId).emit("force_logout", {
            message: "Logged out due to a new login.",
          });

          const invalidateQuery =
            "UPDATE active_sessions SET is_valid = FALSE WHERE socket_id = ?";
          db.query(invalidateQuery, [existingSocketId]);
        }

        // Update existing record with new socket
        const updateQuery = `
          UPDATE active_sessions SET socket_id = ?, login_time = NOW(), is_valid = TRUE WHERE user_id = ?
        `;
        db.query(updateQuery, [socket.id, userId]);
      } else {
        // Insert new session
        const insertQuery = `
          INSERT INTO active_sessions (user_id, socket_id, is_valid)
          VALUES (?, ?, TRUE)
        `;
        db.query(insertQuery, [userId, socket.id]);
      }

      console.log(`User ${userId} session now active on ${socket.id}`);
    });
  });

  socket.on("join_chat", (chatId) => {
    socket.join(`chat_${chatId}`);
  });

  socket.on("send_message", (data, callback) => {
    if (
      !data.chat_id ||
      !data.sender_id ||
      !data.content ||
      !data.content_type_id ||
      !data.timestamp ||
      !data.iv ||
      !data.signature
    ) {
      return callback({ error: "Missing message metadata fields." });
    }

    if (data.content.length > MAX_ALLOWED_CONTENT_LENGTH) {
      return callback({ error: "Message too long." });
    }

    io.to(`chat_${data.chat_id}`).emit("receive_message", data);

    // Notify the other user to reload their chat list
    const findOtherUserIdQuery = `
  SELECT user1_id, user2_id FROM chat WHERE id = ?
`;
    db.query(findOtherUserIdQuery, [data.chat_id], (err, result) => {
      if (!err && result.length > 0) {
        const { user1_id, user2_id } = result[0];
        const otherUserId = user1_id === data.sender_id ? user2_id : user1_id;

        const getSocketQuery = `
      SELECT socket_id FROM active_sessions
      WHERE user_id = ? AND is_valid = TRUE
    `;
        db.query(getSocketQuery, [otherUserId], (err2, socketResults) => {
          if (!err2 && socketResults.length > 0) {
            const receiverSocket = socketResults[0].socket_id;
            io.to(receiverSocket).emit("new_chat_or_message", {
              chat_id: data.chat_id,
              sender_id: data.sender_id,
            });
          }
        });
      }
    });
  });

  socket.on("friend_removed", ({ remover_id, removed_id }) => {
    if (!remover_id || !removed_id) return;

    const getSocketQuery = `
      SELECT socket_id FROM active_sessions
      WHERE user_id = ? AND is_valid = TRUE
    `;

    [remover_id, removed_id].forEach((userId) => {
      db.query(getSocketQuery, [userId], (err, results) => {
        if (!err && results.length > 0) {
          const socketId = results[0].socket_id;
          io.to(socketId).emit("friend_removed", { remover_id, removed_id });
        }
      });
    });
  });
  
  socket.on("disconnect", () => {
    console.log("User disconnected:", socket.id);
  });
});

app.get("/", (req, res) => {
  res.json({ message: "Welcome to the backend!" });
});

// Auth Controller -----------------------------------------------------------------------------------------
// To login
app.post("/login", authLimiter, authController.login);
app.post("/refresh-token", authController.refreshToken);
// logout function to clear cookies
app.post("/logout", authController.logout);
// Form Submission - Server Sided Check
app.post("/register", authLimiter, authController.register);
// Forgot password functions -----------------------------------------------------------------------------------------
app.post("/forgotpassword", authLimiter, authController.forgotPassword);
// Reset password functions -----------------------------------------------------------------------------------------
app.post("/resetpassword", authLimiter, authController.resetPassword);
/* Email Verification: Validation Endpoint */
app.post("/verifyemail", authLimiter, authController.verifyEmail);
/* Email Verification: Resend Endpoint */
app.post(
  "/resend-verification",
  authLimiter,
  authController.resendVerification
);
// Token verifications ----------------------------------------------------------------------------------------
app.get("/verifytoken", authController.verifyToken);
// Helper: for cookie info
app.get("/me", authenticateToken, authController.me);

// Admin Controller -----------------------------------------------------------------------------------------
// logs that can be viewed at admin homepage
app.get("/admin/logs", validateCsrf, adminController.adminLog);

// Payment Controller -----------------------------------------------------------------------------------------
// Stripe payment functions ---------------------------------------------------------------------------------
app.post(
  "/create-checkout-session",
  authenticateToken,
  paymentController.createCheckoutSession
);
// Update your verify-payment endpoint (around line 2147)
app.post("/verify-payment", authenticateToken, paymentController.verifyPayment);
// Add new purchased feature
app.post("/purchaseFeature", paymentController.purchaseFeature);

// Chat Controller -----------------------------------------------------------------------------------------
// To send message regardless of content type
app.post("/sendMessage", validateCsrf, chatController.sendMessage);
// To get list of chats of user by user_id
app.get("/chats/:userId", validateCsrf, chatController.getChatsByUserId);
// To get all messages of a chat by chat_id
app.get("/chatMessages/:chat_id", chatController.getMessagesByChatId);
// Create 1-1 chats
app.post("/chat/create", validateCsrf, chatController.createChat);

// Friend Controller -----------------------------------------------------------------------------------------
// Send friend request
app.post("/friend_requests", friendController.sendFriendRequest);
// Get friend requests received by a user

// For test environment workaround
if (process.env.NODE_ENV === "test") {
  app.get("/friend_requests/:userId", friendController.getFriendRequestByUser);
  app.post("/acceptFriend", friendController.acceptFriend);
  // Remove friend
  app.post("/removeFriend", friendController.removeFriend);
  // cancel friend request
  app.post("/cancel_friend_request", friendController.cancelFriendRequest);
  app.get(
    "/friend_requests_sent/:userId",
    friendController.getFriendRequestSentByUser
  );
  // Get all friends for a user
  app.get("/friends/:userId", friendController.getAllFriendsOfUser);
} else {
  app.get(
    "/friend_requests/:userId",
    validateCsrf,
    friendController.getFriendRequestByUser
  );
  app.post("/acceptFriend", validateCsrf, friendController.acceptFriend);
  // Remove friend
  app.post("/removeFriend", validateCsrf, friendController.removeFriend);
  // cancel friend request
  app.post(
    "/cancel_friend_request",
    validateCsrf,
    friendController.cancelFriendRequest
  );
  app.get(
    "/friend_requests_sent/:userId",
    validateCsrf,
    friendController.getFriendRequestSentByUser
  );
  // Get all friends for a user
  app.get(
    "/friends/:userId",
    validateCsrf,
    friendController.getAllFriendsOfUser
  );
}

// Vault Controller -----------------------------------------------------------------------------------------
/* Feature: Vault Passcode */
// Check: Vault Blob Exist/Non-Existent
app.get("/vault/exists", authenticateToken, vaultController.checkVaultExists);
// POST Endpoint: Save Vault Blob into DB
app.post("/vault/save", authenticateToken, vaultController.saveVaultToDb);
// Log vault failed attempts
app.post(
  "/vault/log-failed",
  authenticateToken,
  vaultController.logFailedVaultAttempts
);
// Clear vault failed attempts
app.post(
  "/vault/clear-failed",
  authenticateToken,
  vaultController.clearFailedVaultAttempts
);
// GET Endpoint: Obtain self-ECDSA public key to perform verification on presentation layer for sent messages
app.get(
  "/vault/self-public-key",
  authenticateToken,
  vaultController.obtainSelfPublicKey
);
// GET Endpoint: Retrieve stored JSON containing encrypted private keys ran via PBKDF2 + Base64 in DB
app.get("/vault/retrieveBlob", authenticateToken, vaultController.retrieveBlob);

// TOTP Controller -----------------------------------------------------------------------------------------
app.post("/totp/setup", authenticateSetupToken, totpController.totpSetup);
/* Obtain TOTP Status */
app.get("/totp/status", authenticateSetupToken, totpController.totpStatus);
/* TOTP Verification - First Time Setup */
app.post("/totp/verify", authenticateSetupToken, totpController.totpVerify);
/* Feature: TOTP Code Verification */
app.post("/totp/verify-login", authLimiter, totpController.totpVerifyLogin);

// User Controller -----------------------------------------------------------------------------------------
// GET Endpoint: Obtain target user's ECDH & ECDAS Public Keys
app.get("/user/:id/pubkeys", userController.getUserPublicKey);
/* Registration Form Functions */
// UX Endpoint: Check Username
app.get("/check_username", userController.checkUsername);
// UX Endpoint: Check Email
app.get("/check_email", userController.checkEmail);
// Get user info by user ID
app.get("/user/:id", validateCsrf, userController.getUserInfoById);
// Update display name
app.put(
  "/user/:id/display_name",
  validateCsrf,
  userController.updateDisplayName
);
// Update premium status
app.put(
  "/user/:id/is_premium",
  validateCsrf,
  userController.updatePremiumStatus
);
// Update profile image
app.put(
  "/user/:id/profile_image",
  validateCsrf,
  userController.updateProfileImage
);
app.post(
  "/user/change-password",
  authenticateToken,
  userController.changePassword
);
app.post("/user/check-password", userController.checkPassword);
// Get all users
app.get("/users", userController.getAllUsers);
// Get users with pagination (limit and offset)
app.get("/users/paginated", userController.getAllUsersWithPagination);
// Search users by username or display_name
app.get("/users/search", userController.searchUser);

if (process.env.NODE_ENV === "test") {
  // Ban a user
  app.put("/user/:id/ban", adminController.banUser);
  // Unban a user
  app.put("/user/:id/unban", adminController.unbanUser);
  // Check ban status
  app.get("/user/:id/ban-status", adminController.banStatus);
} else {
  // Ban a user
  app.put("/user/:id/ban", validateCsrf, adminController.banUser);
  // Unban a user
  app.put("/user/:id/unban", validateCsrf, adminController.unbanUser);
  // Check ban status
  app.get("/user/:id/ban-status", validateCsrf, adminController.banStatus);
}
// Delete user and associated data
app.delete("/user/:id", validateCsrf, adminController.deleteUser);

/* Feature: TOTP Setup */
// Helper to validate temporary setup token (used during TOTP setup flow)
function authenticateSetupToken(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader) {
    return res.status(401).json({ message: "Missing setup token." });
  }

  const token = authHeader.split(" ")[1]; // Expecting "Bearer <token>"

  jwt.verify(token, process.env.JWT_SETUP_SECRET, (err, decoded) => {
    if (err || decoded.purpose !== "totp_setup") {
      return res
        .status(403)
        .json({ message: "Invalid or expired setup token." });
    }

    req.user = decoded; // Attach decoded info to req for downstream access
    next();
  });
}

// more helper for cookie
function authenticateToken(req, res, next) {
  const token = req.cookies.access_token;
  if (!token) return res.sendStatus(401); // Unauthorized

  jwt.verify(token, process.env.JWT_ACCESSE_SECRET, (err, user) => {
    if (err) return res.sendStatus(403); // Invalid/expired token
    req.user = user; // Add the decoded payload to req.user
    next();
  });
}

// Archive logs older than 90 days to app_logs_archive
cron.schedule("0 0 * * *", () => {
  const archiveQuery = `
    INSERT INTO app_logs_archive (timestamp, level, message, user_id, ip_address, email)
    SELECT timestamp, level, message, user_id, ip_address, email
    FROM app_logs
    WHERE timestamp < NOW() - INTERVAL 90 DAY
  `;

  const deleteQuery = `
    DELETE FROM app_logs
    WHERE timestamp < NOW() - INTERVAL 90 DAY
  `;

  db.query(archiveQuery, (err, result) => {
    if (err) {
      console.error("❌ Failed to archive logs:", err);
    } else {
      console.log(`Archived ${result.affectedRows} log(s) to app_logs_archive`);

      db.query(deleteQuery, (err2, result2) => {
        if (err2) {
          console.error("❌ Failed to delete old logs after archive:", err2);
        } else {
          console.log(
            `Deleted ${result2.affectedRows} old log(s) from app_logs`
          );
        }
      });
    }
  });
});

//helper for csrf token
async function validateCsrf(req, res, next) {
  const csrfHeader = req.headers["x-csrf-token"];
  const refreshToken = req.cookies?.refresh_token;

  if (!csrfHeader || !refreshToken) {
    console.warn("Missing CSRF or refresh token");
    return res.status(403).json({ message: "Missing CSRF or auth token" });
  }

  try {
    const decoded = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET);
    const jti = decoded.jti;

    const storedToken = await redis.get(`csrf:${jti}`);

    if (!storedToken || storedToken !== csrfHeader) {
      console.warn("CSRF token mismatch");
      return res.status(403).json({ message: "Invalid CSRF token" });
    }

    next();
  } catch (err) {
    console.error("CSRF middleware error:", err);
    return res.status(403).json({ message: "CSRF validation failed" });
  }
}
