/* Dependencies */
require("dotenv").config();
const express = require("express");
nst http = require("http");
const mysql = require("mysql2");
cons    cors = require("cors");
cons    fs = require("fs");
const   path = require("path");
const {     Server } = require("socket.io");
const no        mailer = require("nodemailer");
const           wt = require("jsonwebtoken");
            const { pwnedPassword } = require("hibp");
nst cookieParser = require("cookie-parser");
const he    lmet = require("helmet");
const           peakeasy = require("speakeasy");
            const logger = require("./logger");
nst { v4: uuidv4 } = require("uuid");
            const redis = require("./redis");
nst cron = require("node-cron");
    
// Impor        controllers
const           hController = require("./controllers/authController");
cons         userController = require("./controllers/userController");
co      t chatController = require("./controllers/chatController");
const friendController = require("./controllers/friendController");
const vaultController = require("./controllers/vaultController");
const paymentController = require("./controllers/paymentController");
const adminController = require("./controllers/adminController");
const totpController = require("./controllers/totpController");



// Bcrypt Dependency + Configuration
const bcrypt = require("bcrypt");
const saltRounds = 10;

// Cloudflare Turnstile
const axios = require("axios");

/* Initialize App */
const app = express();
app.set("trust proxy", "loopback"); 
app.disable("x-powered-by");
const server = http.createServer(app);
const PORT = 5000;
const FRONTEND_BASE_URL =
  process.env.FRONTEND_ORIGIN || "http://localhost:3000";

const SECUREFLAG = process.env.SECURE;

// 1 Jul 25: WebSocket currently increased to 5MB max limit of CIPHERTEXT (blown up ~66% from base plaintext), this limit is required to not break WebSocket and DB Storage
const MAX_ALLOWED_CONTENT_LENGTH = 450000;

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

// Rate Limiter
const rateLimit = require("express-rate-limit");

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: { message: "Too many attempts, please try again later." },
  handler: (req, res, next, options) => {
    console.warn(`Rate limit exceeded for IP: ${req.ip}`);
    logger.warn(`Rate limit exceeded for IP: ${req.ip}`);
    res.status(options.statusCode).json(options.message);
  },
});

app.use(express.json({ limit: "10mb" }));

app.use(
  cors({
    origin: FRONTEND_BASE_URL,
    credentials: true,
  })
);

app.use(cookieParser());


// regis for token validation


// app.use((req, res, next) => {
//   // Skip logging for known noisy or unimportant routes
//   if (
//     req.originalUrl === "/health" ||
//     req.originalUrl.startsWith("/static") ||
//     req.originalUrl === "/favicon.ico"
//   ) {
//     return next();
//   }

//   logger.info({
//     message: "HTTP Request",
//     method: req.method,
//     url: req.originalUrl,
//     userAgent: req.headers["user-agent"],
//     ip: req.ip
//   });

//   next();
// });

/* Initialize Database Parameters */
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
    logger.error("Database connection failed", { error: err });
    return;
  }
  console.log("Connected to database.");
  // logger.info("Connected to database.");
});


// Stripe Component: need to install stripe package (npm install stripe)
const Stripe = require("stripe");
const stripe = Stripe(process.env.STRIPE_SECRET_KEY);
// const { Console, time } = require("console");
// const stripe = Stripe(
//   "sk_test_51RPyUA4KHyKmLPwyvjHGIDkx5b0d3SpUvJhZNyENtD9dgKcrZOkQOmLkprMFeVZZXOIRqbirZKpqUIdOZVBb8fUo00O97EdEib"
// ); // Replace with your real secret key

// Profile Picture Component: read dir file
const defaultProfilePic = fs.readFileSync("default_profile_pic.txt", "utf8");

// Global error handler for uncaught backend exceptions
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

