/**
 * QuickOrder - Backend Server
 * Node.js + Socket.io + Express
 *
 * SETUP:
 *   npm init -y
 *   npm install express socket.io cors
 *   node server.js
 */

const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');

const app = express();
const server = http.createServer(app);

// Palitan ang io config:
const io = new Server(server, {
  cors: { 
    origin: '*', 
    methods: ['GET', 'POST'] 
  },
  pingTimeout: 60000,
  pingInterval: 25000,
  transports: ['polling', 'websocket'], // ← polling MUNA, websocket second
  allowUpgrades: true,
  upgradeTimeout: 30000,
});

app.use(cors());
app.use(express.json());

// ─── IN-MEMORY STORE (palitan ng DB sa production) ───────────────────────────
let orders = [];
let connectedClients = 0;

// ─── REST API ─────────────────────────────────────────────────────────────────
app.get('/health', (req, res) => res.json({ status: 'ok', orders: orders.length }));
app.get('/orders', (req, res) => res.json(orders));

// ─── SOCKET.IO ───────────────────────────────────────────────────────────────
io.on('connection', (socket) => {
  connectedClients++;
  console.log(`Client connected: ${socket.id} | Total: ${connectedClients}`);

  // Send existing orders to newly connected dashboard
  socket.emit('orders:all', orders);

  // New order from mobile app
  socket.on('order:new', (order) => {
    order.status = 'received';
    order.receivedAt = new Date().toISOString();
    orders.unshift(order); // newest first

    console.log(`New order: #${order.id} | ₱${order.total} | ${order.items.length} items`);

    // Broadcast to ALL clients (dashboard)
    io.emit('order:received', order);

    // Confirm back to sender
    socket.emit('order:status', { id: order.id, status: 'received' });
  });

  // Dashboard updates order status
  socket.on('order:update', ({ id, status }) => {
    const order = orders.find(o => o.id === id);
    if (order) {
      order.status = status;
      order.updatedAt = new Date().toISOString();
      // Notify all clients
      io.emit('order:status', { id, status });
      console.log(`Order #${id} → ${status}`);
    }
  });

  socket.on('disconnect', () => {
    connectedClients--;
    console.log(`Client disconnected | Total: ${connectedClients}`);
  });
});

const PORT = process.env.PORT || 3001;
server.listen(PORT, '0.0.0.0', () => {
  console.log(`\n⚡ QuickOrder Server running on port ${PORT}`);
  console.log(`   Local:   http://localhost:${PORT}`);
  console.log(`   Network: http://192.168.1.53:${PORT}\n`);
});