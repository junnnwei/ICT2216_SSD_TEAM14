const db = require("../dbConnection");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const bcrypt = require("bcrypt");
const { v4: uuidv4 } = require("uuid");
const axios = require("axios");
const { pwnedPassword } = require("hibp");
const redis = require("../redis");
const { logoutHelper } = require("../logoutHelper");
const logger = require("../logger");
const fs = require("fs");
const nodemailer = require("nodemailer");

const saltRounds = 10;
const { FRONTEND_BASE_URL } = require("../config");
const { normalize } = require("path");
const SECUREFLAG = process.env.SECURE;
const defaultProfilePic = fs.readFileSync("default_profile_pic.txt", "utf8");
const user_role_id = 2;
const lock_threshold = 5;
const lock_window = 5;
const lock_duration = 60;

const csrfToken = crypto.randomBytes(32).toString("hex");
const normalizeIp = (ip) => {
  if (ip === "::1") return "127.0.0.1";
  return ip;
};
// Helper functions (move to utils if needed)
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
        return reject(err);
      }
        console.log(`[LOGGED FAIL] ${email} from IP ${ip}`);
        return resolve();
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
              `[Login LOCK TRIGGERED] Locking ${email} for  ${lock_duration} minute(s)`
            );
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

// Mail Server
const transporter = nodemailer.createTransport({
  host: process.env.MAILTRAP_HOST,
  port: parseInt(process.env.MAILTRAP_PORT),
  secure: true,
  auth: {
    user: process.env.MAILTRAP_USER,
    pass: process.env.MAILTRAP_PASS,
  },
});

// --- Controllers ---

