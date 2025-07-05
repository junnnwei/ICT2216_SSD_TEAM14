const axios = require('axios');
const { expect } = require('chai');

const BACKEND_URL = 'http://localhost:5000'; // GitHub Actions Cloud Environment

describe('should be able to authenticate', () => {
  it('should log in with correct credentials', async () => {
    const response = await axios.post(`${BACKEND_URL}/login`, {
      email: '2300000@sit.singaporetech.edu.sg',
      password: 'Juntest1#',
      turnstileToken: 'BYPASS_TEST'
    }, { timeout: 10000 }); // Axios timeout

    expect(response.status).to.equal(200);
    expect(response.data).to.have.property('userId');
  });

  it('should fail with wrong password', async () => {
    try {
      const response = await axios.post(`${BACKEND_URL}/login`, {
        email: '0000000@sit.singaporetech.edu.sg',
        password: 'wrongpassword',
        turnstileToken: 'BYPASS_TEST'
      }, { timeout: 10000 }); // Axios timeout

      expect(response.status).to.equal(401);

    } catch (err) {
      expect(err.response.status).to.equal(401);
    }   
  });

  it('should fail with non-existent email', async () => {
    try {
      const response = await axios.post(`${BACKEND_URL}/login`, {
        email: '0000000@sit.singaporetech.edu.sg',
        password: 'any',
        turnstileToken: 'BYPASS_TEST'
      }, { timeout: 10000 }); // Axios timeout

      expect(response.status).to.equal(401);

    } catch (err) {
      expect(err.response.status).to.equal(401);
    }
  });
});
