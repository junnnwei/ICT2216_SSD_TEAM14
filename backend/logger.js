const winston = require("winston");

const customFormat = winston.format.printf(({ level, message, timestamp, ...meta }) => {
  // Create the ordered base structure
  const logEntry = {
    level,
    message,
    ...meta,  // Includes userId, ip, email, etc.
    timestamp
  };
  return JSON.stringify(logEntry);
});

const logger = winston.createLogger({
  level: "info",
  format: winston.format.combine(
    winston.format.timestamp(),
    customFormat
  ),
  transports: [
    new winston.transports.File({ filename: "logs/error.log", level: "error" }),
    new winston.transports.File({ filename: "logs/combined.log" }),
  ],
});

// Remove or comment this out if you don't want terminal logs
// if (process.env.NODE_ENV !== "production") {
//   logger.add(
//     new winston.transports.Console({
//       format: winston.format.combine(
//         winston.format.colorize(),
//         customFormat
//       )
//     })
//   );
// }

module.exports = logger;
