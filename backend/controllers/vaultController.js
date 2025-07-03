const db = require("../dbConnection");
const logger = require("../logger");

const vault_lock_threshold = 3;
const vault_lock_window = 5;
const vault_lock_duration = 60;

function vaultLockCondition(userId) {
  return new Promise((resolve, reject) => {
    const timeframeMinutes = vault_lock_window;
    console.log(
      `[Vault Lock Check] Checking attempts in last ${timeframeMinutes} minutes for userId ${userId}`
    );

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
        const vault_lockout_expiry = new Date(
          Date.now() + vault_lock_duration * 60 * 1000
        );

        db.query(
          "UPDATE user SET vault_lockout_expiry = ? WHERE id = ?",
          [vault_lockout_expiry, userId],
          (err2) => {
            if (err2) return reject(err2);
            console.log(
              `[Vault LOCKED] UserId ${userId} locked until ${vault_lockout_expiry}`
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

exports.checkVaultExists = (req, res) => {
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
};

exports.saveVaultToDb = (req, res) => {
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
      db.query(
        "SELECT email FROM user WHERE id = ?",
        [userId],
        (err, result) => {
          const userEmail = result?.[0]?.email || "unknown";

          logger.warn("Invalid or malformed vault blob", {
            userId,
            email: userEmail,
            ip: req.ip,
          });

          return res
            .status(400)
            .json({ message: "Invalid or malformed vault blob." });
        }
      );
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
        db.query(
          "SELECT email FROM user WHERE id = ?",
          [userId],
          (err2, result2) => {
            const userEmail = result2?.[0]?.email || "unknown";

            logger.info("Vault saved", {
              userId,
              email: userEmail,
              ip: req.ip,
            });

            res.json({ message: "Vault saved successfully." });
          }
        );
      }
    );
  } catch (error) {
    console.error("Error saving vault:", error);
    res.status(500).json({ message: "Internal server error." });
  }
};

exports.logFailedVaultAttempts = async (req, res) => {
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
          const minutesLeft = Math.ceil(
            (new Date(lockoutExpiry) - new Date()) / 60000
          );
          const durationText =
            minutesLeft >= 60
              ? `${Math.floor(minutesLeft / 60)} hour(s)`
              : `${minutesLeft} minute(s)`;

          return res.status(403).json({
            message: `Vault access locked due to multiple failed attempts. Try again in ${durationText} (at ${new Date(
              lockoutExpiry
            ).toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            })}).`,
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
};

exports.clearFailedVaultAttempts = (req, res) => {
  const userId = req.user.id;
  const clearAttempts = "DELETE FROM vault_attempts WHERE user_id = ?";
  const resetLockout =
    "UPDATE user SET vault_lockout_expiry = NULL WHERE id = ?";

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

      console.log(
        `[VAULT CLEARED] Reset vault failed attempts for user ID ${userId}`
      );
      return res.status(200).json({ message: "Vault unlocked successfully." });
    });
  });
};

exports.obtainSelfPublicKey = (req, res) => {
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
};

exports.retrieveBlob = (req, res) => {
  if (!req.user) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  const userId = req.user.id;
  const queryUser =
    "SELECT vault_lockout_expiry, vault_blob FROM user WHERE id = ?";

  db.query(queryUser, [userId], async (err, results) => {
    if (err || results.length === 0) {
      return res.status(500).json({ message: "User lookup failed." });
    }

    const lockoutExpiry = results[0].vault_lockout_expiry;

    if (lockoutExpiry && new Date(lockoutExpiry) > new Date()) {
      const minutesLeft = Math.ceil(
        (new Date(lockoutExpiry) - new Date()) / 60000
      );
      const durationText =
        minutesLeft >= 60
          ? `${Math.floor(minutesLeft / 60)} hour(s)`
          : `${minutesLeft} minute(s)`;
      return res.status(403).json({
        message: `Vault access locked. Try again in ${durationText} (at ${new Date(
          lockoutExpiry
        ).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}).`,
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

        // if (results.length === 0) {
        //   return res.status(404).json({ message: "Vault not found" });
        // }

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
  // });
};
