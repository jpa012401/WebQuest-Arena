// Express + Socket.io server
// Phase 1: Core Backend Setup - Main server entry point

const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const path = require('path');

// Import routes
const hostRoutes = require('./routes/host');
const playerRoutes = require('./routes/player');
const questionsRoutes = require('./routes/questions');
const analyticsRoutes = require('./routes/analytics');

// Import database utilities
const { closeDb } = require('./database/queries');

// Initialize Express app
const app = express();
const server = http.createServer(app);

// Initialize Socket.io
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  }
});

// Configuration
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Serve static files from public directory
app.use(express.static(path.join(__dirname, '../public')));

// API Routes
app.use('/api/host', hostRoutes);
app.use('/api/player', playerRoutes);
app.use('/api/questions', questionsRoutes);
app.use('/api/analytics', analyticsRoutes);

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    uptime: process.uptime()
  });
});

// API info endpoint
app.get('/api', (req, res) => {
  res.json({
    name: 'WebQuest Arena API',
    version: '1.0.0',
    endpoints: {
      host: '/api/host',
      player: '/api/player',
      questions: '/api/questions',
      analytics: '/api/analytics',
      health: '/api/health'
    }
  });
});

// Socket.io connection handling (basic setup, full implementation in Phase 5)
io.on('connection', (socket) => {
  console.log(`Client connected: ${socket.id}`);

  // Join a session room
  socket.on('session:join', (sessionId) => {
    socket.join(sessionId);
    console.log(`Socket ${socket.id} joined session: ${sessionId}`);
  });

  // Leave a session room
  socket.on('session:leave', (sessionId) => {
    socket.leave(sessionId);
    console.log(`Socket ${socket.id} left session: ${sessionId}`);
  });

  // Handle disconnection
  socket.on('disconnect', () => {
    console.log(`Client disconnected: ${socket.id}`);
  });
});

// Make io accessible to routes for emitting events
app.set('io', io);

// 404 handler for API routes
app.use('/api/*', (req, res) => {
  res.status(404).json({ error: 'API endpoint not found' });
});

// Serve index.html for all other routes (SPA support)
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '../public/index.html'));
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error('Server error:', err);
  res.status(500).json({
    error: 'Internal server error',
    message: process.env.NODE_ENV === 'development' ? err.message : undefined
  });
});

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('SIGTERM received, shutting down gracefully...');
  server.close(() => {
    console.log('HTTP server closed');
    closeDb();
    process.exit(0);
  });
});

process.on('SIGINT', () => {
  console.log('SIGINT received, shutting down gracefully...');
  server.close(() => {
    console.log('HTTP server closed');
    closeDb();
    process.exit(0);
  });
});

// Start server
server.listen(PORT, () => {
  console.log('');
  console.log('='.repeat(50));
  console.log('  WebQuest Arena Server');
  console.log('='.repeat(50));
  console.log(`  Server running on: http://localhost:${PORT}`);
  console.log(`  API endpoint:      http://localhost:${PORT}/api`);
  console.log(`  Host dashboard:    http://localhost:${PORT}/host/dashboard.html`);
  console.log(`  Player join:       http://localhost:${PORT}/`);
  console.log('='.repeat(50));
  console.log('');
});

module.exports = { app, server, io };
