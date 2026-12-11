const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const { getRedisStatus } = require('./config/redis');
const Feedback = require('./models/Feedback');
const authRoutes = require('./routes/authRoutes');
const feedbackRoutes = require('./routes/feedbackRoutes');
const adminRoutes = require('./routes/adminRoutes');
const { notFound, errorHandler } = require('./middleware/errorMiddleware');

const app = express();

// Allow requests from the configured frontend URL (or localhost during development)
app.use(
  cors({
    origin: process.env.FRONTEND_URL || 'http://localhost:5173',
    credentials: true,
  })
);

// Parse incoming JSON request bodies
app.use(express.json({ limit: '1mb' }));

// Root API status endpoint
app.get('/api', (req, res) => {
  res.status(200).json({
    success: true,
    name: 'AI-Powered Feedback Analysis System API',
    version: '1.0.0',
  });
});

// Health-check endpoint (reports basic availability without exposing secrets)
app.get('/api/health', (req, res) => {
  const dbReadyState = mongoose.connection.readyState;
  const dbStatus = dbReadyState === 1 ? 'connected' : 'disconnected';

  res.status(200).json({
    status: 'ok',
    message: 'AI-Powered Feedback Analysis API is running',
    environment: process.env.NODE_ENV || 'development',
    services: {
      database: dbStatus,
      cache: getRedisStatus(),
    },
    timestamp: new Date().toISOString(),
  });
});

// Return supported feedback categories
app.get('/api/categories', (req, res) => {
  res.status(200).json({
    success: true,
    categories: Feedback.CATEGORIES,
  });
});

// Mount feature routes
app.use('/api/auth', authRoutes);
app.use('/api/feedback', feedbackRoutes);
app.use('/api/admin', adminRoutes);

// 404 and centralized error handling middleware
app.use(notFound);
app.use(errorHandler);

module.exports = app;
