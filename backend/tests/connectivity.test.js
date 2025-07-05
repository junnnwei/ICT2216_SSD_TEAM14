// backend/tests/health.test.js
const request = require('supertest');
const app = require('../app');
const { expect } = require('chai');

let server;

describe('Server Health Check', () => {
  before(() => {
    server = app.listen(5000, () => {
      console.log('Test server running');
    });
  });

  after(() => {
    server.close(() => {
      console.log('Test server stopped');
    });
  });

  it('GET / should return welcome message', async () => {
    const res = await request(server).get('/');
    expect(res.status).to.equal(200);
    expect(res.body.message).to.equal('Welcome to the backend!');
  });
});
