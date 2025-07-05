const db = require("../dbConnection");
const bcrypt = require("bcrypt");
const { pwnedPassword } = require("hibp");
const logger = require("../logger");

const ComplexPasswordRegex = /^.{8,64}$/;
const saltRounds = 10;

exports.getUserPublicKey = (req, res) => {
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
};

exports.checkUsername = (req, res) => {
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
};

exports.checkEmail = (req, res) => {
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
};

exports.getUserInfoById = (req, res) => {
  const { id } = req.params;
  const query = "SELECT * FROM user WHERE id = ?";
  db.query(query, [id], (err, results) => {
    if (err) return res.status(500).send(err);
    if (results.length === 0) return res.status(404).send("User not found");
    res.json(results[0]);
  });
};

exports.updateDisplayName = (req, res) => {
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
};


exports.updatePremiumStatus = (req, res) => {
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
};

exports.updateProfileImage = (req, res) => {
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
};


exports.changePassword = (req, res) => {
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
        logger.warn("Password change failed: breached password", {
          userId,
          email: user.email || "unknown",
          ip: req.ip,
        });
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
};

exports.checkPassword = (req, res) => {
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
};

exports.getAllUsers = (req, res) => {
  const query = "SELECT * FROM user";
  db.query(query, (err, results) => {
    if (err) return res.status(500).send(err);
    res.json(results);
  });
};

exports.getAllUsersWithPagination = (req, res) => {
  const offset = parseInt(req.query.offset) || 0; // Starting index
  const query = "SELECT * FROM user LIMIT 10 OFFSET ?";
  db.query(query, [offset], (err, results) => {
    if (err) return res.status(500).send(err);
    res.json(results);
  });
};

exports.searchUser = (req, res) => {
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
};

exports.banUser = (req, res) => {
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
};

exports.unbanUser = (req, res) => {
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
};

exports.banStatus = (req, res) => {
  const { id } = req.params;
  const query = "SELECT is_banned FROM user WHERE id = ?";
  db.query(query, [id], (err, results) => {
    if (err) return res.status(500).send(err);
    if (results.length === 0) return res.status(404).send("User not found");
    res.json({ is_banned: results[0].is_banned });
  });
};

exports.deleteUser = (req, res) => {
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
};
