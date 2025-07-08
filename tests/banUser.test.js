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
      email: "2300000@sit.singaporetech.edu.sg",
      // password: "Juntest#",
      password: "$2b$10$IMon9il0NGwOiLQOmM0NCeExAiMKxoQE7mG5BjdCUFZgO7TUmgSsK",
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

  // Test #1: Normal user login
  it("should fail if normal user logs in", async () => {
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

  // Test #2: Ban user successfully
  it("should ban the user successfully", async () => {
    const banRes = await axios.put(
      `${BASE_URL}/user/${receiverId}/ban`,
      {},
      { headers: { Authorization: `Bearer ${senderToken}` } }
    );

    expect(banRes.status).to.equal(200);
    expect(banRes.data).to.have.property("success", true);
  });

  // Test #3: Unban user successfully
  it("should unban the user successfully", async () => {
    const unbanRes = await axios.put(
      `${BASE_URL}/user/${receiverId}/unban`,
      {},
      { headers: { Authorization: `Bearer ${senderToken}` } }
    );

    expect(unbanRes.status).to.equal(200);
    expect(unbanRes.data).to.have.property("success", true);
  });

  // Test #4: Unban user successfully
  it("should fail to ban an already banned user", async () => {
    try {
      await axios.put(
        `${BASE_URL}/user/${receiverId}/ban`,
        {},
        { headers: { Authorization: `Bearer ${senderToken}` } }
      );
    } catch (err) {
      expect(err.response.status).to.equal(400);
      expect(err.response.data).to.equal("User is already banned.");
    }
  });

  // Test #5: Unban user successfully
  it("should fail to unban an already unbanned user", async () => {
    try {
      await axios.put(
        `${BASE_URL}/user/${receiverId}/unban`,
        {},
        { headers: { Authorization: `Bearer ${senderToken}` } }
      );
    } catch (err) {
      expect(err.response.status).to.equal(400);
      expect(err.response.data).to.equal("User is not banned.");
    }
  });
});
