
const jwt = require("jsonwebtoken");
const redis = require("./redis"); // Adjust the path as necessary
require("dotenv").config(); // Ensure environment variables are loaded

const logoutHelper = async (req, res) => {
  console.log("Logging out user...");
  const refreshToken = req.cookies?.refresh_token;

  if (refreshToken) {
    try {
      const decoded = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET);
      const jti = decoded.jti;

      if (jti) {
        await redis.del(`refresh:${jti}`);
        await redis.del(`csrf:${jti}`);
        console.log(`Logged out and cleared Redis keys for jti: ${jti}`);
      }
    } catch (err) {
      console.warn("Invalid refresh token during logout:", err.message);
    }
  }

  res.clearCookie("access_token", {
    httpOnly: true,
    secure: true,
    sameSite: "Strict",
  });
  res.clearCookie("refresh_token", {
    httpOnly: true,
    secure: true,
    sameSite: "Strict",
  });

  return res.redirect("/login"); // Redirect to login page
   // Redirect to login page
};

module.exports = { logoutHelper };