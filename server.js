const path = require('path');
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const SUPPORTED = ['GOOG','TSLA','AMZN','META','NVDA'];

// initialize random prices
const prices = {};
SUPPORTED.forEach(t => prices[t] = (100 + Math.random() * 900).toFixed(2));

// maps ticker -> Set of socket ids
const tickerSubs = {};
SUPPORTED.forEach(t => tickerSubs[t] = new Set());

app.use(express.static(path.join(__dirname, 'public')));

io.on('connection', socket => {
  socket.userEmail = null;
  socket.subscriptions = new Set();

  socket.on('login', ({ email }) => {
    socket.userEmail = email || 'anonymous';
    socket.emit('login_success', { email: socket.userEmail, supported: SUPPORTED });
  });

  socket.on('subscribe', ({ ticker }) => {
    if (!SUPPORTED.includes(ticker)) return;
    if (!socket.subscriptions.has(ticker)) {
      socket.subscriptions.add(ticker);
      tickerSubs[ticker].add(socket.id);
    }
    // send current price immediately
    socket.emit('price_update', { ticker, price: prices[ticker] });
  });

  socket.on('unsubscribe', ({ ticker }) => {
    if (socket.subscriptions.has(ticker)) {
      socket.subscriptions.delete(ticker);
      tickerSubs[ticker].delete(socket.id);
    }
  });

  socket.on('disconnect', () => {
    // clean up
    socket.subscriptions.forEach(t => tickerSubs[t].delete(socket.id));
  });
});

// simulate price updates every second
setInterval(() => {
  SUPPORTED.forEach(ticker => {
    // random walk -1% .. +1%
    const old = parseFloat(prices[ticker]);
    const change = (Math.random() * 2 - 1) * 0.01;
    const next = Math.max(0.01, old * (1 + change));
    prices[ticker] = next.toFixed(2);
    // broadcast to subscribers
    tickerSubs[ticker].forEach(socketId => {
      const s = io.sockets.sockets.get(socketId);
      if (s) s.emit('price_update', { ticker, price: prices[ticker] });
    });
  });
}, 1000);

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
