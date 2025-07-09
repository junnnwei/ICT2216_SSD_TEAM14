const db = require("../dbConnection");
const { MAX_ALLOWED_CONTENT_LENGTH } = require("../config");

exports.sendMessage = (req, res) => {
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

  // Validate: Ciphertext length (since it is E2EE, client only sends ciphertext, so we can only check ciphertext length)
  if (content.length > MAX_ALLOWED_CONTENT_LENGTH) {
    return res.status(400).send({ error: "Content ciphertext is too long." });
  }

  // Validate: TEXT only, capped at 65000 bytes
  if (content_type_id === 1 && content.length > 65000) {
    return res.status(400).json({ error: "Text message too large" });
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
      res.send({ id: result.insertId });
    }
  );
};

exports.getChatsByUserId = (req, res) => {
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
    if (err) {
      return res.status(500).json([]); // Always return array, even on error
    }

    if (!Array.isArray(results)) {
      return res.json([]); // Fallback for corrupted DB driver behavior
    }
    
    res.json(results); // Normal path
  });
};

exports.getMessagesByChatId = (req, res) => {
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
};

exports.createChat = (req, res) => {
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
};
