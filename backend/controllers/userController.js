const db = require("../dbConnection");
const bcrypt = require("bcrypt");
const { pwnedPassword } = require("hibp");
const logger = require("../logger");

const ComplexPasswordRegex = /^.{8,64}$/;
const saltRounds = 10;

exports.getUserPublicKey = (req, res) => {
  const userId = req.params.id;

  // Input validation
  if (!userId) {
    return res.status(400).json({ error: "User ID is required" });
  }

  if (!/^\d+$/.test(userId)) {
    return res.status(400).json({ error: "Invalid user ID format" });
  }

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

  // Input Validation
  if (!username || typeof username !== "string") {
    return res
      .status(400)
      .json({ error: "Missing or invalid username parameter." });
  }

  if (username.length > 50) {
    return res
      .status(400)
      .json({ error: "Username must be 50 characters or fewer." });
  }
  if (username.length < 1) {
    return res
      .status(400)
      .json({ error: "Username must be at least 1 characters." });
  }

  // Format validation
  const allowedUsername = /^\w{1,50}$/;
  if (!allowedUsername.test(username)) {
    return res.status(400).json({
      error:
        "Username can only contain letters, numbers, and underscores (1-50 characters).",
    });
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

  // Input Validation
  if (!email || typeof email !== "string") {
    return res
      .status(400)
      .json({ error: "Missing or invalid email parameter." });
  }

  // Length validation (matching authController)
  if (email.length > 32) {
    return res
      .status(400)
      .json({ error: "Email must be 32 characters or fewer." });
  }

  // Format validation (matching authController - SIT email format)
  const emailRegex = /^\d{7}@sit\.singaporetech\.edu\.sg$/;
  if (!emailRegex.test(email.trim().toLowerCase())) {
    return res.status(400).json({
      error: "Email must be in format: 7digits@sit.singaporetech.edu.sg",
    });
  }

  const query = "SELECT id FROM user WHERE email = ?";
  db.query(query, [email.trim().toLowerCase()], (err, results) => {
    if (err) {
      return res.status(500).json({ error: "Database error." });
    }
    res.json({ exists: results.length > 0 });
  });
};

exports.getUserInfoById = (req, res) => {
  const { id } = req.params;

  // Input Validation
  if (!id || isNaN(parseInt(id)) || parseInt(id) <= 0) {
    return res.status(400).json({ error: "Invalid user ID" });
  }

  const query = "SELECT * FROM user WHERE id = ?";
  db.query(query, [parseInt(id)], (err, results) => {
    if (err) return res.status(500).send(err);
    if (results.length === 0) return res.status(404).send("User not found");
    res.json(results[0]);
  });
};

exports.updateDisplayName = (req, res) => {
  const { id } = req.params;
  const { display_name: newDisplayName } = req.body;

  // Input Validation
  if (!id || isNaN(parseInt(id)) || parseInt(id) <= 0) {
    return res.status(400).json({ error: "Invalid user ID" });
  }

  if (!newDisplayName || typeof newDisplayName !== "string") {
    return res
      .status(400)
      .json({ error: "Display name is required and must be a string." });
  }

  // Validate display name length and content (matching authController)
  const trimmedDisplayName = newDisplayName.trim();
  if (trimmedDisplayName.length > 50) {
    return res
      .status(400)
      .json({ error: "Display name must be 50 characters or fewer." });
  }
  if (trimmedDisplayName.length < 1) {
    return res.status(400).json({ error: "Display name cannot be empty." });
  }

  // Format validation (matching authController)
  const displayNameRegex = /^\w{1,50}$/;
  if (!displayNameRegex.test(trimmedDisplayName)) {
    return res.status(400).json({
      error: "Display name contains invalid characters.",
    });
  }

  const sanitizedDisplayName = trimmedDisplayName; // Already validated format, no need for extra sanitization

  // Step 1: Get current display name and email
  const selectQuery = "SELECT display_name, email FROM user WHERE id = ?";
  db.query(selectQuery, [parseInt(id)], (err1, result1) => {
    if (err1 || result1.length === 0)
      return res.status(500).send(err1 || "User not found");

    const oldDisplayName = result1[0].display_name || "unknown";
    const email = result1[0].email || "unknown";

    // Step 2: Update the display name
    const updateQuery = "UPDATE user SET display_name = ? WHERE id = ?";
    db.query(updateQuery, [sanitizedDisplayName, parseInt(id)], (err2) => {
      if (err2) return res.status(500).send(err2);

      // Step 3: Log the change
      logger.info(
        `User display name updated from "${oldDisplayName}" to "${sanitizedDisplayName}"`,
        {
          userId: parseInt(id),
          email,
          ip: req.ip,
        }
      );

      res.send({ success: true });
    });
  });
};

exports.updatePremiumStatus = (req, res) => {
  const { id } = req.params;
  const { is_premium } = req.body;

  // Input validation
  if (!id || isNaN(parseInt(id)) || parseInt(id) <= 0) {
    return res.status(400).json({ error: "Invalid user ID" });
  }

  if (typeof is_premium !== "boolean") {
    return res
      .status(400)
      .json({ error: "is_premium must be a boolean value" });
  }

  const query = "UPDATE user SET is_premium = ? WHERE id = ?";
  db.query(query, [is_premium, parseInt(id)], (err, result) => {
    if (err) return res.status(500).send(err);

    db.query(
      "SELECT email FROM user WHERE id = ?",
      [parseInt(id)],
      (err2, result2) => {
        const email = result2?.[0]?.email || "unknown";

        logger.info("User premium status updated", {
          userId: parseInt(id),
          email,
          newStatus: is_premium,
          ip: req.ip,
        });

        res.send({ success: true });
      }
    );
  });
};

exports.updateProfileImage = (req, res) => {
  const { id } = req.params;
  const { profile_image } = req.body;

  // Input validation
  if (!id || isNaN(parseInt(id)) || parseInt(id) <= 0) {
    return res.status(400).json({ error: "Invalid user ID" });
  }

  if (!profile_image || typeof profile_image !== "string") {
    return res
      .status(400)
      .json({ error: "Profile image is required and must be a string" });
  }

  // Validate profile image size (assuming base64 encoded image)
  if (profile_image.length > 1000000) {
    // 1MB limit for base64 encoded image
    return res
      .status(400)
      .json({ error: "Profile image is too large (max 1MB)" });
  }

  const query = "UPDATE user SET profile_image = ? WHERE id = ?";
  db.query(query, [profile_image, parseInt(id)], (err, result) => {
    if (err) return res.status(500).send(err);

    db.query(
      "SELECT email FROM user WHERE id = ?",
      [parseInt(id)],
      (err2, result2) => {
        const email = result2?.[0]?.email || "unknown";

        logger.info("User profile image updated", {
          userId: parseInt(id),
          email,
          ip: req.ip,
        });

        res.send({ success: true });
      }
    );
  });
};

exports.changePassword = (req, res) => {
  const userId = req.user.id;
  const { oldPassword, newPassword } = req.body;
  // Input validation (consistent with authController standards)
  if (!oldPassword || !newPassword) {
    return res.status(400).json({ success: false, message: "Missing fields." });
  }

  // Type validation
  if (typeof oldPassword !== "string" || typeof newPassword !== "string") {
    return res
      .status(400)
      .json({ success: false, message: "Invalid input format." });
  }

  // Length validation (matching authController)
  if (oldPassword.length > 64) {
    return res.status(400).json({
      success: false,
      message: "Old password must be 64 characters or fewer.",
    });
  }

  if (newPassword.length < 8 || newPassword.length > 64) {
    return res.status(400).json({
      success: false,
      message: "New password must be at least 8 characters (max 64).",
    });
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

      // Password validation (matching authController standards)
      if (!ComplexPasswordRegex.test(newPassword)) {
        return res.status(400).json({
          success: false,
          message: "New password must be 8-64 characters.",
        });
      }

      // Password strength validation (matching authController)
      const strongPasswordRegex =
        /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/;
      if (!strongPasswordRegex.test(newPassword)) {
        logger.info("Password change with weak password", {
          userId,
          email: user.email || "unknown",
          ip: req.ip,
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

  // Enhanced input validation (matching authController standards)
  if (!userId || !oldPassword) {
    return res.status(400).json({ success: false, message: "Missing fields." });
  }

  if (typeof userId !== "number" && typeof userId !== "string") {
    return res
      .status(400)
      .json({ success: false, message: "Invalid user ID format." });
  }

  if (typeof oldPassword !== "string") {
    return res
      .status(400)
      .json({ success: false, message: "Invalid password format." });
  }

  // Password length validation (matching authController)
  if (oldPassword.length > 64) {
    return res.status(400).json({
      success: false,
      message: "Password must be 64 characters or fewer.",
    });
  }

  if (oldPassword.length < 1) {
    return res
      .status(400)
      .json({ success: false, message: "Password cannot be empty." });
  }

  const parsedUserId = parseInt(userId);
  if (isNaN(parsedUserId) || parsedUserId <= 0) {
    return res
      .status(400)
      .json({ success: false, message: "Invalid user ID." });
  }

  // Bcrypt Update: 4/6/25
  const checkQuery = "SELECT password FROM user WHERE id = ?";
  db.query(checkQuery, [parsedUserId], (err, results) => {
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

  // Input validation
  if (!q || typeof q !== "string") {
    return res
      .status(400)
      .json({ error: "Search query is required and must be a string" });
  }

  const trimmedQuery = q.trim();
  if (trimmedQuery.length < 1 || trimmedQuery.length > 50) {
    return res
      .status(400)
      .json({ error: "Search query must be 1-50 characters long" });
  }

  const allowedPattern = /^\w{1,50}$/;
  if (!allowedPattern.test(trimmedQuery)) {
    return res
      .status(400)
      .json({ error: "Search query contains invalid characters" });
  }

  // Sanitize search term to prevent potential issues
  const sanitizedQuery = trimmedQuery.replace(/[%_\\]/g, "\\$&");

  const query = `
       SELECT id, username, display_name, profile_image
    FROM user
    WHERE (username LIKE ? OR display_name LIKE ?)
      AND (user_role_id IS NULL OR user_role_id !== '2')
    `;
  const searchTerm = `%${sanitizedQuery}%`;
  db.query(query, [searchTerm, searchTerm], (err, results) => {
    if (err) return res.status(500).send(err);
    res.json(results);
  });
};
