const db = require("../dbConnection");
const logger = require("../logger");

exports.adminLog = (req, res) => {
  const { startDate, endDate } = req.query;

  const ninetyDaysAgo = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
  const parsedStart = startDate ? new Date(startDate) : null;
  const parsedEnd = endDate ? new Date(endDate + "T23:59:59") : null;

  const queries = [];

  console.log("🟨 Requested log range:", startDate, "to", endDate);
  console.log("🟧 90-day cutoff:", ninetyDaysAgo.toISOString());

  // Case 1: Mixed archive + recent
  if (
    parsedStart &&
    parsedStart < ninetyDaysAgo &&
    (!parsedEnd || parsedEnd >= ninetyDaysAgo)
  ) {
    console.log("🔁 Fetching from both app_logs_archive AND app_logs");

    queries.push({
      sql: `SELECT * FROM app_logs_archive WHERE timestamp >= ?${
        parsedEnd ? " AND timestamp <= ?" : ""
      }`,
      values: parsedEnd ? [parsedStart, parsedEnd] : [parsedStart],
    });

    queries.push({
      sql: `SELECT * FROM app_logs WHERE timestamp >= ?${
        parsedEnd ? " AND timestamp <= ?" : ""
      }`,
      values: parsedEnd ? [ninetyDaysAgo, parsedEnd] : [ninetyDaysAgo],
    });
  }

  // Case 2: Archive only
  else if (parsedStart && parsedStart < ninetyDaysAgo) {
    console.log("📦 Fetching only from app_logs_archive");

    queries.push({
      sql: `SELECT * FROM app_logs_archive WHERE timestamp >= ?${
        parsedEnd ? " AND timestamp <= ?" : ""
      }`,
      values: parsedEnd ? [parsedStart, parsedEnd] : [parsedStart],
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

    const where =
      conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

    queries.push({
      sql: `SELECT * FROM app_logs ${where}`,
      values,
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

exports.deleteUser = (req, res) => {
  const { id } = req.params;

  // 0: Get user email before deleting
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
      (err1) => {
        if (err1) {
          console.error("Failed to delete messages:", err1.message);
          return res.status(500).send({ success: false, error: err1.message });
        }

        // 2. Delete chats
        db.query(
          "DELETE FROM chat WHERE user1_id = ? OR user2_id = ?",
          [id, id],
          (err2) => {
            if (err2) {
              console.error("Failed to delete chats:", err2.message);
              return res
                .status(500)
                .send({ success: false, error: err2.message });
            }

            // 3. Delete friendships
            db.query(
              "DELETE FROM friend WHERE user1_id = ? OR user2_id = ?",
              [id, id],
              (err3) => {
                if (err3) {
                  console.error("Failed to delete friendships:", err3.message);
                  return res
                    .status(500)
                    .send({ success: false, error: err3.message });
                }

                // 4. Delete friend requests
                db.query(
                  "DELETE FROM friend_request WHERE sender_id = ? OR receiver_id = ?",
                  [id, id],
                  (err4) => {
                    if (err4) {
                      console.error(
                        "Failed to delete friend requests:",
                        err4.message
                      );
                      return res
                        .status(500)
                        .send({ success: false, error: err4.message });
                    }

                    // 5. Delete reset tokens
                    db.query(
                      "DELETE FROM reset_tokens WHERE user_id = ?",
                      [id],
                      (err5) => {
                        if (err5) {
                          console.error(
                            "Failed to delete reset tokens:",
                            err5.message
                          );
                          return res
                            .status(500)
                            .send({ success: false, error: err5.message });
                        }

                        // 6. Delete user
                        db.query(
                          "DELETE FROM user WHERE id = ?",
                          [id],
                          (err6, result6) => {
                            if (err6) {
                              console.error(
                                "Failed to delete user:",
                                err6.message
                              );
                              return res
                                .status(500)
                                .send({ success: false, error: err6.message });
                            }

                            if (result6.affectedRows === 0) {
                              return res
                                .status(404)
                                .send({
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
      }
    );
  });
};
