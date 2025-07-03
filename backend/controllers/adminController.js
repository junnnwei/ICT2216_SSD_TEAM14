const db = require("../dbConnection");

exports.adminLog = (req, res) => {
  const { startDate, endDate } = req.query;

  const ninetyDaysAgo = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
  const parsedStart = startDate ? new Date(startDate) : null;
  const parsedEnd = endDate ? new Date(endDate + "T23:59:59") : null;

  const queries = [];

  console.log("🟨 Requested log range:", startDate, "to", endDate);
  console.log("🟧 90-day cutoff:", ninetyDaysAgo.toISOString());

  // Case 1: Mixed archive + recent
  if (
    parsedStart &&
    parsedStart < ninetyDaysAgo &&
    (!parsedEnd || parsedEnd >= ninetyDaysAgo)
  ) {
    console.log("🔁 Fetching from both app_logs_archive AND app_logs");

    queries.push({
      sql: `SELECT * FROM app_logs_archive WHERE timestamp >= ?${
        parsedEnd ? " AND timestamp <= ?" : ""
      }`,
      values: parsedEnd ? [parsedStart, parsedEnd] : [parsedStart],
    });

    queries.push({
      sql: `SELECT * FROM app_logs WHERE timestamp >= ?${
        parsedEnd ? " AND timestamp <= ?" : ""
      }`,
      values: parsedEnd ? [ninetyDaysAgo, parsedEnd] : [ninetyDaysAgo],
    });
  }

  // Case 2: Archive only
  else if (parsedStart && parsedStart < ninetyDaysAgo) {
    console.log("📦 Fetching only from app_logs_archive");

    queries.push({
      sql: `SELECT * FROM app_logs_archive WHERE timestamp >= ?${
        parsedEnd ? " AND timestamp <= ?" : ""
      }`,
      values: parsedEnd ? [parsedStart, parsedEnd] : [parsedStart],
    });
  }

  // Case 3: Recent only
  else {
    console.log("🟢 Fetching only from app_logs");

    const conditions = [];
    const values = [];

    if (parsedStart) {
      conditions.push("timestamp >= ?");
      values.push(parsedStart);
    }
    if (parsedEnd) {
      conditions.push("timestamp <= ?");
      values.push(parsedEnd);
    }

    const where =
      conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

    queries.push({
      sql: `SELECT * FROM app_logs ${where}`,
      values,
    });
  }

  // Execute queries and merge results
  const results = [];
  let completed = 0;

  queries.forEach(({ sql, values }) => {
    console.log("📝 Executing:", sql);
    console.log("📦 With values:", values);

    db.query(sql, values, (err, rows) => {
      if (err) {
        console.error("❌ Query failed:", err);
        return res.status(500).json({ error: "Failed to fetch logs" });
      }

      results.push(...rows);
      completed++;

      if (completed === queries.length) {
        results.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
        console.log(`✅ Returning ${results.length} total log(s)`);
        res.json({ logs: results });
      }
    });
  });
};
