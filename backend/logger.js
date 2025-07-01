const winston = require("winston");
const DailyRotateFile = require("winston-daily-rotate-file");
const mysql = require("mysql2");

const db = mysql.createConnection({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  port: process.env.DB_PORT,
});

const customFormat = winston.format.printf(({ level, message, timestamp, ...meta }) => {
  // Extract known fields
  const userId = meta.userId || null;
  const ip = meta.ip || null;
  const email = meta.email || null;
  const socketId = meta.socketId || null;

  // Remove them from meta so metadata doesn't duplicate them
  delete meta.userId;
  delete meta.ip;
  delete meta.email;
  delete meta.socketId;

  const query = `INSERT INTO app_logs (timestamp, level, message, user_id, ip_address, email, socketId)
               VALUES (?, ?, ?, ?, ?, ?, ?)`;

db.query(query, [
  new Date().toLocaleString("sv-SE", {
  timeZone: "Asia/Singapore",
  hour12: false
}).replace("T", " "),
  level,
  message,
  userId,
  ip,
  email,
  socketId,
]);

  return JSON.stringify({
    level,
    message,
    userId,
    ip,
    email,
    socketId,
    ...meta,
    timestamp,
  });
});


const logger = winston.createLogger({
  level: "info",
  format: winston.format.combine(
    winston.format.timestamp(),
    customFormat
  ),
  transports: [
    new DailyRotateFile({
      filename: "logs/app-%DATE%.log",
      datePattern: "YYYY-MM-DD",
      maxFiles: "90d",
    }),
    new winston.transports.File({ filename: "logs/error.log", level: "error" }),
  ],
});

module.exports = logger;
