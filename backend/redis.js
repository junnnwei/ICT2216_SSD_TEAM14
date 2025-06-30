require('dotenv').config(); // if not already loaded

const { createClient } = require('redis');

const redis = createClient({
  socket: {
    host: process.env.REDIS_HOST,
    port: process.env.REDIS_PORT,
  },
  password: process.env.REDIS_PASSWORD,
});

redis.on('error', (err) => {
  console.error('Redis Client Error:', err);
});

redis.connect().then(() => {
  console.log('Redis connected:', process.env.REDIS_HOST || 'localhost');
}).catch(console.error);


module.exports = redis;