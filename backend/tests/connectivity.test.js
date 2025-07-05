// backend/tests/health.test.js
const request = require('supertest');
const { app, server } = require('../backend');
const { expect } = require('chai');

describe('Server Health Check', () => {
  after(() => server.close());

  it('GET / should return welcome message', async () => {
    const res = await request(app).get('/');
    expect(res.status).to.equal(200);
    expect(res.body.message).to.equal('Welcome to the backend!');
  });
});
