// 1 Jul 25: WebSocket currently increased to 5MB max limit of CIPHERTEXT (blown up ~66% from base plaintext), this limit is required to not break WebSocket and DB Storage
const MAX_ALLOWED_CONTENT_LENGTH = 4500000; // ~4.2MB, do not confuse this with MAX_RECOMMENDED_CONTENT_LENGTH on frontend, it refers to different things

const FRONTEND_BASE_URL =
  process.env.FRONTEND_ORIGIN || "http://localhost:3000";

module.exports = {
  MAX_ALLOWED_CONTENT_LENGTH,
  FRONTEND_BASE_URL,
};
