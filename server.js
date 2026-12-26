```javascript
// نصب وابستگی: npm install ws
// اجرا: node server.js
// سپس روی هر دو دستگاه به آدرس http://<IP-سرور>:8080 بروید و در مودال چندنفره ws://<IP-سرور>:8080 را بزنید.

const http = require('http');
const fs = require('fs');
const path = require('path');
const WebSocket = require('ws');

const PORT = process.env.PORT || 8080;
const HTML_PATH = path.join(__dirname, 'escape_from_home.html');

const server = http.createServer((req, res) => {
  if (req.url === '/' || req.url.startsWith('/escape_from_home.html')) {
    fs.readFile(HTML_PATH, (err, data) => {
      if (err) {
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('escape_from_home.html پیدا نشد.');
        return;
      }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(data);
    });
    return;
  }
  res.writeHead(404);
  res.end('Not found');
});

const wss = new WebSocket.Server({ server });
const rooms = new Map();

function leaveRoom(ws) {
  if (!ws.roomCode) return;
  const set = rooms.get(ws.roomCode);
  if (set) {
    set.delete(ws);
    for (const peer of set) {
      if (peer.readyState === WebSocket.OPEN) {
        peer.send(JSON.stringify({ type: 'peer_left', playerId: ws.playerId }));
      }
    }
    if (set.size === 0) rooms.delete(ws.roomCode);
  }
  ws.roomCode = null;
}

wss.on('connection', (ws) => {
  ws.playerId = 'p_' + Math.random().toString(36).slice(2, 9);

  ws.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw.toString()); } catch { return; }

    if (msg.type === 'join') {
      const code = String(msg.room || '').trim().toUpperCase();
      if (!code) return;

      leaveRoom(ws);
      ws.roomCode = code;
      ws.playerName = String(msg.name || 'بازیکن').slice(0, 16);

      if (!rooms.has(code)) rooms.set(code, new Set());
      const set = rooms.get(code);
      set.add(ws);

      ws.send(JSON.stringify({
        type: 'joined',
        room: code,
        playerId: ws.playerId,
        playersCount: set.size
      }));

      for (const peer of set) {
        if (peer !== ws && peer.readyState === WebSocket.OPEN) {
          peer.send(JSON.stringify({
            type: 'peer_joined',
            room: code,
            playerId: ws.playerId,
            name: ws.playerName
          }));
        }
      }
      return;
    }

    if (msg.type === 'state' && ws.roomCode) {
      const set = rooms.get(ws.roomCode);
      if (!set) return;
      const payload = JSON.stringify({
        type: 'state',
        room: ws.roomCode,
        playerId: ws.playerId,
        name: ws.playerName || 'بازیکن',
        x: Number(msg.x) || 0,
        z: Number(msg.z) || 0,
        yaw: Number(msg.yaw) || 0,
        heaterOn: Boolean(msg.heaterOn),
        isHiding: Boolean(msg.isHiding)
      });

      for (const peer of set) {
        if (peer !== ws && peer.readyState === WebSocket.OPEN) {
          peer.send(payload);
        }
      }
    }
  });

  ws.on('close', () => leaveRoom(ws));
  ws.on('error', () => leaveRoom(ws));
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Server running on http://0.0.0.0:${PORT}`);
});

```