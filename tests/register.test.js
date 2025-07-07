const axios = require('axios');
const { expect } = require('chai');

const BACKEND_URL = 'http://localhost:5000'; // GitHub Actions Cloud Environment

describe('Registration Tests', () => {
  it('should be able to register a new account with no duplicate username, email and secure password', async () => {
    const response = await axios.post(`${BACKEND_URL}/register`, {
      username: 'registeruser',
      display_name: 'Register User',
      email: '10000000@sit.singaporetech.edu.sg',
      password: 'Juntest1#',
      confirmPassword: 'Juntest1#',
      dob: '2001-04-04',
      gender: 'male',
      turnstileToken: 'BYPASS_TEST'
    }, { timeout: 10000 }); // Axios timeout

    expect(response.data).to.have.property('message');
    expect(response.data.message).to.equal('User registered. Please check your email to verify your account.');
  });

  it('should fail to register a new account with an existing email even with unique username and secure password', async () => {
    try {
      await axios.post(`${BACKEND_URL}/register`, {
        username: 'uniqueusername',
        display_name: 'Unique Display Name',
        email: '2300000@sit.singaporetech.edu.sg',
        password: 'Juntest1#',
        confirmPassword: 'Juntest1#',
        dob: '2001-04-04',
        gender: 'male',
        turnstileToken: 'BYPASS_TEST'
      }, { timeout: 10000 }); // Axios timeout
    } catch (err) {
        expect(err.response.status).to.equal(409);
        expect(err.response.data).to.equal("Email already exists.");
    }
  });

  it('should fail to register a new account with an existing username even with unique email and secure password', async () => {
    try {
      await axios.post(`${BACKEND_URL}/register`, {
        username: 'testuser',
        display_name: 'Existing Username',
        email: '9000009@sit.singaporetech.edu.sg',
        password: 'Juntest1#',
        confirmPassword: 'Juntest1#',
        dob: '2001-04-04',
        gender: 'male',
        turnstileToken: 'BYPASS_TEST'
      }, { timeout: 10000 }); // Axios timeout
    } catch (err) {
        expect(err.response.status).to.equal(409);
        expect(err.response.data).to.equal("Username already exists.");
    }
  });

  it('should fail if required fields are missing', async () => {
    try {
      await axios.post(`${BACKEND_URL}/register`, {
        username: '',
        display_name: '',
        email: '',
        password: '',
        confirmPassword: '',
        dob: '',
        gender: '',
        turnstileToken: ''
      }, { timeout: 10000 }); // Axios timeout
    } catch (err) {
        expect(err.response.status).to.equal(400);
        expect(err.response.data).to.equal("Please fill in all required fields.");
    }
  });

  it('should fail with invalid email format', async () => {
    try {
      await axios.post(`${BACKEND_URL}/register`, {
        username: 'invalidemailuser',
        display_name: 'Invalid Email User',
        email: 'invalidemail@gmail.com',
        password: 'Juntest1#',
        confirmPassword: 'Juntest1#',
        dob: '2001-04-04',
        gender: 'male',
        turnstileToken: 'BYPASS_TEST'
      });
    } catch (err) {
      expect(err.response.status).to.equal(400);
      expect(err.response.data).to.equal('Email must be 7digits@sit.singaporetech.edu.sg.');
    }
  });

  it('should fail with mismatched password as confirm password', async () => {
    try {
      await axios.post(`${BACKEND_URL}/register`, {
        username: 'mismatchpassuser',
        display_name: 'Mismatch Pass',
        email: '9000009@sit.singaporetech.edu.sg',
        password: 'Juntest1#',
        confirmPassword: 'Juntest2#',
        dob: '2001-04-04',
        gender: 'male',
        turnstileToken: 'BYPASS_TEST'
      });
    } catch (err) {
      expect(err.response.status).to.equal(400);
      expect(err.response.data).to.equal('Passwords do not match.');
    }
  });

  it('should fail with weak password (too short)', async () => {
    try {
      await axios.post(`${BACKEND_URL}/register`, {
        username: 'weakpassuser',
        display_name: 'Weak Pass',
        email: '9000009@sit.singaporetech.edu.sg',
        password: '123',
        confirmPassword: '123',
        dob: '2001-04-04',
        gender: 'male',
        turnstileToken: 'BYPASS_TEST'
      });
    } catch (err) {
      expect(err.response.status).to.equal(400);
      expect(err.response.data).to.equal('Password must be at least 8 characters (max 64).');
    }
  });

  it('should fail with weak password (breached)', async () => {
    try {
      await axios.post(`${BACKEND_URL}/register`, {
        username: 'breachedpassuser',
        display_name: 'Breached Pass',
        email: '9000009@sit.singaporetech.edu.sg',
        password: 'password',
        confirmPassword: 'password',
        dob: '2001-04-04',
        gender: 'male',
        turnstileToken: 'BYPASS_TEST'
      });
    } catch (err) {
      expect(err.response.status).to.equal(400);
      expect(err.response.data).to.equal('This password has appeared in a data breach. Please choose a different one.');
    }
  });
});
