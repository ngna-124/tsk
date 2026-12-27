const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');

const app = express();
app.use(cors());

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  }
});

// Өрөөний төлөвүүдийг санах ойд (RAM) хадгална -> маш хурдан!
const rooms = {};

app.get('/', (req, res) => {
  res.send('13 Хөзөр WebSocket сервер ажиллаж байна!');
});

io.on('connection', (socket) => {
  console.log('Холбогдлоо:', socket.id);

  // 1. Өрөө үүсгэх (Host)
  socket.on('create_room', ({ roomId, hostName, targetScore, eatBySuit }) => {
    const code = roomId.toUpperCase();
    rooms[code] = {
      roomId: code,
      hostName,
      guestName: null,
      targetScore,
      eatBySuit,
      chat: [],
      game: null
    };
    socket.join(code);
    socket.emit('room_created', rooms[code]);
  });

  // 2. Өрөөнд хүсэлт илгээх (Guest)
  socket.on('join_request', ({ roomId, guestName }) => {
    const code = roomId.toUpperCase();
    if (!rooms[code]) {
      socket.emit('error_msg', 'Ийм өрөө олдсонгүй.');
      return;
    }
    socket.join(code);
    rooms[code].request = { fromName: guestName, status: 'pending' };
    // Өрөөнд байгаа бүх хүнд ШУУД мэдэгдэнэ
    io.to(code).emit('request_received', rooms[code].request);
  });

  // 3. Хүсэлт зөвшөөрч, тоглоом эхлүүлэх (Host)
  socket.on('accept_and_start', ({ roomId, gameState, guestName }) => {
    const code = roomId.toUpperCase();
    if (!rooms[code]) return;
    rooms[code].guestName = guestName;
    rooms[code].request = { fromName: guestName, status: 'accepted' };
    rooms[code].game = gameState;
    io.to(code).emit('game_started', rooms[code]);
  });

  // 4. Хөзөр гаргах / Өнжих (Бүх өгөгдлийг биш, зөвхөн шинэ төлөвийг шууд түлхэнэ)
  socket.on('game_action', ({ roomId, gameState }) => {
    const code = roomId.toUpperCase();
    if (!rooms[code]) return;
    rooms[code].game = gameState;
    // Өөрөөсөө бусад (эсрэг) тоглогч руу шууд дамжуулна
    socket.to(code).emit('game_updated', gameState);
  });

  // 5. Шууд чат
  socket.on('send_chat', ({ roomId, msgObj }) => {
    const code = roomId.toUpperCase();
    if (!rooms[code]) return;
    rooms[code].chat.push(msgObj);
    if (rooms[code].chat.length > 60) rooms[code].chat.shift();
    io.to(code).emit('new_chat', msgObj);
  });

  socket.on('disconnect', () => {
    console.log('Саллаа:', socket.id);
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`Сервер ${PORT} порт дээр аслаа`));
