const axios = require("axios");
const { expect } = require("chai");

const BASE_URL = "http://localhost:5000";

describe("Ban A User Test", () => {
  let senderToken;
  let senderId;
  let receiverId;

  // Admin login & bypass Turnstile for testing before running tests
  before(async () => {
    const senderLogin = await axios.post(`${BASE_URL}/login`, {
      email: "1234567@sit.singaporetech.edu.sg",
      password: "TengTeng123!",
      turnstileToken: "BYPASS_TEST",
    });
    senderToken = senderLogin.data.token;
    senderId = senderLogin.data.userId;

    // Target user to ban/unban
    const allUsers = await axios.get(`${BASE_URL}/users`);
    const receiver = allUsers.data.find(
      (u) => u.email === "1231231@sit.singaporetech.edu.sg"
    );
    if (!receiver) throw new Error("Receiver not found");
    receiverId = receiver.id;
  });

  // Test cases after logging in as admin

  // Normal user login
  it("should return 403 if user is not an admin", async () => {
    try {
      await axios.put(
        `${BASE_URL}/user/${receiverId}/ban`,
        {},
        { headers: { Authorization: `Bearer ${senderToken}` } }
      );
    } catch (err) {
      expect(err.response.status).to.equal(403);
      expect(err.response.data).to.equal(
        "You are not authorized to perform this action."
      );
    }
  });
  it("should ban the user successfully", async () => {
    const banRes = await axios.put(
      `${BASE_URL}/user/${receiverId}/ban`,
      {},
      { headers: { Authorization: `Bearer ${senderToken}` } }
    );

    expect(banRes.status).to.equal(200);
    expect(banRes.data).to.have.property("success", true);
  });

  it("should unban the user successfully", async () => {
    const unbanRes = await axios.put(
      `${BASE_URL}/user/${receiverId}/unban`,
      {},
      { headers: { Authorization: `Bearer ${senderToken}` } }
    );

    expect(unbanRes.status).to.equal(200);
    expect(unbanRes.data).to.have.property("success", true);
  });
});
