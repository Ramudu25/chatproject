const express = require("express");
const cors = require("cors");
const http = require("http");
const mysql = require("mysql2");
const app = express();
app.use(cors());
app.use(express.json());
require("dotenv").config();

const server = http.createServer(app);
const { Server } = require("socket.io");
const PORT = process.env.PORT;
const io = new Server(server, {
  cors: {
    origin: "http://localhost:5173",
    methods: ["GET", "POST"],
  },
  //  cors: {
  //   origin:"*",
  //   methods: ["GET", "POST"],
  // },
});

// MySQL connection
const connection = mysql.createConnection({
  DB_HOST: process.env.DB_HOST,
  DB_USER: process.env.DB_USER ,
  DB_PASS: process.env.DB_PASS,
  DB_NAME: process.env.DB_NAME,
});

connection.connect((err) => {
  if (err) {
    console.log("❌ Error while connecting DB:", err);
  } else {
    console.log("✅ The DataBase socketsdata is connected");
  }
});

// ---------------- API ROUTES ----------------

// Fetch all users
app.get("/users", (req, res) => {
  const obj = { status: "success", message: "", Data: "" };

  const userQuery = "SELECT * FROM users";
  connection.query(userQuery, (err, result) => {
    if (err) {
      console.log("❌ Error fetching users:", err);
      res.status(500).send({ status: "error" });
    } else {
      obj.Data = result;
      res.send(obj);
    }
  });
});

// Fetch private chat messages between 2 users
app.get("/messages/:userId/:receiver_id", (req, res) => {
  const { userId, receiver_id } = req.params;

  const chatquery = `
    SELECT * FROM messages 
    WHERE (sender_id=? AND receiver_id=?) 
       OR (sender_id=? AND receiver_id=?) 
    ORDER BY id ASC
  `;

  connection.query(
    chatquery,
    [userId, receiver_id, receiver_id, userId],
    (err, result) => {
      if (err) {
        console.log("❌ Error fetching private messages:", err);
        res.status(500).send([]);
      } else {
        res.send(result);
      }
    }
  );
});

// Get all groups
app.get("/groups", (req, res) => {
  const query = "SELECT * FROM groupChat";
  connection.query(query, (err, result) => {
    if (err) {
      console.error("Error fetching groups:", err);
      res.status(500).send("Error fetching groups");
    } else {
      res.json(result);
    }
  });
});

// Get messages for a group
app.get("/group-messages/:groupId", (req, res) => {
  const { groupId } = req.params;
  const query = `
    SELECT gm.id, gm.sender_id, u.username, gm.message, gm.created_at
    FROM group_messages gm
    JOIN users u ON gm.sender_id = u.id
    WHERE gm.group_id = ?
    ORDER BY gm.created_at ASC
  `;
  connection.query(query, [groupId], (err, result) => {
    if (err) {
      console.error("Error fetching group messages:", err);
      res.status(500).send("Error fetching group messages");
    } else {
      res.json(result);
    }
  });
});

// Fetch group chat history
app.get("/groupchatmessages/:groupId", (req, res) => {
  const { groupId } = req.params;

  const groupQuery = `
    SELECT gm.*, u.username 
    FROM group_messages gm 
    JOIN users u ON gm.sender_id = u.id 
    WHERE gm.group_id = ? 
    ORDER BY gm.id ASC
  `;

  connection.query(groupQuery, [groupId], (err, result) => {
    if (err) {
      console.log("❌ Error fetching group messages:", err);
      res.status(500).send([]);
    } else {
      res.send(result);
    }
  });
});

// ---------------- SOCKET.IO ----------------
io.on("connection", (socket) => {
  console.log("⚡ New connection:", socket.id);

  socket.emit("Welcome", "Welcome to the Chat!");

  // Each user joins their own room (for private messages)
  socket.on("register", (userId) => {
    socket.join(userId.toString());
    console.log(`👤 User ${userId} joined personal room ${userId}`);
  });

  // Join a group chat
  socket.on("joinGroup", ({ userId, groupId }) => {
    socket.join("group:" + groupId);
    console.log(`👥 User ${userId} joined group room: group:${groupId}`);
  });

  // Handle group message
  socket.on("sendGroupMessage", (data) => {
    const { sender_id, group_id, message } = data;

    const MsgQuery =
      "INSERT INTO group_messages(sender_id, group_id, message) VALUES (?,?,?)";

    connection.query(
      MsgQuery,
      [sender_id, group_id, message],
      (err, result) => {
        if (err) {
          console.error("DB insert error:", err);
          return;
        }

        console.log(`Group message saved in group:${group_id}`);

        // Emit to everyone in the group room
        io.to("group:" + group_id).emit("receiveGroupMessage", {
          id: result.insertId,
          sender_id,
          group_id,
          message,
          created_at: new Date(),
        });
      }
    );
  });

  // Handle private message
  socket.on("sendMessage", (data) => {
    const { sender_id, receiver_id, message } = data;
    console.log("📨 Private message:", data);

    const MsgQuery =
      "INSERT INTO messages(sender_id,receiver_id,message) VALUES (?,?,?)";
    connection.query(
      MsgQuery,
      [sender_id, receiver_id, message],
      (err, result) => {
        if (err) {
          console.error("❌ DB insert error (private):", err);
          return;
        }

        // Emit to sender + receiver only
        io.to(receiver_id.toString()).emit("receiveMessage", {
          id: result.insertId,
          sender_id,
          receiver_id,
          message,
        });

        io.to(sender_id.toString()).emit("receiveMessage", {
          id: result.insertId,
          sender_id,
          receiver_id,
          message,
        });
      }
    );
  });

  socket.on("disconnect", () => {
    console.log("❌ User disconnected:", socket.id);
  });
});

// ---------------- START SERVER ----------------
server.listen(PORT, () => {
  console.log("🚀 The App is listening at http://localhost:1811");
});