// String Sanitization (Guard against XSS)
function sanitizeText(input) {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// WebSocket Portion
io.on("connection", (socket) => {
  console.log("User connected:", socket.id);
  // logger.info("User connected", { socketId: socket.id });

  socket.on("join_chat", (chatId) => {
    // logger.info("User joined chat", { socketId: socket.id, chatId });
    socket.join(`chat_${chatId}`);
  });

  socket.on("send_message", (data, callback) => {
    // logger.info("Message sent", {
    //   socketId: socket.id,
    //   chatId: data.chat_id,
    //   senderId: data.sender_id,
    // });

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
  });

  socket.on("disconnect", () => {
    console.log("User disconnected:", socket.id);
    // logger.info("User disconnected", { socketId: socket.id });
  });
});

app.get("/", (req, res) => {
  res.json({ message: "Welcome to the backend!" });
});

// Utility function to normalize IP addresses for development
// This is useful for local development where IPv6 localhost (::1) needs to be treated as 127.0.0.1
const normalizeIp = (ip) => {
  if (ip === "::1") return "127.0.0.1";
  return ip;
};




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
app.post("/resend-verification", authLimiter, authController.resendVerification);
// Token verifications ----------------------------------------------------------------------------------------
app.get("/verifytoken", authController.verifyToken);
// Helper: for cookie info
app.get("/me", authenticateToken, authController.me);




// Admin Controller -----------------------------------------------------------------------------------------
// logs that can be viewed at admin homepage
app.get("/admin/logs", adminController.adminLog);


// Payment Controller -----------------------------------------------------------------------------------------
// Stripe payment functions ---------------------------------------------------------------------------------
app.post("/create-checkout-session", authenticateToken, paymentController.createCheckoutSession);
// Update your verify-payment endpoint (around line 2147)
app.post("/verify-payment", authenticateToken, paymentController.verifyPayment);
// Add new purchased feature
app.post("/purchaseFeature", paymentController.purchaseFeature);


// Chat Controller -----------------------------------------------------------------------------------------
// To send message regardless of content type
app.post("/sendMessage", chatController.sendMessage);
// To get list of chats of user by user_id
app.get("/chats/:userId", chatController.getChatsByUserId );
// To get all messages of a chat by chat_id
app.get("/chatMessages/:chat_id", chatController.getMessagesByChatId);
// Create 1-1 chats
app.post("/chat/create", chatController.createChat);


// Friend Controller -----------------------------------------------------------------------------------------
// Send friend request
app.post("/friend_requests", friendController.sendFriendRequest );
// Get friend requests received by a user
app.get("/friend_requests/:userId", friendController.getFriendRequestByUser);
app.post("/acceptFriend" , friendController.acceptFriend);
// Remove friend
app.post("/removeFriend", friendController.removeFriend);
// cancel friend request
app.post("/cancel_friend_request", friendController.cancelFriendRequest);
app.get("/friend_requests_sent/:userId", friendController.getFriendRequestSentByUser);
// Get all friends for a user
app.get("/friends/:userId", friendController.getAllFriendsOfUser);


// Vault Controller -----------------------------------------------------------------------------------------
/* Feature: Vault Passcode */
// Check: Vault Blob Exist/Non-Existent
app.get("/vault/exists", authenticateToken, vaultController.checkVaultExists);
// POST Endpoint: Save Vault Blob into DB
app.post("/vault/save", authenticateToken, vaultController.saveVaultToDb);
// Log vault failed attempts 
app.post("/vault/log-failed", authenticateToken, vaultController.logFailedVaultAttempts);
// Clear vault failed attempts 
app.post("/vault/clear-failed", authenticateToken, vaultController.clearFailedVaultAttempts);
// GET Endpoint: Obtain self-ECDSA public key to perform verification on presentation layer for sent messages
app.get("/vault/self-public-key", authenticateToken, vaultController.obtainSelfPublicKey);
// GET Endpoint: Retrieve stored JSON containing encrypted private keys ran via PBKDF2 + Base64 in DB
app.get("/vault/retrieveBlob", authenticateToken, );



// Vault Controller -----------------------------------------------------------------------------------------
app.post("/totp/setup", authenticateSetupToken, totpController.totpSetup);
/* Obtain TOTP Status */
app.get("/totp/status", authenticateSetupToken, totpController.totpStatus);
/* TOTP Verification - First Time Setup */
app.post("/totp/verify", authLimiter, authenticateSetupToken, totpController.totpVerify);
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
app.get("/user/:id", userController.getUserInfoById);
// Update display name
app.put("/user/:id/display_name", userController.updateDisplayName);
// Update premium status
app.put("/user/:id/is_premium", userController.updatePremiumStatus);
// Update profile image
app.put("/user/:id/profile_image", userController.updateProfileImage);
app.post("/user/change-password", authenticateToken, userController.changePassword);
app.post("/user/check-password", userController.checkPassword);
// Get all users
app.get("/users", userController.getAllUsers);
// Get users with pagination (limit and offset)
app.get("/users/paginated", userController.getAllUsersWithPagination);
// Search users by username or display_name
app.get("/users/search", userController.searchUser);
// Ban a user
app.put("/user/:id/ban", userController.banUser);
// Unban a user
app.put("/user/:id/unban", userController.unbanUser);
// Check ban status
app.get("/user/:id/ban-status", userController.banStatus);
// Delete user and associated data
app.delete("/user/:id", userController.deleteUser);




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
    INSERT INTO app_logs_archive (timestamp, level, message, user_id, ip_address, email, socketId)
    SELECT timestamp, level, message, user_id, ip_address, email, socketId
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
      console.log(`✅ Archived ${result.affectedRows} log(s) to app_logs_archive`);

      db.query(deleteQuery, (err2, result2) => {
        if (err2) {
          console.error("❌ Failed to delete old logs after archive:", err2);
        } else {
          console.log(`🗑️ Deleted ${result2.affectedRows} old log(s) from app_logs`);
        }
      });
    }
  });
});
