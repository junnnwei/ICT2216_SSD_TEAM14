const express = require('express');
const logger = require("./logger");
const { FRONTEND_BASE_URL } = require("./config");
const app = express();
const helmet = require("helmet");
const cors = require("cors");
const cookieParser = require("cookie-parser");

// Middleware and routes
app.use(express.json({ limit: "10mb" }));

// Trust Proxy
app.set("trust proxy", "loopback"); 
app.disable("x-powered-by");

// Helmet
app.use(helmet());
app.use(
  helmet.contentSecurityPolicy({
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "https:"],
      imgSrc: ["'self'", "data:"],
      objectSrc: ["'none'"],
      upgradeInsecureRequests: [],
    },
  })
);

// CORS
app.use(
  cors({
    origin: FRONTEND_BASE_URL,
    credentials: true,
  })
);

// Cookie Parser
app.use(cookieParser());

// Global error handler for uncaught backend exceptions
app.use((err, req, res, next) => {
  logger.error("Unhandled error occurred", {
    error: err.message,
    stack: err.stack,
    path: req.originalUrl,
    ip: req.ip,
  });
  res.status(500).send("Internal Server Error");
});

app.get('/', (req, res) => {
  res.json({ message: 'Welcome to the backend!' });
});

module.exports = app;
