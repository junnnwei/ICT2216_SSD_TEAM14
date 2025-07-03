/* Initialize Database Parameters */

const mysql = require("mysql2");
const db = mysql.createConnection({
  user: process.env.DB_USER,
  host: process.env.DB_HOST,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  port: process.env.DB_PORT,
});

db.connect((err) => {
  if (err) {
    console.error("Database connection failed:", err);
    logger.error("Database connection failed", { error: err });
    return;
  }
  console.log("Connected to database.");
  // logger.info("Connected to database.");
});


module.exports = db;