const axios = require('axios');
const { expect } = require('chai');

const BACKEND_URL = 'http://localhost:5000'; // GitHub Actions Cloud Environment

describe('Registration Tests', () => {
  it('should be able to register a new account with no duplicate username, email and secure password', async () => {
    const response = await axios.post(`${BACKEND_URL}/register`, {
      username: 'testuser',
      display_name: 'testuser_displayname',
      email: '2300000@sit.singaporetech.edu.sg',
      password: 'Juntest1#',
      dob: '2001-04-04',
      gender: 'male',
      turnstileToken: 'BYPASS_TEST'
    }, { timeout: 10000 }); // Axios timeout

    expect(response.data).to.have.property('message');
    expect(response.data.message).to.equal('User registered. Please check your email to verify your account.');
  });

  it('should NOT be able to register a new account with an existing email even with unique username and secure password', async () => {
    try {
      const response = await axios.post(`${BACKEND_URL}/register`, {
        username: 'uniqueusername',
        display_name: 'testuser_displayname',
        email: '2300000@sit.singaporetech.edu.sg',
        password: 'Juntest1#',
        dob: '2001-04-04',
        gender: 'male',
        turnstileToken: 'BYPASS_TEST'
      }, { timeout: 10000 }); // Axios timeout
    } catch (err) {
        expect(err.response.status).to.equal(409);
        expect(err.response.data).to.equal("Email already exists.");
    }
  });
});
