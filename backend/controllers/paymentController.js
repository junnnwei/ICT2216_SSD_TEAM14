const db = require("../dbConnection");
const Stripe = require("stripe");
const stripe = Stripe(process.env.STRIPE_SECRET_KEY);
const logger = require("../logger");
const { FRONTEND_BASE_URL } = require("../config");

const priceKey = process.env.STRIPE_PRICE_KEY;
exports.createCheckoutSession = async (req, res) => {
  try {

    if (!req.user?.id) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const userId = req.user.id;
    const session = await stripe.checkout.sessions.create({
      payment_method_types: ["card"],
      line_items: [
        {
          price: priceKey,
          quantity: 1,
        },
      ],
      mode: "payment",
      success_url: `${FRONTEND_BASE_URL}/payment-success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${FRONTEND_BASE_URL}/vault-unlock`,
      metadata: { userId: userId.toString() },
    });

    db.query("SELECT email FROM user WHERE id = ?", [userId], (err2, result2) => {
      const email = result2?.[0]?.email || "unknown";

      logger.info("Stripe checkout session created", {
        userId,
        email,
        sessionId: session.id,
        ip: req.ip,
      });

      res.json({ url: session.url });
    });

  } catch (error) {
    logger.error("Stripe checkout session failed", {
      error: error.message,
      stack: error.stack,
      ip: req.ip,
      userId: req.user?.id || "unknown",
      email: req.user?.email || "unknown",
    });

    res.status(500).json({ error: error.message });
  }
};

exports.verifyPayment = async (req, res) => {
  try {

    if (!req.user?.id) {
      return res.status(401).json({ error: "Unauthorized" });
    }
    
    const { sessionId } = req.body;
    const userId = req.user.id;

    if (!sessionId) {
      return res.status(400).json({ error: "Session ID is required" });
    }

    // Retrieve the session from Stripe
    const session = await stripe.checkout.sessions.retrieve(sessionId);

    // Check if payment was successful and matches the user
    if (
      session.payment_status === "paid" &&
      session.metadata.userId === userId.toString()
    ) {
      // Update user's premium status in database
      const updateQuery = "UPDATE user SET is_premium = TRUE WHERE id = ?";
      db.query(updateQuery, [userId], (err, result) => {
        if (err) {
          console.error("Failed to update premium status:", err);
          const email = req.user?.email || "unknown";

            logger.error(
              "Failed to update premium status after payment verification",
              {
                error: err,
                userId,
                email,
                sessionId,
              }
            );

          return res
            .status(500)
            .json({ error: "Failed to update premium status" });
        }
        
        const email = req.user?.email || "unknown";
        
        logger.info("Premium status updated after payment verification", {
          userId,
          email,
          sessionId,
          amount: session.amount_total,
        });

        res.json({
          success: true,
          message: "Premium status updated successfully",
        });
      });
    } else {
      res
        .status(400)
        .json({ error: "Payment not completed or invalid session" });
    }
  } catch (error) {
    console.error("Payment verification failed:", error);

    logger.error("Payment verification error", {
      error: error.message,
      userId: req.user?.id || "unknown",
      email: req.user?.email || "unknown",
      ip: req.ip,
    });

    res.status(500).json({ error: "Payment verification failed" });
  }
};

exports.purchaseFeature = (req, res) => {
  const { user_id, feature_id } = req.body;
  const query = `
    INSERT INTO user_features (user_id, feature_id, purchased_at)
    VALUES (?, ?, NOW())
  `;
  db.query(query, [user_id, feature_id], (err, result) => {
    if (err) return res.status(500).send(err);

    db.query("SELECT email FROM user WHERE id = ?", [user_id], (err2, result2) => {
      const email = result2?.[0]?.email || "unknown";

      logger.info("Feature purchased", {
        userId: user_id,
        email,
        featureId: feature_id,
        ip: req.ip,
      });

      res.send({ id: result.insertId });
    });
  });
};
