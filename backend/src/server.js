const config = require('./config/env');
const http = require('http');
const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const { Server } = require('socket.io');

const requestLogger = require('./middleware/requestLogger');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');
const authRoutes = require('./routes/authRoutes');
const orgRoutes = require('./routes/orgRoutes');
const consentRoutes = require('./routes/consentRoutes');
const xrayRoutes = require('./routes/xrayRoutes');
const timelineRoutes = require('./routes/timelineRoutes');
const shadowRoutes = require('./routes/shadowRoutes');
const canaryRoutes = require('./routes/canaryRoutes');
const erasureRoutes = require('./routes/erasureRoutes');
const privacyRoutes = require('./routes/privacyRoutes');
const deletionRoutes = require('./routes/deletionRoutes');
const securityRoutes = require('./routes/securityRoutes');

const app = express();
const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: process.env.CORS_ORIGIN || 'http://localhost:5173',
    methods: ['GET', 'POST', 'PATCH'],
  },
});

app.set('io', io);

app.use(cors({ origin: config.corsOrigin, credentials: true }));
app.use(cookieParser());
app.use(express.json({ limit: '1mb' }));
app.use(requestLogger);

app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'ownly-backend',
    env: config.env,
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/orgs', orgRoutes);
app.use('/api/consent', consentRoutes);
app.use('/api', xrayRoutes);
app.use('/api', timelineRoutes);
app.use('/api/shadow', shadowRoutes);
app.use('/api/canary', canaryRoutes);
app.use('/api', erasureRoutes);
app.use('/api/privacy', privacyRoutes);
app.use('/api/deletions', deletionRoutes);
app.use('/api/security', securityRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

io.on('connection', (socket) => {
  socket.emit('connected', { message: 'OWNLY real-time governance stream active' });
});

const PORT = config.port;
server.listen(PORT, () => {
  console.log(`OWNLY backend listening on port ${PORT}`);
});
