const express = require('express');
const http = require('http');
const cors = require('cors');
const { Server } = require('socket.io');

const app = express();
app.use(cors());

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  }
});

const rooms = {};

app.get('/', (req, res) => {
  res.send('13 Хөзөр Socket.IO сервер ажиллаж байна.');
});

io.on('connection', (socket) => {
  socket.on('create_room', ({ roomId, hostName, targetScore, eatBySuit }) => {
    const code = (roomId || '').toUpperCase();
    if (!code) return;

    rooms[code] = {
      roomId: code,
      hostName: hostName || 'Өрөөний эзэн',
      guestName: 'Найз',
      targetScore: targetScore || 5,
      eatBySuit: eatBySuit !== false,
      request: null,
      game: null,
      chat: [],
      updatedAt: Date.now()
    };

    socket.join(code);
    socket.data.roomId = code;
    socket.data.role = 'host';
    socket.emit('room_state', rooms[code]);
  });

  socket.on('join_request', ({ roomId, guestName }) => {
    const code = (roomId || '').toUpperCase();
    const room = rooms[code];
    if (!room) {
      socket.emit('room_error', `${code} өрөө олдсонгүй эсвэл сервер дахин ассан байна.`);
      return;
    }

    socket.join(code);
    socket.data.roomId = code;
    socket.data.role = 'guest';

    room.guestName = guestName || 'Найз';
    room.request = {
      fromName: room.guestName,
      status: 'pending',
      sentAt: Date.now()
    };
    room.updatedAt = Date.now();

    io.to(code).emit('room_state', room);
  });

  socket.on('sync_room_state', ({ roomId, roomPatch }) => {
    const code = (roomId || '').toUpperCase();
    if (!code || !roomPatch) return;

    const current = rooms[code] || {
      roomId: code,
      hostName: 'Өрөөний эзэн',
      guestName: 'Найз',
      targetScore: 5,
      eatBySuit: true,
      request: null,
      game: null,
      chat: []
    };

    rooms[code] = {
      ...current,
      ...roomPatch,
      roomId: code,
      chat: Array.isArray(roomPatch.chat) ? roomPatch.chat : (current.chat || []),
      updatedAt: Date.now()
    };

    socket.join(code);
    io.to(code).emit('room_state', rooms[code]);
  });

  socket.on('resync_room', ({ roomId, role, name }) => {
    const code = (roomId || '').toUpperCase();
    if (!code) return;
    socket.join(code);
    socket.data.roomId = code;
    if (role) socket.data.role = role;
    if (name && rooms[code]) {
      if (role === 'host') rooms[code].hostName = name;
      if (role === 'guest') rooms[code].guestName = name;
    }
    if (rooms[code]) {
      socket.emit('room_state', rooms[code]);
    }
  });

  socket.on('disconnect', () => {
    const code = socket.data.roomId;
    const role = socket.data.role;
    if (code && rooms[code]) {
      io.to(code).emit('peer_status', {
        role,
        connected: false,
        message: 'Нөгөө тоглогчийн холболт түр тасарлаа.'
      });
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Socket.IO сервер ${PORT} порт дээр ажиллаж байна.`);
});
