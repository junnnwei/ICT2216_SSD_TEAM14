const axios = require("axios");
const { expect } = require("chai");

const BASE_URL = "http://localhost:5000";

describe("Send A Friend Request Test", () => {
  let senderToken;
  let senderId;
  let receiverId;

  // Login & bypass Turnstile for testing
  before(async () => {
    // Sender login
    const senderLogin = await axios.post(`${BASE_URL}/login`, {
      // email: "2302193@sit.singaporetech.edu.sg",
      // password: "TengTeng123!",

      email: "2300000@sit.singaporetech.edu.sg",
      password: "Juntest1#",
      turnstileToken: "BYPASS_TEST",
    });
    senderToken = senderLogin.data.token;
    senderId = senderLogin.data.userId;

    // Target user to send friend request to this ID
    const allUsers = await axios.get(`${BASE_URL}/users`);
    const receiver = allUsers.data.find(
      (u) => u.email === "2302193@sit.singaporetech.edu.sg"
    );
    if (!receiver) throw new Error("Receiver not found");
    receiverId = receiver.id;
  });

  // Test cases after logging in as a user

  // Test case #1 for successful friend request
  it("should send a friend request successfully", async () => {
    const res = await axios.post(
      `${BASE_URL}/friend_requests`,
      {
        sender_id: senderId,
        receiver_id: receiverId,
      },
      { headers: { Authorization: `Bearer ${senderToken}` } }
    );

    expect(res.status).to.equal(200);
    expect(res.data).to.have.property("id");
  });

  // Test case #2 error message for duplicate friend request
  it("should return error for duplicate friend request", async () => {
    try {
      await axios.post(
        `${BASE_URL}/friend_requests`,
        {
          sender_id: senderId,
          receiver_id: receiverId,
        },
        { headers: { Authorization: `Bearer ${senderToken}` } } // JWT Token
      );
    } catch (err) {
      expect(err.response.status).to.equal(400);
      expect(err.response.data).to.equal("Friend request already exists.");
    }
  });

  // Test case #3 for rejecting a friend request
  it("should cancel the friend request", async () => {
    const cancel = await axios.post(
      `${BASE_URL}/cancel_friend_request`,
      {
        sender_id: senderId,
        receiver_id: receiverId,
      },
      { headers: { Authorization: `Bearer ${senderToken}` } } // JWT Token
    );

    expect(cancel.status).to.equal(200);
    expect(cancel.data).to.have.property("success", true);
  });
  
});
