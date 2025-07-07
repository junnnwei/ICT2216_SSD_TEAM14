const axios = require("axios");
const { expect } = require("chai");

const BACKEND_URL = "http://localhost:5000"; // GitHub Actions Cloud Environment

// Login credentials & bypass token
const response = await axios.post(
  `${BACKEND_URL}/login`,
  {
    email: "2300000@sit.singaporetech.edu.sg",
    password: "Juntest1#",
    turnstileToken: "BYPASS_TEST",
  },
  { timeout: 10000 }
); // Axios timeout

const token = response.data.token;

describe("should be able to delete user", () => {
  it("should delete the user successfully", async () => {
    const response = await axios.post(
      `${BACKEND_URL}/admin`,
      {
        email: "2403493@sit.singaporetech.edu.sg",
        action: "delete",
      },
      { timeout: 10000 }
    ); // Axios timeout

    expect(response.status).to.equal(200);
    expect(response.data).to.have.property("userId");
  });

  it("should fail with if user doesnt exist anymore", async () => {
    try {
      const response = await axios.post(
        `${BACKEND_URL}/login`,
        {
          email: "2300000@sit.singaporetech.edu.sg",
          password: "wrongpassword",
          turnstileToken: "BYPASS_TEST",
        },
        { timeout: 10000 }
      ); // Axios timeout
    } catch (err) {
      expect(err.response.status).to.equal(401);
    }
  });
});
