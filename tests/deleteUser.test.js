const axios = require("axios");
const { expect } = require("chai");

const BACKEND_URL = "http://localhost:5000";

describe("Admin delete user flow", () => {
  let token;
  let userIdToDelete;

  before(async () => {
    // Login as admin and by pass the token
    const loginRes = await axios.post(`${BACKEND_URL}/login`, {
      email: "1231231@sit.singaporetech.edu.sg",
      password: "TengTeng123!",
      turnstileToken: "BYPASS_TEST",
    });

    token = loginRes.data.token;

    if (!token) throw new Error("Failed to login as admin");

    // Fetch user list
    const userListRes = await axios.get(`${BACKEND_URL}/users`, {
      headers: { Authorization: `Bearer ${token}` }, // JWT token
    });

    // Get this user
    const targetUser = userListRes.data.find(
      (u) => u.email === "1231231@sit.singaporetech.edu.sg"
    );

    if (!targetUser) throw new Error("Test user not found. Please seed it.");
    userIdToDelete = targetUser.id;
  });

  it("should delete the user successfully", async () => {
    const deleteRes = await axios.delete(`${BACKEND_URL}/user/${userIdToDelete}`, {
      headers: { Authorization: `Bearer ${token}` }, // JWT token
    });

    expect(deleteRes.status).to.equal(200);
    expect(deleteRes.data.success).to.be.true;
  });

  it("should fail to delete the user again", async () => {
    try {
      await axios.delete(`${BACKEND_URL}/user/${userIdToDelete}`, {
        headers: { Authorization: `Bearer ${token}` }, // JWT token
      });
    } catch (err) {
      expect(err.response.status).to.equal(404);
    }
  });
});