exports.login = async (req, res) => {
  // === INPUT VALIDATION ===
  const { email, password, turnstileToken } = req.body;

  // Required fields validation
  if (!email || !password) {
    logger.warn("Login attempt with missing credentials", { 
      ip: req.ip, 
      hasEmail: !!email, 
      hasPassword: !!password 
    });
    return res.status(400).json({ message: "Email and password are required." });
  }

  // Type validation
  if (typeof email !== 'string' || typeof password !== 'string') {
    logger.warn("Login attempt with invalid data types", { ip: req.ip, email });
    return res.status(400).json({ message: "Invalid input format." });
  }

  // Length validation
  if (email.length > 100 || password.length > 64) {
    logger.warn("Login attempt with oversized input", { 
      ip: req.ip, 
      email, 
      emailLength: email.length, 
      passwordLength: password.length 
    });
    return res.status(400).json({ message: "Input too long." });
  }
  
  if (password.length < 1) {
    logger.warn("Login attempt with empty password", { ip: req.ip, email });
    return res.status(400).json({ message: "Password cannot be empty." });
  }

  // Basic email format validation
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(email.trim())) {
    logger.warn("Login attempt with invalid email format", { ip: req.ip, email });
    return res.status(400).json({ message: "Invalid email format." });
  }

  // Sanitize inputs
  const sanitizedEmail = email.trim().toLowerCase();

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
  db.query(query, [sanitizedEmail], async (err, results) => {
    if (err) return res.status(500).json({ message: "Server error." });

    // Error messages
    if (results.length === 0) {
      //invalid emails are still logged for obscurity for security purpose
      await logFailedAttempts(sanitizedEmail, req.ip);
      logger.warn("Login failed: Invalid credentials", { ip: req.ip, email: sanitizedEmail });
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
        email: sanitizedEmail,
        ip: req.ip,
        expiresAt: user.lockout_expiry,
      });
      return res.status(403).json({
        message: `Account locked. Please try again in ${durationText} (at ${expiry.toLocaleTimeString(
          [],
          { hour: "2-digit", minute: "2-digit" }
        )}).`,
      });
    }

    // Password checking against salted Bcrypt hash value
    bcrypt.compare(password, user.password, async (err, result) => {
      if (err || !result) {
        logFailedAttempts(sanitizedEmail, req.ip);
        const recent_locked = await accountlock_condition(sanitizedEmail, user.id);

        if (recent_locked) {
          const lockQuery = "SELECT lockout_expiry FROM user WHERE email = ?";

          db.query(lockQuery, [sanitizedEmail], (lockErr, lockResults) => {
            if (lockErr || lockResults.length === 0) {
              return res.status(500).json({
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
              email: sanitizedEmail,
            });
            return res.status(403).json({
              message: `Account locked. Please try again in ${durationText} (at ${updatedExpiry.toLocaleTimeString(
                [],
                { hour: "2-digit", minute: "2-digit" }
              )}).`,
            });
          });
          return;
        }

        logger.warn("Login failed: Invalid credentials", { ip: req.ip, email: sanitizedEmail });
        return res.status(401).json({ message: "Invalid credentials" });
      }

      //if successful, remove old attempts
      clearFailedAttempts(sanitizedEmail);

      // Banned user check
      if (user.is_banned) {
        logger.warn("Login failed: Banned account", { ip: req.ip, email: sanitizedEmail });
        return res
          .status(403)
          .json({ message: "This account has been banned." });
      }

      // Check email verification
      if (!user.is_verified) {
        logger.warn("Login failed: Email not verified", { ip: req.ip, email: sanitizedEmail });
        return res
          .status(403)
          .json({ message: "Please verify your email before logging in." });
      }

      // Only issue JWT if TOTP is enabled
      if (!user.totp_enabled) {
        logger.info("Login: Credentials valid, prompting user to set up TOTP", {
          ip: req.ip,
          userId: user.id,
          email: sanitizedEmail,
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
          email: sanitizedEmail,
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
};

exports.refreshToken = async (req, res) => {
  const refreshToken = req.cookies.refresh_token;
  let userIp = req.ip;
  userIp = normalizeIp(userIp);

  console.log("Refresh token called");

  if (!refreshToken) {
    console.warn("No refresh token cookie");
    return res.sendStatus(401);
  }

  jwt.verify(
    refreshToken,
    process.env.JWT_REFRESH_SECRET,
    async (err, decoded) => {
      if (err || !decoded.jti) {
        console.warn("JWT invalid or expired:", err?.message);
         return res.sendStatus(403);
      }
      
      if (decoded.ip !== userIp) {
        console.warn(`IP mismatch: expected ${decoded.ip}, got ${userIp}`);
        return res.sendStatus(403);
      }

      console.log("JWT decoded:", decoded);
      const oldJti = decoded.jti;
      const userId = decoded.id;

      try {
        // Step 1: Check old refresh token in Redis
        const storedValue = await redis.get(`refresh:${oldJti}`);
        if (!storedValue) {
          console.warn("No matching JTI in Redis for:", oldJti);
          return res.sendStatus(403);
        }

        const { userId: storedUserId, rememberMe } = JSON.parse(storedValue);
        if (parseInt(storedUserId) !== userId) {
          console.warn("Redis userId mismatch");
          return res.sendStatus(403);
        }

        // Step 2: Invalidate old refresh and CSRF tokens
        await redis.del(`refresh:${oldJti}`);
        await redis.del(`csrf:${oldJti}`);

        // Step 3: Generate new refresh token + CSRF token
        const newJti = uuidv4();
        const newRefreshTokenExpirySeconds = rememberMe
          ? 7 * 24 * 60 * 60
          : 60 * 60;

        const newCsrfToken = crypto.randomBytes(32).toString("hex");

        const newRefreshToken = jwt.sign(
          {
            id: decoded.id,
            email: decoded.email,
            role: decoded.role,
            isPremium: decoded.isPremium,
            jti: newJti,
            rememberMe,
            ip: userIp,
          },
          process.env.JWT_REFRESH_SECRET,
          { expiresIn: newRefreshTokenExpirySeconds }
        );

        // Step 4: Store new refresh token + CSRF token in Redis
        await redis.set(
          `refresh:${newJti}`,
          JSON.stringify({ userId, rememberMe }),
          { EX: newRefreshTokenExpirySeconds }
        );

        await redis.set(`csrf:${newJti}`, newCsrfToken, {
          EX: newRefreshTokenExpirySeconds,
        });
        console.log("New refresh token and CSRF token stored in Redis");
        // Step 5: Generate new access token
        const newAccessToken = jwt.sign(
          {
            id: decoded.id,
            email: decoded.email,
            role: decoded.role,
            isPremium: decoded.isPremium,
          },
          process.env.JWT_ACCESSE_SECRET,
          { expiresIn: "1m" }
        );

        // Step 6: Set new cookies
        res.cookie("access_token", newAccessToken, {
          httpOnly: true,
          secure: SECUREFLAG,
          sameSite: "Strict",
          maxAge: 1 * 1000,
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

        // Step 7: Send new CSRF token in response
        res.json({
          message: "Access token refreshed",
          csrf_token: newCsrfToken, // 👈 returned to frontend
        });

        console.log("Access token & CSRF token refreshed");
      } catch (error) {
        console.error("Error during refresh-token:", error);
        res.sendStatus(500);
      }
    }
  );
};

exports.logout = (req, res) => {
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
};

exports.register = async (req, res) => {
  const {
    username,
    display_name,
    email,
    password,
    confirmPassword,
    dob,
    gender,
    turnstileToken,
  } = req.body;

  // Required fields validation
  if (!username || !display_name || !email || !password || !confirmPassword || !dob || !gender) {
    logger.warn("Registration attempt with missing fields", {
      ip: req.ip,
      hasUsername: !!username,
      hasDisplayName: !!display_name,
      hasEmail: !!email,
      hasPassword: !!password,
      hasConfirmPassword: !!confirmPassword,
      hasDob: !!dob,
      hasGender: !!gender
    });
    return res.status(400).json({ message: "All fields are required." });
  }

  // Type validation
  const stringFields = { username, display_name, email, password, confirmPassword, dob, gender };
  for (const [field, value] of Object.entries(stringFields)) {
    if (typeof value !== 'string') {
      logger.warn(`Registration attempt with invalid ${field} type`, { ip: req.ip, email });
      return res.status(400).json({ message: `Invalid ${field} format.` });
    }
  }

  // Trim and sanitize inputs
  const sanitizedData = {
    username: username.trim(),
    display_name: display_name.trim(),
    email: email.trim().toLowerCase(),
    password: password, // Don't trim passwords - they might intentionally start/end with spaces
    confirmPassword: confirmPassword,
    dob: dob.trim(),
    gender: gender.trim().toLowerCase()
  };

  // Length validation
  if (sanitizedData.username.length > 50) {
    return res.status(400).json({ message: "Username must be 50 characters or fewer." });
  }
  if (sanitizedData.username.length < 3) {
    return res.status(400).json({ message: "Username must be at least 3 characters." });
  }
  if (sanitizedData.display_name.length > 50) {
    return res.status(400).json({ message: "Display name must be 50 characters or fewer." });
  }
  if (sanitizedData.display_name.length < 1) {
    return res.status(400).json({ message: "Display name cannot be empty." });
  }
  if (sanitizedData.email.length > 100) {
    return res.status(400).json({ message: "Email must be 100 characters or fewer." });
  }
  if (password.length > 64) {
    return res.status(400).json({ message: "Password must be 64 characters or fewer." });
  }
  if (password.length < 8) {
    return res.status(400).json({ message: "Password must be at least 8 characters." });
  }

  // Format validation
  // Username
  const allowedUsername = /^[a-zA-Z0-9_]{3,50}$/;
  if (!allowedUsername.test(sanitizedData.username)) {
    return res.status(400).json({ 
      message: "Username can only contain letters, numbers, and underscores (3-50 characters)." 
    });
  }

  // Display name
  const displayNameRegex = /^[a-zA-Z0-9\s\-_'.]{1,50}$/;
  if (!displayNameRegex.test(sanitizedData.display_name)) {
    return res.status(400).json({ 
      message: "Display name contains invalid characters." 
    });
  }

  // Email
  const emailRegex = /^\d{7}@sit\.singaporetech\.edu\.sg$/;
  if (!emailRegex.test(sanitizedData.email)) {
    return res.status(400).json({ 
      message: "Email must be in format: 7digits@sit.singaporetech.edu.sg" 
    });
  }

  // Gender validation
  const validGenders = ['male', 'female', 'other'];
  if (!validGenders.includes(sanitizedData.gender)) {
    return res.status(400).json({ 
      message: "Gender must be one of: male, female, other." 
    });
  }

  // Date of birth validation
  const dobDate = new Date(sanitizedData.dob);
  if (isNaN(dobDate.getTime())) {
    return res.status(400).json({ message: "Invalid date of birth format." });
  }

  const today = new Date();
  const minDob = new Date(today.getFullYear() - 18, today.getMonth(), today.getDate());
  const maxDob = new Date(today.getFullYear() - 100, today.getMonth(), today.getDate());
  
  if (dobDate > minDob) {
    return res.status(400).json({ message: "You must be at least 18 years old." });
  }
  if (dobDate < maxDob) {
    return res.status(400).json({ message: "Invalid date of birth." });
  }

  // Password validation
  if (password !== confirmPassword) {
    return res.status(400).json({ message: "Passwords do not match." });
  }

  const pwRegex = /^.{8,64}$/;
  if (!pwRegex.test(password)) {
    return res.status(400).json({ 
      message: "Password must be between 8 and 64 characters." 
    });
  }

  // Password strength validation (optional but recommended)
  const strongPasswordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/;
  if (!strongPasswordRegex.test(password)) {
    logger.info("Registration with weak password", { 
      ip: req.ip, 
      email: sanitizedData.email, 
      username: sanitizedData.username 
    });
    // Note: We're not blocking this, just logging for security awareness
  }

  if (process.env.NODE_ENV === 'test') {
    // Skip test environment
  }

  else {
    // Cloudflare Turnstile Check
    if (!turnstileToken) {
      logger.info("Registration failed: missing CAPTCHA token", {
        email: sanitizedData.email,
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
          email: sanitizedData.email,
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
      return res.status(500).json({ message: "Internal CAPTCHA verification error." });
    }
  }

  // Password breach detection
  const breachCount = await pwnedPassword(password);
  if (breachCount > 0) {
    return res.status(400).send(
        "This password has appeared in a data breach. Please choose a different one."
      );
  }

  // Check for duplicate username
  const checkUsernameQuery = "SELECT id FROM user WHERE username = ?";
  db.query(checkUsernameQuery, [sanitizedData.username], (err, usernameResults) => {
    if (err) {
      logger.error(`Registration DB error: checking username "${sanitizedData.username}"`, {
        error: err,
        username: sanitizedData.username,
        email: sanitizedData.email,
        ip: req.ip,
      });
      return res.status(500).json({ message: "Error checking username." });
    }
    
    if (usernameResults.length > 0) {
      logger.info(`Registration failed: username "${sanitizedData.username}" already exists`, {
        username: sanitizedData.username,
        email: sanitizedData.email,
        ip: req.ip,
      });

      return res.status(409).send("Username already exists.");
    }

    // Check for duplicate email
    const checkEmailQuery = "SELECT id FROM user WHERE email = ?";
    db.query(checkEmailQuery, [sanitizedData.email], (err2, emailResults) => {
      if (err2) {
        logger.error("Registration DB error: checking email", {
          error: err2,
          email: sanitizedData.email,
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
            sanitizedData.username,
            sanitizedData.display_name,
            sanitizedData.email,
            hashedPassword,
            sanitizedData.dob,
            sanitizedData.gender,
            defaultProfilePic,
            user_role_id,
            verificationToken,
            tokenExpiry,
          ],
          (err3) => {
            if (err3) return res.status(500).send("Registration failed.");

            logger.info("User registered successfully (DB insert)", {
              email: sanitizedData.email,
              username: sanitizedData.username,
              ip: req.ip,
            });
            
            // Skip if test environment
            if (process.env.NODE_ENV === 'test') {
              // For test env, assume mail sent and return same response as per normal
              res.send({
                  message:
                    "User registered. Please check your email to verify your account.",
                });
            }
            
            else {
              // Email Verification
              const verificationLink = `${FRONTEND_BASE_URL}/verifyemail?token=${verificationToken}`;
              const mailOptions = {
                from: "SIT&Chat Email Verification",
                to: sanitizedData.email,
                subject: "Verify Your SIT&Chat Account",
                html: `
                  <p>Welcome ${sanitizedData.display_name},</p>
                  <p>Click the link below to verify your account: <a href="${verificationLink}">Verify Email</a></p>
                  <p>This link will expire in 30 minutes. Kindly ignore this if you did not request for it.</p><br>
                  <p>Best Regards,<br>SIT&Chat</p>
                `,
              };

              transporter.sendMail(mailOptions, (error, info) => {
                if (error) {
                  console.error("Failed to send verification email:", error);
                  logger.error(
                    "Failed to send verification email (registration)",
                    { error, to: sanitizedData.email, ip: req.ip }
                  );
                  return res
                    .status(500)
                    .send("Failed to send verification email.");
                }
                console.log("Verification email sent:", info.response);
                logger.info("Verification email sent (registration)", {
                  email: sanitizedData.email,
                  username: sanitizedData.username,
                  ip: req.ip,
                });
                res.send({
                  message:
                    "User registered. Please check your email to verify your account.",
                });
              });
            }
          }
        );
      });
    });
  });
};

exports.forgotPassword = (req, res) => {
  const { email } = req.body;
  
  if (!email) {
    return res.status(400).json({ message: "Email is required." });
  }

  if (typeof email !== 'string') {
    return res.status(400).json({ message: "Invalid input format." });
  }

  if (email.length > 100) {
    return res.status(400).json({ message: "Email too long." });
  }

  const sanitizedEmail = email.trim().toLowerCase();

  const emailRegex = /^\d{7}@sit\.singaporetech\.edu\.sg$/;
  if (!emailRegex.test(sanitizedEmail)) {
    logger.info("Password reset attempt with invalid SIT email format", {
      email: sanitizedEmail,
      ip: req.ip,
    });
    return res.status(400).json({ message: "Please enter a valid SIT email address." });
  }

  const query = "SELECT id FROM user WHERE email = ?";
  db.query(query, [sanitizedEmail], (err, results) => {
    if (err) return res.status(500).json({ message: "Server error." });

    if (results.length > 0) {
      const userId = results[0].id;
      console.log(
        "Email found in DB, reset email has been sent. : ${email} (User ID: ${userId})"
      );
      logger.info(
        "Password reset requested: email found in DB, reset email sent",
        {
          email: sanitizedEmail,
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
            email: sanitizedEmail,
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
};

exports.resetPassword = async (req, res) => {
  const { token, newPassword, confirmPassword } = req.body;

  // Validation checks
  if (!token || !newPassword || !confirmPassword) {
    return res.status(400).json({ message: "All fields are required." });
  }

  if (typeof token !== 'string' || typeof newPassword !== 'string' || typeof confirmPassword !== 'string') {
    return res.status(400).json({ message: "Invalid input format." });
  }

  if (token.length > 500 || newPassword.length > 64 || confirmPassword.length > 64) {
    return res.status(400).json({ message: "Input too long." });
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
            logger.warn("Password reset rejected due to reuse", {
              userId,
              email,
              ip: req.ip,
            });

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
};

exports.verifyEmail = (req, res) => {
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
};

exports.resendVerification = (req, res) => {
  const { email } = req.body;

  // Validate: must be SIT email (7-digit number)
  const sitEmailRegex = /^\d{7}@sit\.singaporetech\.edu\.sg$/;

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
};

exports.verifyToken = (req, res) => {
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
    } catch {
      // silent fail – keep email = "unknown"
    }


  if (!token) {
    logger.warn("Token verification failed: missing token", { ip: req.ip, email, });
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
};

exports.me = (req, res) => {
  res.json(req.user); // or enrich with DB data if needed
};
