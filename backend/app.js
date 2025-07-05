const express = require('express');
const app = express();

// Define your routes
app.get('/', (req, res) => {
  res.json({ message: 'Welcome to the backend!' });
});

module.exports = app;