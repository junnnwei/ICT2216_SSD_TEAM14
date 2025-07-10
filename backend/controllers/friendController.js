const db = require("../dbConnection");
const logger = require("../logger");

exports.sendFriendRequest = (req, res) => {
  console.log("✅ POST /friend_requests hit"); // Always prints
  console.log("Request body:", req.body); // Show full payload
  const { sender_id, receiver_id } = req.body;

  // Check if sender and receiver are the same
  if (sender_id === receiver_id) {
    return res
      .status(400)
      .send("You cannot send a friend request to yourself.");
  }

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

              const getReceiverEmailQuery =
                "SELECT email FROM user WHERE id = ?";
              db.query(
                getReceiverEmailQuery,
                [receiver_id],
                (err3, result3) => {
                  const receiverEmail = result3?.[0]?.email || "unknown";

                  const logMessage = `Friend request sent to ${receiverEmail}`;

                  logger.info(logMessage, {
                    userId: senderId,
                    email: senderEmail,
                    ip: req.ip,
                  });

                  res.send({ id: insertResult.insertId });

                  // Emit socket event to receiver
                  const io = req.app.get("io");

                  const getReceiverSocketQuery = `
  SELECT socket_id FROM active_sessions WHERE user_id = ? AND is_valid = TRUE
`;

                  db.query(
                    getReceiverSocketQuery,
                    [receiver_id],
                    (err4, socketResults) => {
                      if (!err4 && socketResults.length > 0) {
                        const receiverSocket = socketResults[0].socket_id;
                        io.to(receiverSocket).emit("friend_request", {
                          user_id: receiver_id,
                        });
                      }
                    }
                  );
                }
              );
            });
          });
        }
      );
    }
  );
};

exports.getFriendRequestByUser = (req, res) => {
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
};

exports.acceptFriend = (req, res) => {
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
};

exports.removeFriend = (req, res) => {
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
};

exports.cancelFriendRequest = (req, res) => {
  const { sender_id, receiver_id } = req.body;

  const query = `
      DELETE FROM friend_request
      WHERE (sender_id = ? AND receiver_id = ?)
        OR (sender_id = ? AND receiver_id = ?)
    `;

  db.query(
    query,
    [sender_id, receiver_id, receiver_id, sender_id],
    (err, result) => {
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
    }
  );
};

exports.getFriendRequestSentByUser = (req, res) => {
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
};

exports.getAllFriendsOfUser = (req, res) => {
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
};
