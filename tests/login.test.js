const axios = require('axios');
const { expect } = require('chai');

const FRONTEND_URL = 'http://localhost:3000'; // GitHub Actions Cloud Environment

describe('POST /login', () => {
  it('should log in with correct credentials', async () => {
    const response = await axios.post(`${FRONTEND_URL}/login`, {
      email: '2300000@sit.singaporetech.edu.sg',
      password: 'Juntest1#',
      turnstileToken: 'BYPASS_TEST'
    });

    expect(response.status).toBe(200);
    expect(response.data).toHaveProperty('userId');
  });

  it('should fail with wrong password', async () => {
    try {
        await axios.post(`${BASE_URL}/login`, {
        email: 'test@example.com',
        password: 'wrongpassword',
        turnstileToken: 'BYPASS_TEST'
      });
    } catch (err) {
        expect(err.response.status.to.equal(401));
    }
  });

  it('should fail with non-existent email', async () => {
    try {
        await axios.post(`${FRONTEND_URL}/login`, {
        email: 'doesnotexist@example.com',
        password: 'any',
        turnstileToken: 'BYPASS_TEST'
      });
    } catch (err) {
        expect(err.response.status.to.equal(401));
    }
  });
});
