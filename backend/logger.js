const winston = require("winston");
const DailyRotateFile = require('winston-daily-rotate-file');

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
    new DailyRotateFile({
      filename: 'logs/app-%DATE%.log',
      datePattern: 'YYYY-MM-DD',
      maxFiles: '90d' // keep logs for 90 days
    }),
    new winston.transports.File({ filename: "logs/error.log", level: "error" }),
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
