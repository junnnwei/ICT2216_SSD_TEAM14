/* Dependencies */
require("dotenv").config();
const express = require("express");
const http = require("http");
const mysql = require("mysql2");
const cors = require("cors");
const fs = require("fs");
const path = require("path");
const { Server } = require("socket.io");
const nodemailer = require("nodemailer");
const jwt = require("jsonwebtoken");
const { pwnedPassword } = require("hibp");
const cookieParser = require("cookie-parser");
const helmet = require("helmet");
const speakeasy = require("speakeasy");
const logger = require("./logger");
const { v4: uuidv4 } = require("uuid");
const redis = require("./redis");
const cron = require("node-cron");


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

// Mail Server
const transporter = nodemailer.createTransport({
  host: process.env.MAILTRAP_HOST,
  port: parseInt(process.env.MAILTRAP_PORT), // convert string to number
  secure: true, // Connection is encrypted immediately
  auth: {
    user: process.env.MAILTRAP_USER,
    pass: process.env.MAILTRAP_PASS,
  },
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

// Chat functions -----------------------------------------------------------------------------------------
// To send message regardless of content type
app.post("/sendMessage", (req, res) => {
  let {
    chat_id,
    sender_id,
    content,
    content_type_id,
    timestamp,
    iv,
    signature,
  } = req.body;

  // Validate required fields
  if (
    !chat_id ||
    !sender_id ||
    !content ||
    !content_type_id ||
    !timestamp ||
    !iv ||
    !signature
  ) {
    return res.status(400).send({ error: "Missing message metadata fields." });
  }

  // console.log(content.length);

  // Validate: Ciphertext length (since it is E2EE, client only sends ciphertext, so we can only check ciphertext length)
  if (content.length > MAX_ALLOWED_CONTENT_LENGTH) {
    return res.status(400).send({ error: "Message is too long." });
  }

  // Sanitize text content if it's a text message (type 1)
  // Update (28-Jun-25): This is no longer required as it's storing encrypted text as opposed to plaintext
  // if (parseInt(content_type_id) === 1) {
  //   content = sanitizeText(content.trim());
  // }

  const query =
    "INSERT INTO message (chat_id, sender_id, content, content_type_id, sent_at, iv, signature) VALUES (?, ?, ?, ?, ?, ?, ?)";
  db.query(
    query,
    [chat_id, sender_id, content, content_type_id, timestamp, iv, signature],
    (err, result) => {
      if (err) return res.status(500).send(err);

      db.query("SELECT email FROM user WHERE id = ?", [user_id], (err2, result2) => {
        const email = result2?.[0]?.email || "unknown";

        logger.info("Feature purchased", {
          userId: user_id,
          email,
          featureId: feature_id,
          ip: req.ip,
        });

        res.send({ id: result.insertId });
      });
    }
  );
});

// To get list of chats of user by user_id
app.get("/chats/:userId", (req, res) => {
  const { userId } = req.params;
  const query = `
  SELECT 
    c.id AS chat_id,
    u_other.id AS user_id,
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
const lock_threshold = 5;
const lock_window = 5;
const lock_duration = 60;

// To login
app.post("/login", authLimiter, async (req, res) => {
  // If valid refresh_token exists, short-circuit login
  if (req.cookies.refresh_token) {
    try {
      const decoded = jwt.verify(
        req.cookies.refresh_token,
        process.env.JWT_REFRESH_SECRET
      );

      // Optional: Query DB to check if user is banned or unverified
      db.query(
        "SELECT is_banned, is_verified FROM user WHERE id = ?",
        [decoded.id],
        (err, results) => {
          if (err || results.length === 0) {
            return res.status(403).json({ message: "Unauthorized access." });
          }

          const user = results[0];
          if (user.is_banned || !user.is_verified) {
            return res.status(403).json({ message: "Account not permitted." });
          }

          return res.status(200).json({ alreadyAuthenticated: true });
        }
      );
      return; // prevent further login processing
    } catch (err) {
      logger.warn("Invalid or expired refresh token during login", {
        ip: req.ip,
        error: err.message,
      });
      // fall through to continue full login flow
    }
  }

  const { email, password, turnstileToken } = req.body;

  // Skip CloudFlare Turnstile Check for Test Environment
  if (process.env.NODE_ENV === 'test') {
    // Skip test environment
  }

  else {
    // Cloudflare Turnstile Check
    if (!turnstileToken) {
      logger.warn("Login attempt missing CAPTCHA", { ip: req.ip, email });
      return res.status(400).json({ message: "Missing CAPTCHA token." });
    }

    try {
      const captchaResponse = await axios.post(
        "https://challenges.cloudflare.com/turnstile/v0/siteverify",
        new URLSearchParams({
          secret: process.env.TURNSTILE_SECRET_KEY,
          response: turnstileToken,
          remoteip: req.ip,
        })
      );

      if (!captchaResponse.data.success) {
          logger.warn("CAPTCHA verification failed", { ip: req.ip, email });
          return res.status(403).json({ message: "CAPTCHA verification failed." });
        }
      } catch (err) {
        console.error("CAPTCHA verification error:", err.message);
        logger.error("CAPTCHA verification error", {
          error: err.message,
          stack: err.stack,
          ip: req.ip,
          email, 
        });
        return res
          .status(500)
          .json({ message: "Internal error during CAPTCHA verification." });
    }
  }

  // After CAPTCHA Verification
  const query = "SELECT * FROM user WHERE email = ?";
  db.query(query, [email], async (err, results) => {
    if (err) return res.status(500).json({ message: "Server error." });

    // Error messages
    if (results.length === 0) {
      //invalid emails are still logged for obscurity for security purpose
      await logFailedAttempts(email, req.ip);
      logger.warn("Login failed: Invalid credentials", { ip: req.ip, email });
      return res.status(401).json({ message: "Invalid credentials." });
    }

    const user = results[0];
    const expiry = new Date(user.lockout_expiry);
    const minutesLeft = Math.ceil((expiry - new Date()) / 60000);

    if (user.lockout_expiry && new Date(user.lockout_expiry) > new Date()) {
      const durationText =
        minutesLeft >= 60
          ? `${Math.floor(minutesLeft / 60)} hour(s)`
          : `${minutesLeft} minute(s)`;
          logger.warn("Login blocked: account currently locked", {
            email,
            ip: req.ip,
            expiresAt: user.lockout_expiry,
          });
      return res.status(403).json({
      message: `Account locked. Please try again in ${durationText} (at ${expiry.toLocaleTimeString([],{ hour: "2-digit", minute: "2-digit" }
        )}).`,
      });
    }

    // Password checking against salted Bcrypt hash value
    bcrypt.compare(password, user.password, async (err, result) => {
      if (err || !result) {
        logFailedAttempts(email, req.ip);
        const recent_locked = await accountlock_condition(email, user.id);

        if (recent_locked) {
          const lockQuery = "SELECT lockout_expiry FROM user WHERE email = ?";

          db.query(lockQuery, [email], (lockErr, lockResults) => {
            if (lockErr || lockResults.length === 0) {
              return res
                .status(500)
                .json({
                  message: "Account locked, but unable to retrieve expiry.",
                });
            }

            const updatedExpiry = new Date(lockResults[0].lockout_expiry);
            const updatedMinutesLeft = Math.ceil(
              (updatedExpiry - new Date()) / 60000
            );

            const durationText =
              updatedMinutesLeft >= 60
                ? `${Math.floor(updatedMinutesLeft / 60)} hour(s)`
                : `${updatedMinutesLeft} minute(s)`;

            logger.warn("Login failed: Account has been locked", {
              ip: req.ip,
              email,
            });
            return res.status(403).json({
              message: `Account locked. Please try again in ${durationText} (at ${updatedExpiry.toLocaleTimeString([],{ hour: "2-digit", minute: "2-digit" })}).`,
            });
          });
          return;
        }

        logger.warn("Login failed: Invalid credentials", { ip: req.ip, email });
        return res.status(401).json({ message: "Invalid credentials" });
      }

      //if successful, remove old attempts
      clearFailedAttempts(email);

      // Banned user check
      if (user.is_banned) {
        logger.warn("Login failed: Banned account", { ip: req.ip, email });
        return res
          .status(403)
          .json({ message: "This account has been banned." });
      }

      // Check email verification
      if (!user.is_verified) {
        logger.warn("Login failed: Email not verified", { ip: req.ip, email });
        return res
          .status(403)
          .json({ message: "Please verify your email before logging in." });
      }

      // Only issue JWT if TOTP is enabled
      if (!user.totp_enabled) {
        logger.info("Login: Credentials valid, prompting user to set up TOTP", {
          ip: req.ip,
          userId: user.id,
          email,
        });

        const setupToken = jwt.sign(
          {
            id: user.id,
            email: user.email,
            purpose: "totp_setup",
          },
          process.env.JWT_SETUP_SECRET,
          { expiresIn: "5m" }
        );

        return res.status(200).json({
          requireTotpSetup: true,
          setupToken,
          userId: user.id,
        });
      }

      // If TOTP is enabled, DO NOT issue final tokens yet
      if (user.totp_enabled) {
        logger.info("Login: Credentials valid, prompting user for TOTP code", {
          ip: req.ip,
          userId: user.id,
          email,
        });

        const totpToken = jwt.sign(
          {
            id: user.id,
            email: user.email,
            purpose: "totp_login",
            rememberMe: req.body.rememberMe,
          },
          process.env.JWT_SETUP_SECRET,
          { expiresIn: "5m" }
        );

        return res.status(200).json({
          totpRequired: true,
          totpToken,
          userId: user.id,
        });
      }
    });
  });
});

// Log login failed attempts
function logFailedAttempts(email, ip) {
  if (process.env.NODE_ENV === 'test') {
    // Ignore test environment
    return Promise.resolve();
  }

  return new Promise((resolve, reject) => {
    const query = "INSERT INTO login_attempts (email, ip) VALUES (?, ?)";
    db.query(query, [email, ip], (err) => {
      if (err) {
        console.error("[LOG ERROR] Failed to record attempt:", err);
      } else {
        console.log(`[LOGGED FAIL] ${email} from IP ${ip}`);
      }
    });
  });
}

// Clear login failed attempts
function clearFailedAttempts(email) {
  const query = "DELETE FROM login_attempts WHERE email = ?";
  db.query(query, [email], (err) => {
    if (err) {
      console.error(`[CLEAR ERROR] Could not clear attempts for ${email}`, err);
    } else {
      console.log(`[CLEARED] Reset failed login attempts for ${email}`);
    }
  });
}

function accountlock_condition(email, uid = null, ip = null) {
  return new Promise((resolve, reject) => {
    const timeframeMinutes = lock_window;
    const since = new Date(Date.now() - timeframeMinutes * 60 * 1000);
    console.log(`[Timeframe Start] Checking attempts since: ${since}`);

    const query = `
      SELECT COUNT(*) AS failedCount 
      FROM login_attempts 
      WHERE email = ? AND attempt_time > (NOW() - INTERVAL ? MINUTE)
    `;

    db.query(query, [email, timeframeMinutes], (err, results) => {
      if (err) return reject(err);
      console.log(
        `[Login Lock Check] Email: ${email}, Count: ${results[0].failedCount}`
      );

      if (results[0].failedCount >= lock_threshold && uid) {
        const lockout_expiry = new Date(Date.now() + lock_duration * 60 * 1000);

        db.query(
          "UPDATE user SET lockout_expiry = ? WHERE id = ?",
          [lockout_expiry, uid],
          (err2) => {
            if (err2) return reject(err2);
            console.log(
              `[Login LOCK TRIGGERED] Locking ${email} for  ${lock_duration} minute(s)`);
            logger.warn("Account has been locked due to multiple failed attempts", {
              email,
              userId: uid,
              ip,
            });
            resolve(true);
          }
        );
      } else {
        resolve(false);
      }
    });
  });
}


app.post("/refresh-token", async (req, res) => {
  const refreshToken = req.cookies.refresh_token;
  const userIP = req.ip || req.headers["x-forwarded-for"] || req.connection.remoteAddress;

  // For deployment, use req.headers["x-forwarded-for"] or req.connection.remoteAddress
  // Normalize IPv6 localhost to IPv4 for development
  const userIp = normalizeIp(req.ip);
  console.log("Refresh token called");
  if (!refreshToken) {
    console.warn("No refresh token cookie");
    return res.sendStatus(401);
  }

  jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET, async (err, decoded) => {
    if (err || !decoded.jti) {
      console.warn("JWT invalid or expired:", err?.message);
      return res.sendStatus(403); // Invalid or malformed token
    }

    if (decoded.ip !== userIp) {
      console.warn(`IP mismatch: expected ${decoded.ip}, got ${userIp}`);
      return res.status(403).json({ message: "Invalid session or IP mismatch." });
    }
    console.log("JWT decoded:", decoded);
    const oldJti = decoded.jti;
    const userId = decoded.id;

    try {
      // Step 1: Check old token validity in Redis
      const storedValue = await redis.get(`refresh:${oldJti}`);
      if (!storedValue) {
        console.warn("No matching JTI in Redis for:", oldJti);
        return res.sendStatus(403);
      }

      const { userId: storedUserId, rememberMe } = JSON.parse(storedValue);
      console.log("Redis returned:", storedUserId, "RememberMe:", rememberMe);
      if (parseInt(storedUserId) !== userId) {
        console.warn("Redis userId mismatch");
        return res.sendStatus(403);
      }

      // Step 2: Invalidate old token
      await redis.del(`refresh:${oldJti}`);

      // Step 3: Generate new refresh token
      const newJti = uuidv4();
      const newRefreshTokenExpirySeconds = rememberMe ? 7 * 24 * 60 * 60 : 60 * 60; // 7 days or 1 hour

      const newRefreshToken = jwt.sign(
        {
          id: decoded.id,
          email: decoded.email,
          role: decoded.role,
          isPremium: decoded.isPremium,
          jti: newJti,
          rememberMe, // Optional but helpful
          ip: userIp,
        },
        process.env.JWT_REFRESH_SECRET,
        { expiresIn: newRefreshTokenExpirySeconds },
      );

      // Step 4: Store new refresh token with metadata
      await redis.set(
        `refresh:${newJti}`,
        JSON.stringify({ userId, rememberMe }),
        { EX: newRefreshTokenExpirySeconds }
      );

      // Step 5: Generate new access token
      const newAccessToken = jwt.sign(
        {
          id: decoded.id,
          email: decoded.email,
          role: decoded.role,
          isPremium: decoded.isPremium,
        },
        process.env.JWT_ACCESSE_SECRET,
        { expiresIn: "1m" } // 1 minute access token
      );

      // Step 6: Set new cookies
      res.cookie("access_token", newAccessToken, {
        httpOnly: true,
        secure: SECUREFLAG,
        sameSite: "Strict",
        maxAge: 60 * 1000,
      });

      const cookieOptions = {
        httpOnly: true,
        secure: SECUREFLAG,
        sameSite: "Strict",
        path: "/",
      };

      if (rememberMe) {
        cookieOptions.maxAge = newRefreshTokenExpirySeconds * 1000;
      }

      res.cookie("refresh_token", newRefreshToken, cookieOptions);

      res.json({ message: "Access token refreshed" });
      console.log("Access token refreshed & cookies updated");

    } catch (error) {
      console.error("Error during refresh-token:", error);
      res.sendStatus(500);
    }
  });
});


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

app.post("/totp/setup", authenticateSetupToken, (req, res) => {
  const userId = req.user.id;

  const secret = speakeasy.generateSecret({
    length: 20,
    name: `SIT&Chat (${req.user.email})`,
    issuer: "SIT&Chat",
  });

  db.query(
    "UPDATE user SET totp_secret = ? WHERE id = ?",
    [secret.base32, userId],
    (err) => {
      if (err)
        return res.status(500).json({ message: "Failed to save TOTP secret" });

      res.json({ otpauth_url: secret.otpauth_url }); // Send to frontend for QR
    }
  );
});

/* Obtain TOTP Status */
app.get("/totp/status", authenticateSetupToken, (req, res) => {
  const userId = req.user?.id;
  if (!userId) return res.status(401).json({ message: "Not authenticated" });

  db.query(
    "SELECT totp_enabled FROM user WHERE id = ?",
    [userId],
    (err, results) => {
      if (err) return res.status(500).json({ message: "Database error" });
      if (results.length === 0)
        return res.status(404).json({ message: "User not found" });
      res.json({ totp_enabled: !!results[0].totp_enabled });
    }
  );
});

/* TOTP Verification - First Time Setup */
app.post("/totp/verify", authenticateSetupToken, (req, res) => {
  
  const { token } = req.body;
  const userId = req.user.id;

  if (!/^\d{6}$/.test(token)) {
    return res
      .status(400)
      .json({ message: "Invalid TOTP format. Must be a 6-digit number." });
  }

  db.query(
    "SELECT totp_secret FROM user WHERE id = ?",
    [userId],
    (err, results) => {
      if (err || results.length === 0) {
        return res
          .status(500)
          .json({ message: "Failed to retrieve TOTP secret" });
      }

      const secret = results[0].totp_secret;

      const isValid = speakeasy.totp.verify({
        secret,
        encoding: "base32",
        token,
        window: 1, // allow slight time skew
      });

      if (!isValid) {
        return res.status(401).json({ message: "Invalid TOTP token" });
      }

      db.query(
        "UPDATE user SET totp_enabled = 1 WHERE id = ?",
        [userId],
        (err) => {
          if (err) {
            return res.status(500).json({ message: "Failed to enable TOTP" });
          }

          return res.json({ message: "TOTP verified and enabled" });
        }
      );
    }
  );
});

  const totp_lock_threshold = 3;
  const totp_lock_window = 5;
  const totp_lock_duration = 60;

/* Feature: TOTP Code Verification */
app.post("/totp/verify-login", authLimiter, (req, res) => {
  const authHeader = req.headers.authorization;
  const token = authHeader && authHeader.split(" ")[1];
  const userToken = req.body.token;

  const userIP = req.ip; // for deployment req.headers["x-forwarded-for"] || req.connection.remoteAddress;
  const userIp = normalizeIp(userIP);


  if (!token || !userToken) {
    return res.status(400).json({ message: "Missing TOTP token." });
  }

  if (!/^\d{6}$/.test(userToken)) {
    return res.status(400).json({ message: "Invalid TOTP format. Must be a 6-digit number." });
  }

  jwt.verify(token, process.env.JWT_SETUP_SECRET, (err, decoded) => {
    if (err || decoded.purpose !== "totp_login") {
      return res.status(403).json({ message: "Invalid or expired TOTP login token." });
    }
    console.log("JWT verified"); 

    const userId = decoded.id;

    // verify user is locked out from TOTP 
    db.query(
      "SELECT totp_lockout_expiry FROM user WHERE id = ?",
      [userId],
      async (lockErr, lockResults) => {
        if (lockErr || lockResults.length === 0) {
          return res.status(500).json({ message: "User lookup failed." });
        }

        const totplockExpiry = lockResults[0].totp_lockout_expiry;

        if (totplockExpiry && new Date(totplockExpiry) > new Date()) {
          const totpminutesLeft = Math.ceil((new Date(totplockExpiry) - new Date()) / 60000);
          const totpdurationText = totpminutesLeft >= 60
            ? `${Math.floor(totpminutesLeft / 60)} hour(s)`
            : `${totpminutesLeft} minute(s)`;
          return res.status(403).json({
              message: `Account locked. Too many TOTP failures. Try again in ${totpdurationText} (at ${new Date(totplockExpiry).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}).`,
          });
        }

    db.query(
      "SELECT totp_secret, user_role_id, is_premium, is_banned FROM user WHERE id = ?",
      [userId],
      async (err, results) => {
        if (err || results.length === 0) {
          return res.status(500).json({ message: "User lookup failed." });
        }

        const user = results[0];
        const secret = user.totp_secret;

        const isValid = speakeasy.totp.verify({
          secret,
          encoding: "base32",
          token: userToken,
          window: 1,
        });
        console.log("Verifying TOTP code for user ID:", userId);
        if (!isValid) {

          // Log totp failed attempts
          logTotpFailedAttempt(userId, userIp);

          // lock the account
          try {
            const locked = await totpAccountLockCondition(userId);
            if (locked) {
              //invalid existing tokens from prior session if any
              res.clearCookie("access_token");
              res.clearCookie("refresh_token");

              return res.status(403).json({
                message: `Too many failed TOTP attempts. Account temporarily locked.`,
              });
            }

          } catch (lockCheckErr) {
            console.error("[TOTP Lock Check Error]", lockCheckErr);
            return res.status(500).json({ message: "Server error." });
          }

          return res.status(401).json({ message: "Invalid TOTP code." });
         }
        
          clearTotpFailedAttempts(userId);
          console.log("TOTP code verified successfully");
  
          try {
              // Create tokens
              const accessToken = jwt.sign(
                {
                  id: userId,
                  email: decoded.email,
                  role: user.user_role_id,
                  isPremium: user.is_premium,
                  isBanned: user.is_banned,
                },
                process.env.JWT_ACCESSE_SECRET,
                { expiresIn: "1m" }
              );

              const rememberMe = decoded.rememberMe;
              const jti = uuidv4();
              const refreshTokenExpirySeconds = rememberMe ? 7 * 24 * 60 * 60 : 60 * 60; // 7 days or 1 hour

              const refreshToken = jwt.sign(
                {
                  id: userId,
                  email: decoded.email,
                  role: user.user_role_id,
                  isPremium: user.is_premium,
                  isBanned: user.is_banned,
                  jti,
                  rememberMe,
                  ip: userIp,
                },
                process.env.JWT_REFRESH_SECRET,
                { expiresIn: refreshTokenExpirySeconds }
              );
              // Store refresh token in Redis
              await redis.set(`refresh:${jti}`, JSON.stringify({ userId, rememberMe, userIp }), { EX: refreshTokenExpirySeconds });
              console.log("Refresh token stored in Redis with JTI:", jti);
              console.log("User IP:", userIp);
              logger.info(
                user.user_role_id === 1
                  ? "Admin logged in successfully"
                  : "User logged in successfully",
                {
                  userId,
                  email: decoded.email,
                  ip: userIp,
                }
              );

              // Set cookies
              res.cookie("access_token", accessToken, {
                httpOnly: true,
                secure: SECUREFLAG,
                sameSite: "Strict",
                maxAge: 60 * 1000,
              });

              const cookieOptions = {
                httpOnly: true,
                secure: SECUREFLAG,
                sameSite: "Strict",
                path: "/",
              };

              if (rememberMe) {
                cookieOptions.maxAge = refreshTokenExpirySeconds * 1000;
              }

              res.cookie("refresh_token", refreshToken, cookieOptions);

              // Final response
              res.json({
                id: userId,
                isPremium: user.is_premium,
                role: user.user_role_id,
                message: "2FA login successful",
              });
              console.log("Cookies set, sending response");

              } catch (err) {
                console.error("Redis or token error:", err);
                res.status(500).json({ message: "Server error during login." });
              }
          }
        );
      }
    );
  });
});

// Log failed TOTP attempts
function logTotpFailedAttempt(userId, ip) {
  const query = "INSERT INTO totp_attempts (user_id, ip) VALUES (?, ?)";
  db.query(query, [userId, ip], (err) => {
    if (err) console.error("[TOTP LOG ERROR] Failed to record attempt:", err);
    else console.log(`[TOTP LOGGED FAIL] UserID ${userId} from IP ${ip}`);
  });
}

// Clear failed TOTP attempts after success
function clearTotpFailedAttempts(userId) {
  const query = "DELETE FROM totp_attempts WHERE user_id = ?";
  db.query(query, [userId], (err) => {
    if (err) console.error(`[TOTP CLEAR ERROR] Could not clear attempts for user ${userId}`, err);
    else console.log(`[TOTP CLEARED] Reset failed totp attempts for user ${userId}`);
  });
}

// Verify if TOTP lock is necessary
function totpAccountLockCondition(userId) {
  return new Promise((resolve, reject) => {
    const timeframeMinutes = totp_lock_window;
    const since = new Date(Date.now() - timeframeMinutes * 60 * 1000);
    console.log(`[TOTP Lock Check] Checking attempts since: ${since}`);

    const query = `
      SELECT COUNT(*) AS failedCount
      FROM totp_attempts
      WHERE user_id = ? AND attempt_time > (NOW() - INTERVAL ? MINUTE)
    `;

    db.query(query, [userId, timeframeMinutes], (err, results) => {
      if (err) return reject(err);
      console.log(`[TOTP Lock Check] UserID: ${userId}, Count: ${results[0].failedCount}`);

      if (results[0].failedCount >= totp_lock_threshold) {
        const lockout_expiry = new Date(Date.now() + totp_lock_duration * 60 * 1000);
        db.query(
          "UPDATE user SET totp_lockout_expiry = ? WHERE id = ?",
          [lockout_expiry, userId],
          (err2) => {
            if (err2) return reject(err2);
            console.log(`[TOTP LOCK TRIGGERED] Locking user ID ${userId} for ${totp_lock_duration} minutes`);
            resolve(true);
          }
        );
      } else {
        resolve(false);
      }
    });
  });
}

/* Feature: Vault Passcode */

// Check: Vault Blob Exist/Non-Existent
app.get("/vault/exists", authenticateToken, (req, res) => {
  if (!req.user) {
    console.error("req.user missing!");
    return res.status(401).json({ message: "Unauthorized" });
  }

  try {
    const userId = req.user.id;

    db.query(
      "SELECT vault_blob FROM user WHERE id = ?",
      [userId],
      (err, results) => {
        if (err) {
          return res.status(500).json({ message: "Internal server error" });
        }

        const exists = results.length > 0 && results[0].vault_blob !== null;

        res.json({ exists });
      }
    );
  } catch (error) {
    console.error("Error checking vault existence:", error);
    res.status(500).json({ message: "Internal server error" });
  }
});

// POST Endpoint: Save Vault Blob into DB
app.post("/vault/save", authenticateToken, (req, res) => {
  try {
    const userId = req.user.id;
    const { ciphertext, iv, salt, kdf, version, ecdh_public, ecdsa_public } =
      req.body;

    // Helper: Validate Base64 string
    const isBase64 = (str) =>
      typeof str === "string" && /^[A-Za-z0-9+/=]+$/.test(str);

    const vaultBlob = JSON.stringify({ ciphertext, salt, iv, kdf, version });

    // Validation: Incoming Blob Value
    const isValidVaultBlob = () =>
      isBase64(ciphertext) &&
      isBase64(salt) &&
      isBase64(iv) &&
      typeof kdf === "object" &&
      kdf.algo === "PBKDF2" &&
      typeof kdf.iterations === "number" &&
      version === 1;

    if (!isValidVaultBlob()) {
      db.query("SELECT email FROM user WHERE id = ?", [userId], (err, result) => {
        const userEmail = result?.[0]?.email || "unknown";

        logger.warn("Invalid or malformed vault blob", {
          userId,
          email: userEmail,
          ip: req.ip,
        });

        return res
          .status(400)
          .json({ message: "Invalid or malformed vault blob." });
      });
      return;
    }

    // Save vault blob as JSON
    db.query(
      "UPDATE user SET vault_blob = ?, ecdh_public = ?, ecdsa_public = ? WHERE id = ?",
      [vaultBlob, ecdh_public, ecdsa_public, userId],
      (err, result) => {
        if (err) {
          return res.status(500).json({ message: "Internal server error." });
        }
         // Get user email for logging
        db.query("SELECT email FROM user WHERE id = ?", [userId], (err2, result2) => {
          const userEmail = result2?.[0]?.email || "unknown";

          logger.info("Vault saved", {
            userId,
            email: userEmail,
            ip: req.ip,
          });

          res.json({ message: "Vault saved successfully." });

        });
      }
    );
  } catch (error) {
    console.error("Error saving vault:", error);
    res.status(500).json({ message: "Internal server error." });
  }
});

const vault_lock_threshold = 3;
const vault_lock_window = 5;
const vault_lock_duration = 60; 

// GET Endpoint: Retrieve stored JSON containing encrypted private keys ran via PBKDF2 + Base64 in DB
app.get("/vault/retrieveBlob", authenticateToken, (req, res) => {
  if (!req.user) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  const userId = req.user.id;
  const queryUser = "SELECT vault_lockout_expiry, vault_blob FROM user WHERE id = ?";
  
  db.query(queryUser, [userId], async (err, results) => {
    if (err || results.length === 0) {
      return res.status(500).json({ message: "User lookup failed." });
    }

    const lockoutExpiry = results[0].vault_lockout_expiry;

    if (lockoutExpiry && new Date(lockoutExpiry) > new Date()) {
      const minutesLeft = Math.ceil((new Date(lockoutExpiry) - new Date()) / 60000);
      const durationText =
        minutesLeft >= 60
          ? `${Math.floor(minutesLeft / 60)} hour(s)`
          : `${minutesLeft} minute(s)`;
      return res.status(403).json({
        message: `Vault access locked. Try again in ${durationText} (at ${new Date(lockoutExpiry).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}).`,
      });
    }

  // db.query(
  //   "SELECT vault_blob FROM user WHERE id = ? LIMIT 1",
  //   [userId],
  //   (err, results) => {
  //     if (err) {
  //       console.error("DB error during vault blob fetch:", err);
  //       return res.status(500).json({ message: "Internal server error" });
  //     }

  //     if (results.length === 0) {
  //       return res.status(404).json({ message: "Vault not found" });
  //     }

      try {
        const blob = results[0].vault_blob;
        // logger.info("Vault blob retrieved", { userId, ip: req.ip });
        // console.log(blob);
        return res.json(blob); // Send full blob (ciphertext, salt, iv, kdf, version)
      } catch (parseError) {
        return res
          .status(500)
          .json({ message: "Malformed vault blob in database." });
      }
    }
  );
});
// });

// Log vault failed attempts 
app.post("/vault/log-failed", authenticateToken, async (req, res) => {
  const userId = req.user.id;
  const ip = req.ip;

  logVaultAttempt(userId, ip);

  try {
    const isLocked = await vaultLockCondition(userId);
    if (isLocked) {
      res.clearCookie("refresh_token");
      res.clearCookie("access_token");

      db.query(
        "SELECT vault_lockout_expiry FROM user WHERE id = ?",
        [userId],
        (err, results) => {
          if (err || results.length === 0) {
              return res.status(403).json({
              message: "Vault access locked due to multiple failed attempts.",
            });
          }

          const lockoutExpiry = results[0].vault_lockout_expiry;
          const minutesLeft = Math.ceil((new Date(lockoutExpiry) - new Date()) / 60000);
          const durationText =
            minutesLeft >= 60
              ? `${Math.floor(minutesLeft / 60)} hour(s)`
              : `${minutesLeft} minute(s)`;

          return res.status(403).json({
            message: `Vault access locked due to multiple failed attempts. Try again in ${durationText} (at ${new Date(lockoutExpiry).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}).`,
          });
        }
      );
      return;
    }

    return res.status(200).json({ message: "Attempt logged." });
  } catch (err) {
        console.error("[VAULT LOGGING ERROR]", err);
    return res.status(500).json({ message: "Error logging failed attempt." });
  }
});

// Clear vault failed attempts 
app.post("/vault/clear-failed", authenticateToken, (req, res) => {
  const userId = req.user.id;
  const clearAttempts = "DELETE FROM vault_attempts WHERE user_id = ?";
  const resetLockout = "UPDATE user SET vault_lockout_expiry = NULL WHERE id = ?";
    
    db.query(clearAttempts, [userId], (err1) => {
      if (err1) {
        console.error("[VAULT CLEAR ERROR]", err1);
        return res.status(500).json({ message: "Failed to clear attempts." });
      }

    db.query(resetLockout, [userId], (err2) => {
      if (err2) {
        console.error("[VAULT UNLOCK ERROR]", err2);
        return res.status(500).json({ message: "Failed to reset lockout." });
      }

      console.log(`[VAULT CLEARED] Reset vault failed attempts for user ID ${userId}`);
      return res.status(200).json({ message: "Vault unlocked successfully." });
    });
  });
});

function logVaultAttempt(userId, ip) {
  db.query(
    "INSERT INTO vault_attempts (user_id, ip) VALUES (?, ?)",
    [userId, ip],
    (err) => {
      if (err) {
        console.error("[VAULT LOG ERROR]", err);

      } else {
        console.log(`[VAULT FAIL LOGGED] UserID ${userId} from IP ${ip}`);
      }
    }
  );
}

function vaultLockCondition(userId) {
  return new Promise((resolve, reject) => {
    const timeframeMinutes = vault_lock_window; 
    console.log(`[Vault Lock Check] Checking attempts in last ${timeframeMinutes} minutes for userId ${userId}`);

    const query = `
      SELECT COUNT(*) AS failedCount
      FROM vault_attempts
      WHERE user_id = ? AND attempt_time > (NOW() - INTERVAL ? MINUTE)
    `;

    db.query(query, [userId, timeframeMinutes], (err, results) => {
      if (err) return reject(err);

      const failedCount = results[0].failedCount;
      console.log(`[VAULT CHECK] Failed attempts: ${failedCount}`);

      if (failedCount >= vault_lock_threshold) {
        const vault_lockout_expiry = new Date(Date.now() + vault_lock_duration * 60 * 1000);

        db.query(
          "UPDATE user SET vault_lockout_expiry = ? WHERE id = ?",
          [vault_lockout_expiry, userId],
          (err2) => {
            if (err2) return reject(err2);
            console.log(`[Vault LOCKED] UserId ${userId} locked until ${vault_lockout_expiry}`);
            resolve(true);
          }
        );
      } else {
        resolve(false);
      }
    });
  });
}

// GET Endpoint: Obtain self-ECDSA public key to perform verification on presentation layer for sent messages
app.get("/vault/self-public-key", authenticateToken, (req, res) => {
  const userId = req.user.id;

  db.query(
    "SELECT ecdsa_public FROM user WHERE id = ?",
    [userId],
    (err, results) => {
      if (err) {
        console.error("DB error fetching self-public-key:", err);
        return res
          .status(500)
          .json({ error: "Database error fetching public key" });
      }

      if (results.length === 0 || !results[0].ecdsa_public) {
        return res
          .status(404)
          .json({ error: "Missing ECDSA public key for current user" });
      }

      res.json({ ecdsaPublicKeyBase64: results[0].ecdsa_public });
    }
  );
});

// GET Endpoint: Obtain target user's ECDH & ECDAS Public Keys
app.get("/user/:id/pubkeys", (req, res) => {
  const userId = req.params.id;

  db.query(
    `SELECT ecdh_public, ecdsa_public FROM user WHERE id = ?`,
    [userId],
    (err, results) => {
      if (err) {
        console.error("Error fetching public keys:", err);
        return res.status(500).json({ error: "Internal server error" });
      }

      if (results.length === 0) {
        return res.status(404).json({ error: "User not found" });
      }

      const user = results[0];

      res.json({
        ecdh: user.ecdh_public,
        ecdsa: user.ecdsa_public,
      });
    }
  );
});

// Helper: for cookie info
app.get("/me", authenticateToken, (req, res) => {
  res.json(req.user); // or enrich with DB data if needed
});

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

// Forgot password functions -----------------------------------------------------------------------------------------
app.post("/forgotpassword", authLimiter, (req, res) => {
  const { email } = req.body;
  if (!email) return res.status(400).json({ message: "Missing email." });

  // Email format validation
  const domainRegex = /@sit\.singaporetech\.edu\.sg$/;
  if (!domainRegex.test(email)) {
    console.log("Invalid domain format:", email);
    logger.info("Registration attempt failed: invalid SIT email format", {
      email,
      ip: req.ip,
    });

    return res
      .status(400)
      .json({ message: "Please enter a SIT email address." });
  }

  const query = "SELECT id FROM user WHERE email = ?";
  db.query(query, [email], (err, results) => {
    if (err) return res.status(500).json({ message: "Server error." });

    if (results.length > 0) {
      const userId = results[0].id;
      console.log(
        "Email found in DB, reset email has been sent. : ${email} (User ID: ${userId})"
      );
      logger.info(
        "Password reset requested: email found in DB, reset email sent",
        {
          email,
          userId,
          ip: req.ip,
        }
      );

      const resetToken = jwt.sign({ userId }, process.env.JWT_SECRET, {
        expiresIn: "15m",
      });
      const expiresAt = new Date(Date.now() + 15 * 60 * 1000); // 15 minutes from now

      // Insert token into reset_tokens table
      const insertTokenQuery = `
      INSERT INTO reset_tokens (user_id, token, used, expires_at)
      VALUES (?, ?, 0, ?)`;
      db.query(insertTokenQuery, [userId, resetToken, expiresAt], (err) => {
        if (err) {
          console.error("Failed to save reset token:", err);
          logger.error("Failed to save reset token", {
            error: err,
            userId,
            email,
            ip: req.ip,
          });
          return res.status(500).json({ message: "Server received error." });
        }

        const resetLink = `${FRONTEND_BASE_URL}/resetpassword?token=${resetToken}`;

        const mailOptions = {
          from: '"SIT&Chat Support" <no-reply@sitandchat.com>',
          to: email,
          subject: "Password Reset Request",
          html: `<p>We received a request to reset your password for your account.</p>
               <p>Click the link <a href="${resetLink}">here</a> to reset your password.</p>
               <p>The link will expiry in 15 minutes. </p>
               <p>If you did not make the request, you can safely ignore this email. </p>`,
        };

        transporter.sendMail(mailOptions, (error, info) => {
          if (error) {
            console.error("Error sending email:", error);
            logger.error("Error sending password reset email", {
              error,
              to: email,
              ip: req.ip,
            });
            return res
              .status(500)
              .json({ message: "Failed to send reset email." });
          }
          console.log("Reset email sent successfully:", info.response);
          logger.info("Reset email sent successfully", {
            to: email,
            response: info.response,
            ip: req.ip,
          });

          res.json({
            // userId,
            message:
              "If the email exists in our system, please check your email to reset the password.",
          });
        });
      });
    } else {
      console.log(`Email not found in DB: ${email}`);
      logger.info("Password reset requested: email not found in DB", {
        email,
        ip: req.ip,
      });
      res.json({
        message:
          "If the email exists in our system, please check your email to reset the password.",
      });
    }
  });
});

/* Email Verification: Validation Endpoint */
app.post("/verifyemail", authLimiter, (req, res) => {
  const { token } = req.body;

  if (!token) {
    return res.status(400).send("Missing verification token.");
  }

  const query = `
    SELECT id, email, token_expiry FROM user
    WHERE verification_token = ? AND is_verified = FALSE
  `;

  db.query(query, [token], (err, results) => {
    if (err) {
      console.error("DB error during email verification:", err);
      // Try to fetch email just for logging
      db.query("SELECT email FROM user WHERE verification_token = ?", [token], (lookupErr, emailResults) => {
        const userEmail = emailResults?.[0]?.email || "unknown";

        logger.error("DB error during email verification", {
          error: err,
          token,
          email: userEmail,
          ip: req.ip,
        });

        return res.status(500).send("Internal server error.");
      });
      return;
    }

    if (results.length === 0) {
      // Try to find the user’s email using the token (even if expired or used)
      const lookupEmailQuery = `
        SELECT email FROM user WHERE verification_token = ?
      `;
      db.query(lookupEmailQuery, [token], (lookupErr, emailResults) => {
        const userEmail = emailResults?.[0]?.email || "unknown";

        logger.info("Email verification failed: invalid or already used token", {
          token,
          email: userEmail,
          ip: req.ip,
        });

        return res.status(400).send("Invalid or already used token.");
      });
      return;
    }

    const user = results[0];
    const now = new Date();

    if (new Date(user.token_expiry) < now) {
      return res.status(400).send("Verification token has expired.");
    }

    const updateQuery = `
      UPDATE user
      SET is_verified = TRUE, verification_token = NULL, token_expiry = NULL
      WHERE id = ?
    `;

    db.query(updateQuery, [user.id], (err2) => {
      if (err2) {
        console.error("Failed to update user verification:", err2);
        logger.error("Failed to update user verification", {
          error: err2,
          userId: user.id,
          email: user.email || "unknown",
          ip: req.ip,
        });
        return res.status(500).send("Verification failed.");
      }

      logger.info("Email verified successfully", {
        userId: user.id,
        email: user.email || "unknown",
        ip: req.ip,
      });
      // Redirect to frontend or display confirmation
      return res.status(200).send("Email verified successfully.");
    });
  });
});

/* Email Verification: Resend Endpoint */
app.post("/resend-verification", authLimiter, (req, res) => {
  const { email } = req.body;

  // Validate: must be SIT email (7-digit number)
  const sitEmailRegex = /^[0-9]{7}@sit\.singaporetech\.edu\.sg$/;

  if (!email || !sitEmailRegex.test(email.trim())) {
    return res.status(400).send("Invalid email format.");
  }

  const query = `SELECT id, display_name, is_verified FROM user WHERE email = ?`;

  db.query(query, [email], (err, results) => {
    if (err) return res.status(500).send("Server error.");
    if (results.length === 0) return res.status(404).send("Email not found.");

    const user = results[0];
    if (user.is_verified)
      return res.status(400).send("Email already verified.");

    // Generate token and expiry
    const crypto = require("crypto");
    const newToken = crypto.randomBytes(32).toString("hex");
    const expiry = new Date(Date.now() + 30 * 60 * 1000); // 30 minutes

    const updateQuery = `
      UPDATE user
      SET verification_token = ?, token_expiry = ?
      WHERE id = ?
    `;

    db.query(updateQuery, [newToken, expiry, user.id], (err2) => {
      if (err2) return res.status(500).send("Server error.");

      // Send email
      const verificationLink = `${FRONTEND_BASE_URL}/verifyemail?token=${newToken}`;
      const mailOptions = {
        from: "SIT&Chat Email Verification",
        to: email,
        subject: "Verify Your SIT&Chat Account",
        html: `
              <p>Welcome ${user.display_name},</p>
              <p>Click the link below to verify your account: <a href="${verificationLink}">Verify Email</a></p>
              <p>This link will expire in 30 minutes. Kindly ignore this if you did not request for it.</p><br>
              <p>Best Regards,<br>SIT&Chat</p>
        `,
      };

      transporter.sendMail(mailOptions, (error, info) => {
        if (error) {
          logger.error("Error sending verification email (resend)", {
            userId: user.id,
            email: email,
            ip: req.ip,
            error,
          });

          return res.status(500).send("Server error.");
        }

        logger.info("Verification email resent successfully", {
          userId: user.id,
          email: email,
          ip: req.ip,
        });

        res.send("Verification email resent. Please check your inbox.");
        console.log("Resent verification: ", info.response);
      });
    });
  });
});

// Reset password functions -----------------------------------------------------------------------------------------
app.post("/resetpassword", authLimiter, async (req, res) => {
  const { token, newPassword, confirmPassword } = req.body;

  // Validation checks
  if (!token || !newPassword || !confirmPassword) {
    return res.status(400).json({ message: "Missing fields." });
  }
  if (newPassword !== confirmPassword) {
    return res.status(400).json({ message: "Passwords do not match." });
  }

  // Verify the token
  let decoded;
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET);
  } catch (err) {
    if (err.name === "TokenExpiredError") {
      return res.status(401).json({ message: "Reset link has expired." });
    }
    return res.status(401).json({ message: "Invalid or tampered token!" });
  }
  // Check the token in DB
  const selectTokenQuery = `
      SELECT * FROM reset_tokens
      WHERE token = ? AND used = 0 AND expires_at > NOW()`;
  db.query(selectTokenQuery, [token], async (err, results) => {
    if (err) return res.status(500).json({ message: "Server received error." });
    if (results.length === 0) {
      return res.status(400).json({ message: "Invalid or expired token." });
    }

    // verify JWT if token is still valid in DB
    try {
      decoded = jwt.verify(token, process.env.JWT_SECRET);
    } catch (err) {
      if (err.name === "TokenExpiredError") {
        return res.status(401).json({ message: "Reset link has expired." });
      }
      return res.status(401).json({ message: "Invalid or tampered token!" });
    }
    const userId = decoded.userId;
    let email = "unknown";
    const emailQuery = "SELECT email FROM user WHERE id = ?";
    try {
      const [emailResult] = await db.promise().query(emailQuery, [userId]);
      if (emailResult.length > 0) {
        email = emailResult[0].email;
      }
    } catch (err) {
      console.error("Failed to retrieve email for logging:", err);
    }

    // Alignment with NIST Guidelines
    const ComplexPasswordRegex = /^.{8,64}$/;
    if (!ComplexPasswordRegex.test(newPassword)) {
      return res
        .status(400)
        .json({ message: "Password must be at least 8 characters (max 64)." });
    }

    // Breach Detection: HIBP
    const breachCount = await pwnedPassword(newPassword);
    if (breachCount > 0) {
      return res.status(400).json({
        message:
          "This password has appeared in a data breach. Please choose a different one.",
      });
    }

    // Get current hashed password
    const ExistingPasswordQuery = "SELECT password FROM user WHERE id = ?";
    db.query(ExistingPasswordQuery, [userId], async (err, userResults) => {
      if (err) return res.status(500).json({ message: "Server error." });
      if (userResults.length === 0) {
        return res.status(404).json({ message: "User was not found." });
      }

      const currentHashedPassword = userResults[0].password;

      // Compare with current password
      const SamePassword = await bcrypt.compare(
        newPassword,
        currentHashedPassword
      );
      if (SamePassword) {
        return res.status(400).json({
          message:
            "Your new password cannot be the same as your current password.",
        });
      }

      // Check password history (last 5)
      const passhistoryQuery = `
        SELECT password_hash FROM password_history
        WHERE user_id = ?
        ORDER BY changed_at DESC
        LIMIT 5`;
      db.query(passhistoryQuery, [userId], async (err, historyResults) => {
        if (err)
          return res
            .status(500)
            .json({ message: "Error checking password history." });

        for (const record of historyResults) {
          const reused = await bcrypt.compare(
            newPassword,
            record.password_hash
          );
          if (reused) {
            logger.warn("Password reset rejected due to reuse", { userId, email, ip: req.ip });
            return res.status(400).json({
              message:
                "This password was recently used. Please enter a new password that hasn't been used in the last 5 changes.",
            });
          }
        }

        // Store current password in history
        const insertHistoryQuery = `
          INSERT INTO password_history (user_id, password_hash)
          VALUES (?, ?)`;
        db.query(insertHistoryQuery, [userId, currentHashedPassword], (err) => {
          if (err) {
            console.error("Failed to store password history:", err);
            logger.error("Failed to store password history", {
              error: err,
              userId,
              email,
              ip: req.ip,
            });
          }
        });

        // Performing salting + hashing
        bcrypt.hash(newPassword, saltRounds, (err, hashedPassword) => {
          if (err)
            return res.status(500).json({ message: "Error hashing password" });

          // Update password
          const query = "UPDATE user SET password = ? WHERE id = ?";
          db.query(query, [hashedPassword, userId], (err, result) => {
            if (err)
              return res
                .status(500)
                .json({ message: "Server received error." });
            if (result.affectedRows === 0) {
              return res
                .status(500)
                .json({ message: "Failed to update password." });
            }
            // Mark token as used
            const updateToken =
              "UPDATE reset_tokens SET used = 1 WHERE token = ?";
            db.query(updateToken, [token], (err) => {
              if (err) {
                console.error("Unable to mark token as used:", err);
                logger.error("Unable to mark reset token as used", {
                  error: err,
                  token,
                  userId,
                  email,
                  ip: req.ip,
                });
              }
            });
            res.json({ message: "Password successfully updated." });
          });
        });
      });
    });
  });
});
// Token verifications ----------------------------------------------------------------------------------------
app.get("/verifytoken", (req, res) => {
  const token = req.query.token;

  let email = "unknown";
    try {
      const decoded = jwt.decode(token);
      if (decoded?.userId) {
        const query = "SELECT email FROM user WHERE id = ?";
        db.query(query, [decoded.userId], (err, result) => {
          if (!err && result.length > 0) {
            email = result[0].email;
          }
        });
      }
    } catch (err) {
      // silent fail – keep email = "unknown"
    }

  if (!token) {
    logger.warn("Token verification failed: missing token", {
      ip: req.ip,
      email,
    });

    return res.status(400).json({ valid: false, message: "Missing token." });
  }

  try {
    jwt.verify(token, process.env.JWT_SECRET);
  } catch (err) {
    if (err.name === "TokenExpiredError") {
      logger.warn("Token verification failed: expired token", {
        token,
        ip: req.ip,
        email,
      });

      return res
        .status(401)
        .json({ valid: false, message: "Token had expired." });
    }
    logger.warn("Token verification failed: invalid token", {
      token,
      ip: req.ip,
      email,
    });

    return res.status(401).json({ valid: false, message: "Invalid token." });
  }
  // check token validity in the DB
  const query = `
    SELECT * FROM reset_tokens 
    WHERE token = ? AND used = 0 AND expires_at > NOW()`;
  db.query(query, [token], (err, results) => {
    if (err) {
      console.error("Error checking token in DB:", err);
      logger.error("Error checking reset token in DB", {
        error: err,
        token,
        ip: req.ip,
        email,
      });

      return res
        .status(500)
        .json({ valid: false, message: "Server received an error." });
    }

    if (results.length === 0) {
      logger.warn("Token verification failed: used or expired in DB", {
        token,
        ip: req.ip,
        email,
      });

      return res.status(400).json({
        valid: false,
        message: "Token had already been used or expired.",
      });
    }

    return res.json({ valid: true });
  });
});
// Register functions -----------------------------------------------------------------------------------------

const user_role_id = 2;

/* Registration Form Functions */

// UX Endpoint: Check Username
app.get("/check_username", (req, res) => {
  const { username } = req.query;

  if (!username) {
    return res.status(400).json({ error: "Missing username parameter." });
  }

  const query = "SELECT id FROM user WHERE username = ?";
  db.query(query, [username], (err, results) => {
    if (err) {
      return res.status(500).json({ error: "Database error." });
    }
    res.json({ exists: results.length > 0 });
  });
});

// UX Endpoint: Check Email
app.get("/check_email", (req, res) => {
  const { email } = req.query;

  if (!email) {
    return res.status(400).json({ error: "Missing email parameter." });
  }

  const query = "SELECT id FROM user WHERE email = ?";
  db.query(query, [email], (err, results) => {
    if (err) {
      return res.status(500).json({ error: "Database error." });
    }
    res.json({ exists: results.length > 0 });
  });
});

// Form Submission - Server Sided Check
app.post("/register", authLimiter, async (req, res) => {
  const {
    username,
    display_name,
    email,
    password,
    dob,
    gender,
    turnstileToken,
  } = req.body;

  if (process.env.NODE_ENV === 'test') {
    // Skip test environment
  }
  
  else {
    // Cloudflare Turnstile Check
    if (!turnstileToken) {
      logger.info("Registration failed: missing CAPTCHA token", {
        email,
        ip: req.ip,
      });
      return res.status(400).send("Missing CAPTCHA token.");
    }

    try {
      const captchaRes = await axios.post(
        "https://challenges.cloudflare.com/turnstile/v0/siteverify",
        new URLSearchParams({
          secret: process.env.TURNSTILE_SECRET_KEY,
          response: turnstileToken,
          remoteip: req.ip,
        })
      );

      if (!captchaRes.data.success) {
        logger.info("Registration failed: CAPTCHA verification failed", {
          email,
          ip: req.ip,
        });
        return res.status(403).send("CAPTCHA verification failed.");
      }
    } catch (err) {
      console.error("Turnstile verification error:", err.message); // edit (jun) 9/6/25 6:23pm: replace with logging in the future
      logger.error("Turnstile verification error", {
        error: err.message,
        stack: err.stack,
        ip: req.ip,
      });
      return res.status(500).send("Internal CAPTCHA verification error.");
    }
  }

  // Required fields
  if (!username || !display_name || !email || !password || !dob || !gender) {
    return res.status(400).send("Please fill in all required fields.");
  }

  // First Layer: Check MAX Length
  if (username.length > 50) {
    return res.status(400).send("Username must be 50 characters or fewer.");
  }

  if (display_name.length > 50) {
    return res.status(400).send("Display name must be 50 characters or fewer.");
  }

  if (email.length > 32) {
    return res.status(400).send("Email must be 32 characters or fewer.");
  }

  if (password.length > 64) {
    return res.status(400).send("Password must be 64 characters or fewer.");
  }

  // Limit username & display name characters
  const allowedUsername = /^[a-zA-Z0-9_]{1,50}$/;
  if (!allowedUsername.test(username)) {
    return res
      .status(400)
      .send("Username can only contain letters, numbers, and underscores.");
  }

  // Email format validation
  const emailRegex = /^[0-9]{7}@sit\.singaporetech\.edu\.sg$/;
  if (!emailRegex.test(email)) {
    return res
      .status(400)
      .send("Email must be 7digits@sit.singaporetech.edu.sg.");
  }

  // Password Validation Regex + Breach Detection using HaveIBeenPwned Library
  // Password Regex
  const pwRegex = /^.{8,64}$/;
  if (!pwRegex.test(password)) {
    return res
      .status(400)
      .send("Password must be at least 8 characters (max 64).");
  }

  // Breach Detection: HIBP
  const breachCount = await pwnedPassword(password);
  if (breachCount > 0) {
    return res
      .status(400)
      .send(
        "This password has appeared in a data breach. Please choose a different one."
      );
  }

  // Age validation
  const today = new Date();
  const dobDate = new Date(dob);
  const minDob = new Date(
    today.getFullYear() - 18,
    today.getMonth(),
    today.getDate()
  );
  if (dobDate > minDob) {
    return res.status(400).send("You must be at least 18 years old.");
  }

  // Check for duplicate username
  const checkUsernameQuery = "SELECT id FROM user WHERE username = ?";
  db.query(checkUsernameQuery, [username], (err, usernameResults) => {
    if (err) {
      logger.error(`Registration DB error: checking username "${username}"`, {
        error: err,
        username,
        email,
        ip: req.ip,
      });

      return res.status(500).send("Error checking username.");
    }
    if (usernameResults.length > 0) {
      logger.info(`Registration failed: username "${username}" already exists`, {
        username,
        email,
        ip: req.ip,
      });

      return res.status(409).send("Username already exists.");
    }

    // Check for duplicate email
    const checkEmailQuery = "SELECT id FROM user WHERE email = ?";
    db.query(checkEmailQuery, [email], (err2, emailResults) => {
      if (err2) {
        logger.error("Registration DB error: checking email", {
          error: err2,
          email,
          ip: req.ip,
        });
        return res.status(500).send("Error checking email.");
      }
      if (emailResults.length > 0) {
        logger.warn("Registration failed: email exists", { email, ip: req.ip });
        return res.status(409).send("Email already exists.");
      }

      // Email Verification Setup
      const crypto = require("crypto");
      const verificationToken = crypto.randomBytes(32).toString("hex");
      const tokenExpiry = new Date(Date.now() + 30 * 60 * 1000); // 30 mins

      // All field filled up, insert into db
      const insertQuery = `
      INSERT INTO user (username, display_name, email, password, dob, gender, profile_image, user_role_id, verification_token, token_expiry)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `;

      bcrypt.hash(password, saltRounds, (err, hashedPassword) => {
        if (err) return res.status(500).send("Failed to hash password.");

        db.query(
          insertQuery,
          [
            username,
            display_name,
            email,
            hashedPassword,
            dob,
            gender,
            defaultProfilePic,
            user_role_id,
            verificationToken,
            tokenExpiry,
          ],
          (err3) => {
            if (err3) return res.status(500).send("Registration failed.");

            logger.info("User registered successfully (DB insert)", {
              email,
              username,
              ip: req.ip,
            });

            // Email Verification
            const verificationLink = `${FRONTEND_BASE_URL}/verifyemail?token=${verificationToken}`;
            const mailOptions = {
              from: '"SIT&Chat Verification" <no-reply@sitandchat.com>',
              to: email,
              subject: "Verify Your SIT&Chat Account",
              html: `
                <p>Welcome ${display_name},</p>
                <p>Click the link below to verify your account: <a href="${verificationLink}">Verify Email</a></p>
                <p>This link will expire in 30 minutes.</p><br>
                <p>Best Regards,<br>SIT&Chat</p>
              `,
            };

            transporter.sendMail(mailOptions, (error, info) => {
              if (error) {
                console.error("Failed to send verification email:", error);
                logger.error(
                  "Failed to send verification email (registration)",
                  { error, to: email, ip: req.ip }
                );
                return res
                  .status(500)
                  .send("Failed to send verification email.");
              }
              console.log("Verification email sent:", info.response);
              logger.info("Verification email sent (registration)", {
                email,
                username,
                ip: req.ip,
              });
              res.send({
                message:
                  "User registered. Please check your email to verify your account.",
              });
            });
          }
        );
      });
    });
  });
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
  const { display_name: newDisplayName } = req.body;

  // Step 1: Get current display name and email
  const selectQuery = "SELECT display_name, email FROM user WHERE id = ?";
  db.query(selectQuery, [id], (err1, result1) => {
    if (err1 || result1.length === 0) return res.status(500).send(err1 || "User not found");

    const oldDisplayName = result1[0].display_name || "unknown";
    const email = result1[0].email || "unknown";

    // Step 2: Update the display name
    const updateQuery = "UPDATE user SET display_name = ? WHERE id = ?";
    db.query(updateQuery, [newDisplayName, id], (err2) => {
      if (err2) return res.status(500).send(err2);

      // Step 3: Log the change
      logger.info(`User display name updated from "${oldDisplayName}" to "${newDisplayName}"`, {
        userId: id,
        email,
        ip: req.ip,
      });

      res.send({ success: true });
    });
  });
});

// Update premium status
app.put("/user/:id/is_premium", (req, res) => {
  const { id } = req.params;
  const { is_premium } = req.body;
  const query = "UPDATE user SET is_premium = ? WHERE id = ?";
  db.query(query, [is_premium, id], (err, result) => {
    if (err) return res.status(500).send(err);
    db.query("SELECT email FROM user WHERE id = ?", [id], (err2, result2) => {
      const email = result2?.[0]?.email || "unknown";

      logger.info("User premium status updated", {
        userId: id,
        email,
        newStatus: is_premium,
        ip: req.ip,
      });

      res.send({ success: true });
    });
  });
});

// Update profile image
app.put("/user/:id/profile_image", (req, res) => {
  const { id } = req.params;
  const { profile_image } = req.body;
  const query = "UPDATE user SET profile_image = ? WHERE id = ?";
  db.query(query, [profile_image, id], (err, result) => {
    if (err) return res.status(500).send(err);
    db.query("SELECT email FROM user WHERE id = ?", [id], (err2, result2) => {
      const email = result2?.[0]?.email || "unknown";

      logger.info("User profile image updated", {
        userId: id,
        email,
        ip: req.ip,
      });

      res.send({ success: true });
    });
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

const ComplexPasswordRegex = /^.{8,64}$/;
app.post("/user/change-password", authenticateToken, (req, res) => {
  const userId = req.user.id;
  const { oldPassword, newPassword } = req.body;
  if (!userId || !oldPassword || !newPassword) {
    return res.status(400).json({ success: false, message: "Missing fields." });
  }

  // Bcrypt Update: Check whether user ID exists first
  const checkQuery = "SELECT * FROM user WHERE id = ?";
  db.query(checkQuery, [userId], (err, results) => {
    if (err)
      return res.status(500).json({ success: false, message: "Server error." });

    if (results.length === 0) {
      return res
        .status(404)
        .json({ success: false, message: "User not found." });
    }

    const user = results[0];

    if (user.lockout_expiry && new Date(user.lockout_expiry) > new Date()) {
      return res.status(403).json({
        message: `Account locked. Please try again after ${new Date(
          user.lockout_expiry
        ).toLocaleString()}`,
      });
    }

    // Bcrypt Update: Next, compare Bcrypt hash values to check whether it matches
    bcrypt.compare(oldPassword, user.password, async (err, isMatch) => {
      if (err || !isMatch) {
        return res
          .status(400)
          .json({ success: false, message: "Old password does not match." });
      }

      // Optional: Validate new password strength
      if (!ComplexPasswordRegex.test(newPassword)) {
        return res.status(400).json({
          success: false,
          message: "New password must be 8-64 characters.",
        });
      }

      // Breach Detection: HIBP
      const breachCount = await pwnedPassword(newPassword);
      if (breachCount > 0) {
        logger.warn("Password change failed: breached password", { userId, email: user.email || "unknown", ip: req.ip });
        return res.status(400).json({
          message:
            "This password has appeared in a data breach. Please choose a different one.",
        });
      }

      // Hash new password
      bcrypt.hash(newPassword, saltRounds, (err, hashedPassword) => {
        if (err)
          return res
            .status(500)
            .json({ success: false, message: "Server error." });

        // Update password
        const updateQuery = "UPDATE user SET password = ? WHERE id = ?";
        db.query(updateQuery, [hashedPassword, userId], (err2) => {
          if (err2)
            return res
              .status(500)
              .json({ success: false, message: "Failed to update password." });
          logger.info("Password changed successfully", {
            userId,
            email: user.email || "unknown",
            ip: req.ip,
          });
          res.json({ success: true });
        });
      });
    });
  });
});

app.post("/user/check-password", (req, res) => {
  const { userId, oldPassword } = req.body;
  if (!userId || !oldPassword) {
    return res.status(400).json({ success: false, message: "Missing fields." });
  }

  // Bcrypt Update: 4/6/25
  const checkQuery = "SELECT password FROM user WHERE id = ?";
  db.query(checkQuery, [userId], (err, results) => {
    if (err)
      return res.status(500).json({ success: false, message: "Server error." });

    if (results.length === 0) {
      return res
        .status(404)
        .json({ success: false, message: "User not found." });
    }

    const hashedPassword = results[0].password;

    bcrypt.compare(oldPassword, hashedPassword, (err, match) => {
      if (err || !match) {
        return res
          .status(400)
          .json({ success: false, message: "Old password does not match." });
      }

      res.json({ success: true });
    });
  });
});

// Friend functions -----------------------------------------------------------------------------------------

// Send friend request
app.post("/friend_requests", (req, res) => {
  console.log("✅ POST /friend_requests hit"); // ✅ Always prints
  console.log("Request body:", req.body);      // ✅ Show full payload
  const { sender_id, receiver_id } = req.body;

  // Check if sender and receiver are the same
  if (sender_id === receiver_id) {
    return res
      .status(400)
      .send("You cannot send a friend request to yourself.");
  }

  io.to(`user_${receiver_id}`).emit("friend_request", {
    user_id: receiver_id,
    sender_id: sender_id,
  });

  // Check if sender and receiver are already friends
  const friendCheckQuery = `
    SELECT * FROM friend
    WHERE (user1_id = ? AND user2_id = ?)
       OR (user1_id = ? AND user2_id = ?)
  `;
  db.query(
    friendCheckQuery,
    [sender_id, receiver_id, receiver_id, sender_id],
    (err, friendResults) => {
      console.log("Step 2: Not already friends");
      if (err) return res.status(500).send(err);
      if (friendResults.length > 0) {
        return res.status(400).send("You are already friends.");
      }

      // Check if a friend request already exists
      const checkQuery = `
    SELECT * FROM friend_request
    WHERE (sender_id = ? AND receiver_id = ?)
       OR (sender_id = ? AND receiver_id = ?)
  `;
      db.query(
        checkQuery,
        [sender_id, receiver_id, receiver_id, sender_id],
        (err, results) => {
          console.log("Step 3: No existing request, proceeding to insert");
          if (err) return res.status(500).send(err);
          if (results.length > 0) {
            return res.status(400).send("Friend request already exists.");
          }

          const query = `
    INSERT INTO friend_request (sender_id, receiver_id, requested_at)
    VALUES (?, ?, NOW())
  `;
          db.query(query, [sender_id, receiver_id], (err, insertResult) => {
            if (err) return res.status(500).send(err);

            const senderId = req.user?.id || sender_id;
            const getEmailQuery = "SELECT email FROM user WHERE id = ?";

            db.query(getEmailQuery, [senderId], (err2, result2) => {
              const senderEmail = result2?.[0]?.email || "unknown";

              const getReceiverEmailQuery = "SELECT email FROM user WHERE id = ?";
              db.query(getReceiverEmailQuery, [receiver_id], (err3, result3) => {
                const receiverEmail = result3?.[0]?.email || "unknown";

                const logMessage = `Friend request sent to ${receiverEmail}`;

                logger.info(logMessage, {
                  userId: senderId,
                  email: senderEmail,
                  ip: req.ip,
                });

                res.send({ id: insertResult.insertId });
              });
            });
          });



        }
      );
    }
  );
});

// Get friend requests received by a user
app.get("/friend_requests/:userId", (req, res) => {
  const { userId } = req.params;
  const query = `
    SELECT fr.sender_id, u.display_name AS sender_name, u.username AS sender_username
    FROM friend_request fr
    JOIN user u ON fr.sender_id = u.id
    WHERE fr.receiver_id = ?
  `;
  db.query(query, [userId], (err, results) => {
    if (err) return res.status(500).send(err);
    res.json(results);
  });
});

app.post("/acceptFriend", (req, res) => {
  const { user1_id, user2_id } = req.body;

  const query = `
    INSERT INTO friend (user1_id, user2_id, created_at)
    VALUES (?, ?, NOW())
  `;

  db.query(query, [user1_id, user2_id], (err, result) => {
    if (err) return res.status(500).send(err);

    const deleteQuery = `
      DELETE FROM friend_request
      WHERE (sender_id = ? AND receiver_id = ?)
         OR (sender_id = ? AND receiver_id = ?)
    `;

    db.query(deleteQuery, [user1_id, user2_id, user2_id, user1_id], (err2) => {
      if (err2) return res.status(500).send(err2);

      const acceptedById = req.user?.id || user1_id;
      const getEmailQuery = "SELECT email FROM user WHERE id = ?";
      const getReceiverEmailQuery = "SELECT email FROM user WHERE id = ?";

      db.query(getEmailQuery, [acceptedById], (err3, result3) => {
        const acceptedByEmail = result3?.[0]?.email || "unknown";

        db.query(getReceiverEmailQuery, [user2_id], (err4, result4) => {
          const otherUserEmail = result4?.[0]?.email || "unknown";
          const msg = `Friend request from ${otherUserEmail} accepted`;

          logger.info(msg, {
            userId: acceptedById,
            email: acceptedByEmail,
            ip: req.ip,
          });

          res.send({ success: true });
        });
      });
    });
  });
});


// Remove friend
app.post("/removeFriend", (req, res) => {
  const { user1_id, user2_id } = req.body;

  const query = `
    DELETE FROM friend
    WHERE (user1_id = ? AND user2_id = ?)
       OR (user1_id = ? AND user2_id = ?)
  `;

  db.query(query, [user1_id, user2_id, user2_id, user1_id], (err, result) => {
    if (err) return res.status(500).send(err);

    const removerId = req.user?.id || user1_id;
    const otherId = removerId === user1_id ? user2_id : user1_id;

    const getRemoverEmailQuery = "SELECT email FROM user WHERE id = ?";
    const getOtherEmailQuery = "SELECT email FROM user WHERE id = ?";

    db.query(getRemoverEmailQuery, [removerId], (err2, result2) => {
      const removerEmail = result2?.[0]?.email || "unknown";

      db.query(getOtherEmailQuery, [otherId], (err3, result3) => {
        const otherEmail = result3?.[0]?.email || "unknown";
        const msg = `${otherEmail} removed as Friend`;

        logger.info(msg, {
          userId: removerId,
          email: removerEmail,
          ip: req.ip,
        });

        res.send({ success: true });
        console.log(`Friendship removed between ${user1_id} and ${user2_id}`);
      });
    });
  });
});


// cancel friend request
app.post("/cancel_friend_request", (req, res) => {
  const { sender_id, receiver_id } = req.body;

  const query = `
    DELETE FROM friend_request
    WHERE (sender_id = ? AND receiver_id = ?)
      OR (sender_id = ? AND receiver_id = ?)
  `;


  db.query(query, [sender_id, receiver_id, receiver_id, sender_id], (err, result)  => {
    if (err) return res.status(500).send(err);

    const senderId = req.user?.id || sender_id;
    const getSenderEmailQuery = "SELECT email FROM user WHERE id = ?";
    const getReceiverEmailQuery = "SELECT email FROM user WHERE id = ?";

    db.query(getSenderEmailQuery, [senderId], (err2, result2) => {
      const senderEmail = result2?.[0]?.email || "unknown";

      db.query(getReceiverEmailQuery, [receiver_id], (err3, result3) => {
        const receiverEmail = result3?.[0]?.email || "unknown";
        const msg = `Friend request to ${receiverEmail} cancelled`;

        logger.info(msg, {
          userId: senderId,
          email: senderEmail,
          ip: req.ip,
        });

        res.send({ success: true });
      });
    });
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

// Get all friends for a user
app.get("/friends/:userId", (req, res) => {
  const { userId } = req.params;
  const query = `
    SELECT u.id AS friend_id, u.display_name, u.username, u.profile_image
    FROM friend f
    JOIN user u ON u.id = IF(f.user1_id = ?, f.user2_id, f.user1_id)
    WHERE f.user1_id = ? OR f.user2_id = ?
  `;
  db.query(query, [userId, userId, userId], (err, results) => {
    if (err) return res.status(500).send(err);
    res.json(results);
  });
});

app.get("/friend_requests_sent/:userId", (req, res) => {
  const { userId } = req.params;
  const query = `
    SELECT receiver_id
    FROM friend_request
    WHERE sender_id = ?
  `;
  db.query(query, [userId], (err, results) => {
    if (err) return res.status(500).send(err);
    res.json(results.map((r) => r.receiver_id));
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

// Stripe payment functions ---------------------------------------------------------------------------------
const priceKey = process.env.STRIPE_PRICE_KEY;
app.post("/create-checkout-session", authenticateToken, async (req, res) => {
  try {
    const userId = req.user.id;
    const session = await stripe.checkout.sessions.create({
      payment_method_types: ["card"],
      line_items: [
        {
          price: priceKey,
          quantity: 1,
        },
      ],
      mode: "payment",
      success_url: `${FRONTEND_BASE_URL}/payment-success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${FRONTEND_BASE_URL}/vault-unlock`,
      metadata: { userId: userId.toString() },
    });

     db.query("SELECT email FROM user WHERE id = ?", [userId], (err2, result2) => {
      const email = result2?.[0]?.email || "unknown";

      logger.info("Stripe checkout session created", {
        userId,
        email,
        sessionId: session.id,
        ip: req.ip,
      });

      res.json({ url: session.url });
    });

  } catch (error) {
    logger.error("Stripe checkout session failed", {
      error: error.message,
      stack: error.stack,
      ip: req.ip,
      userId: req.user?.id || "unknown",
      email: req.user?.email || "unknown",
    });

    res.status(500).json({ error: error.message });
  }
});

// Update your verify-payment endpoint (around line 2147)
app.post("/verify-payment", authenticateToken, async (req, res) => {
  try {
    const { sessionId } = req.body;
    const userId = req.user.id;

    if (!sessionId) {
      return res.status(400).json({ error: "Session ID is required" });
    }

    // Retrieve the session from Stripe
    const session = await stripe.checkout.sessions.retrieve(sessionId);

    // Check if payment was successful and matches the user
    if (
      session.payment_status === "paid" &&
      session.metadata.userId === userId.toString()
    ) {
      // Update user's premium status in database
      const updateQuery = "UPDATE user SET is_premium = TRUE WHERE id = ?";
      db.query(updateQuery, [userId], (err, result) => {
        if (err) {
          console.error("Failed to update premium status:", err);
           const email = req.user?.email || "unknown";

            logger.error(
              "Failed to update premium status after payment verification",
              {
                error: err,
                userId,
                email,
                sessionId,
              }
            );
          return res
            .status(500)
            .json({ error: "Failed to update premium status" });
        }

        const email = req.user?.email || "unknown";

        logger.info("Premium status updated after payment verification", {
          userId,
          email,
          sessionId,
          amount: session.amount_total,
        });

        res.json({
          success: true,
          message: "Premium status updated successfully",
        });
      });
    } else {
      res
        .status(400)
        .json({ error: "Payment not completed or invalid session" });
    }
  } catch (error) {
    console.error("Payment verification failed:", error);

    logger.error("Payment verification error", {
      error: error.message,
      userId: req.user?.id || "unknown",
      email: req.user?.email || "unknown",
      ip: req.ip,
    });
    
    res.status(500).json({ error: "Payment verification failed" });
  }
});

// Ban a user
app.put("/user/:id/ban", (req, res) => {
  const { id } = req.params;

  const query = "SELECT email FROM user WHERE id = ?";
  db.query(query, [id], (err, results) => {
    if (err || results.length === 0) {
      return res.status(500).send("Failed to ban user.");
    }

    const email = results[0].email;

    const banQuery = "UPDATE user SET is_banned = TRUE WHERE id = ?";
    db.query(banQuery, [id], (err2) => {
      if (err2) return res.status(500).send("Failed to ban user.");

      logger.warn("User banned by admin", {
        userId: id,
        email,
        ip: req.ip,
      });

      res.send({ success: true });
    });
  });
});

// Unban a user
app.put("/user/:id/unban", (req, res) => {
  const { id } = req.params;

  const query = "SELECT email FROM user WHERE id = ?";
  db.query(query, [id], (err, results) => {
    if (err || results.length === 0) {
      return res.status(500).send("Failed to unban user.");
    }

    const email = results[0].email;

    const unbanQuery = "UPDATE user SET is_banned = FALSE WHERE id = ?";
    db.query(unbanQuery, [id], (err2) => {
      if (err2) return res.status(500).send("Failed to unban user.");

      logger.info("User unbanned by admin", {
        userId: id,
        email,
        ip: req.ip,
      });

      res.send({ success: true });
    });
  });
});

// Check ban status
app.get("/user/:id/ban-status", (req, res) => {
  const { id } = req.params;
  const query = "SELECT is_banned FROM user WHERE id = ?";
  db.query(query, [id], (err, results) => {
    if (err) return res.status(500).send(err);
    if (results.length === 0) return res.status(404).send("User not found");
    res.json({ is_banned: results[0].is_banned });
  });
});

// Delete user and associated data
app.delete("/user/:id", (req, res) => {
  const { id } = req.params;

  // Step 0: Get user email before deleting
  db.query("SELECT email FROM user WHERE id = ?", [id], (err, result) => {
    if (err || result.length === 0) {
      return res
        .status(404)
        .send({ success: false, error: "User not found or query failed" });
    }

    const userEmail = result[0].email;

    // 1. Delete messages (foreign key constraints)
    db.query(
      "DELETE FROM message WHERE chat_id IN (SELECT id FROM chat WHERE user1_id = ? OR user2_id = ?) OR sender_id = ?",
      [id, id, id],
      (err) => {
        if (err) return res.status(500).send({ success: false, error: err });

        // 2. Delete chats
        db.query(
          "DELETE FROM chat WHERE user1_id = ? OR user2_id = ?",
          [id, id],
          (err) => {
            if (err)
              return res.status(500).send({ success: false, error: err });

            // 3. Delete friendships
            db.query(
              "DELETE FROM friend WHERE user1_id = ? OR user2_id = ?",
              [id, id],
              (err) => {
                if (err)
                  return res.status(500).send({ success: false, error: err });

                // 4. Delete friend requests
                db.query(
                  "DELETE FROM friend_request WHERE sender_id = ? OR receiver_id = ?",
                  [id, id],
                  (err) => {
                    if (err)
                      return res
                        .status(500)
                        .send({ success: false, error: err });

                    // 5. Finally delete user
                    db.query(
                      "DELETE FROM user WHERE id = ?",
                      [id],
                      (err, result) => {
                        if (err)
                          return res
                            .status(500)
                            .send({ success: false, error: err });

                        if (result.affectedRows === 0) {
                          return res.status(404).send({
                            success: false,
                            error: "User not found",
                          });
                        }

                        logger.warn("User account deleted", {
                          userId: id,
                          email: userEmail,
                          ip: req.ip,
                        });

                        res.send({ success: true });
                      }
                    );
                  }
                );
              }
            );
          }
        );
      }
    );
  });
});

// logout function to clear cookies
app.post("/logout", (req, res) => {
    // logger.info(
    //   req.user?.role === 1 ? "Admin logged out" : "User logged out",
    //   {
    //     userId: req.user?.id || "unknown",
    //     ip: req.ip,
    //   }
    // );
  res.clearCookie("access_token", {
    httpOnly: true,
    secure: SECUREFLAG,
    sameSite: "Strict",
  });
  res.clearCookie("refresh_token", {
    httpOnly: true,
    secure: SECUREFLAG,
    sameSite: "Strict",
  });
  res.json({ message: "Logged out successfully" });
});

// logs that can be viewed at admin homepage
app.get("/admin/logs", (req, res) => {
  const { startDate, endDate } = req.query;

  const ninetyDaysAgo = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
  const parsedStart = startDate ? new Date(startDate) : null;
  const parsedEnd = endDate ? new Date(endDate + "T23:59:59") : null;

  const queries = [];

  console.log("🟨 Requested log range:", startDate, "to", endDate);
  console.log("🟧 90-day cutoff:", ninetyDaysAgo.toISOString());

  // Case 1: Mixed archive + recent
  if (parsedStart && parsedStart < ninetyDaysAgo && (!parsedEnd || parsedEnd >= ninetyDaysAgo)) {
    console.log("🔁 Fetching from both app_logs_archive AND app_logs");

    queries.push({
      sql: `SELECT * FROM app_logs_archive WHERE timestamp >= ?${parsedEnd ? " AND timestamp <= ?" : ""}`,
      values: parsedEnd ? [parsedStart, parsedEnd] : [parsedStart]
    });

    queries.push({
      sql: `SELECT * FROM app_logs WHERE timestamp >= ?${parsedEnd ? " AND timestamp <= ?" : ""}`,
      values: parsedEnd ? [ninetyDaysAgo, parsedEnd] : [ninetyDaysAgo]
    });
  }

  // Case 2: Archive only
  else if (parsedStart && parsedStart < ninetyDaysAgo) {
    console.log("📦 Fetching only from app_logs_archive");

    queries.push({
      sql: `SELECT * FROM app_logs_archive WHERE timestamp >= ?${parsedEnd ? " AND timestamp <= ?" : ""}`,
      values: parsedEnd ? [parsedStart, parsedEnd] : [parsedStart]
    });
  }

  // Case 3: Recent only
  else {
    console.log("🟢 Fetching only from app_logs");

    const conditions = [];
    const values = [];

    if (parsedStart) {
      conditions.push("timestamp >= ?");
      values.push(parsedStart);
    }
    if (parsedEnd) {
      conditions.push("timestamp <= ?");
      values.push(parsedEnd);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

    queries.push({
      sql: `SELECT * FROM app_logs ${where}`,
      values
    });
  }

  // Execute queries and merge results
  const results = [];
  let completed = 0;

  queries.forEach(({ sql, values }) => {
    console.log("📝 Executing:", sql);
    console.log("📦 With values:", values);

    db.query(sql, values, (err, rows) => {
      if (err) {
        console.error("❌ Query failed:", err);
        return res.status(500).json({ error: "Failed to fetch logs" });
      }

      results.push(...rows);
      completed++;

      if (completed === queries.length) {
        results.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
        console.log(`✅ Returning ${results.length} total log(s)`);
        res.json({ logs: results });
      }
    });
  });
});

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
