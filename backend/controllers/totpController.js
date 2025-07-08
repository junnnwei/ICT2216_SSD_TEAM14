const db = require("../dbConnection");
const speakeasy = require("speakeasy");
const jwt = require("jsonwebtoken");
const { v4: uuidv4 } = require("uuid");
const redis = require("../redis");
const logger = require("../logger");
const crypto = require("crypto");

const SECUREFLAG = process.env.SECURE;
const totp_lock_threshold = 3;
const totp_lock_window = 5;
const totp_lock_duration = 60;

// Utility function to generate a CSRF token
const generateCsrfToken = () => {
  return crypto.randomBytes(32).toString("hex");
};

// Utility function to normalize IP addresses for development
// This is useful for local development where IPv6 localhost (::1) needs to be treated as 127.0.0.1
const normalizeIp = (ip) => {
  if (ip === "::1") return "127.0.0.1";
  return ip;
};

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
      console.log(
        `[TOTP Lock Check] UserID: ${userId}, Count: ${results[0].failedCount}`
      );

      if (results[0].failedCount >= totp_lock_threshold) {
        const lockout_expiry = new Date(
          Date.now() + totp_lock_duration * 60 * 1000
        );
        db.query(
          "UPDATE user SET totp_lockout_expiry = ? WHERE id = ?",
          [lockout_expiry, userId],
          (err2) => {
            if (err2) return reject(err2);
            console.log(
              `[TOTP LOCK TRIGGERED] Locking user ID ${userId} for ${totp_lock_duration} minutes`
            );
            resolve(true);
          }
        );
      } else {
        resolve(false);
      }
    });
  });
}

// Clear failed TOTP attempts after success
function clearTotpFailedAttempts(userId) {
  const query = "DELETE FROM totp_attempts WHERE user_id = ?";
  db.query(query, [userId], (err) => {
    if (err)
      console.error(
        `[TOTP CLEAR ERROR] Could not clear attempts for user ${userId}`,
        err
      );
    else
      console.log(
        `[TOTP CLEARED] Reset failed totp attempts for user ${userId}`
      );
  });
}

// Log failed TOTP attempts
function logTotpFailedAttempt(userId, ip) {
  const query = "INSERT INTO totp_attempts (user_id, ip) VALUES (?, ?)";
  db.query(query, [userId, ip], (err) => {
    if (err) console.error("[TOTP LOG ERROR] Failed to record attempt:", err);
    else console.log(`[TOTP LOGGED FAIL] UserID ${userId} from IP ${ip}`);
  });
}

exports.totpSetup = (req, res) => {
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
};

exports.totpStatus = (req, res) => {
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
};

exports.totpVerify = (req, res) => {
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
};

exports.totpVerifyLogin = (req, res) => {
  const authHeader = req.headers.authorization;
  const token = authHeader && authHeader.split(" ")[1];
  const userToken = req.body.token;

  const userIP = req.ip; // for deployment req.headers["x-forwarded-for"] || req.connection.remoteAddress;
  const userIp = normalizeIp(userIP);

  if (!token || !userToken) {
    return res.status(400).json({ message: "Missing TOTP token." });
  }

  if (!/^\d{6}$/.test(userToken)) {
    return res
      .status(400)
      .json({ message: "Invalid TOTP format. Must be a 6-digit number." });
  }

  jwt.verify(token, process.env.JWT_SETUP_SECRET, (err, decoded) => {
    if (err || decoded.purpose !== "totp_login") {
      return res
        .status(403)
        .json({ message: "Invalid or expired TOTP login token." });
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
          const totpminutesLeft = Math.ceil(
            (new Date(totplockExpiry) - new Date()) / 60000
          );
          const totpdurationText =
            totpminutesLeft >= 60
              ? `${Math.floor(totpminutesLeft / 60)} hour(s)`
              : `${totpminutesLeft} minute(s)`;
          return res.status(403).json({
            message: `Account locked. Too many TOTP failures. Try again in ${totpdurationText} (at ${new Date(
              totplockExpiry
            ).toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            })}).`,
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
              const refreshTokenExpirySeconds = rememberMe
                ? 7 * 24 * 60 * 60
                : 60 * 60; // 7 days or 1 hour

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
              await redis.set(
                `refresh:${jti}`,
                JSON.stringify({ userId, rememberMe, userIp }),
                { EX: refreshTokenExpirySeconds }
              );
              // Store CSRF token in Redis for tracking
              const csrfToken = generateCsrfToken();
              await redis.set(`csrf:${jti}`, csrfToken, { EX: refreshTokenExpirySeconds });
              
              // Log the successful login
              console.log("CSRF token stored in Redis:", csrfToken);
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
                maxAge: 1 * 1000,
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
                csrf_token: csrfToken,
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
};
