const { Server } = require("socket.io");
const { verifyToken } = require("../utils/jwt");
const { query } = require("../config/db");
const { setIo, boardRoom } = require("../realtime");

const userCanAccessBoard = async (userId, boardId) => {
    const { rows } = await query(`
        select 1 from boards b
        left join board_members m on m.board_id = b.id and m.user_id = $2
        where b.id = $1 and (b.owner_id = $2 or m.user_id = $2)`,
    [boardId, userId]);
    return rows.length > 0;
};

const initSocket =  (httpServer) => {
    const io = new Server(httpServer, {
        cors: {
            origin: process.env.CLIENT_URL || "http://localhost:5173",
            methods: ["GET", "POST"],
            credentials: true
        }
    });

    io.use((socket, next) => {
        try {
            const token = socket.handshake.auth?.token;
            if(!token) return next(new Error("Authentication required"));
            const decoded = verifyToken(token);
            socket.user = { id: decoded.id, name: decoded.name, email: decoded.email };

            socket.data.user = socket.user;
            next();
        } catch (error) {
            next(new Error("Invalid token"));
        }
    });

    io.on("connection", (socket) => {
        const {user} = socket;

        socket.on("board:join", async(boardId, ack) => {
            try {
                if (!(await userCanAccessBoard(user.id, boardId))) {
                    if (ack) ack({ ok: false, error: "No access to this board"});
                    return;
                }

                const room = boardRoom(boardId);
                socket.join(room);

                socket.to(room).emit("presence:join", {
                    user: { id: user.id, name: user.name },
                    boardId,
                });

                const sockets = await io.in(room).fetchSockets();
                const seen = new Set([user.id]);
                const viewers = [];

                for (const s of sockets) {
                    const u = s.data?.user;
                    if (!u || seen.has(u.id)) continue;
                    seen.add(u.id);
                    viewers.push({ id: u.id, name: u.name });
                }
                socket.emit("presence:sync", {boardId, users: viewers });

                if (ack) ack({ ok: true });
            } catch (error) {
                if (ack) ack({ ok: false, error: "Failed to join board" });
            }
        });

        socket.on("board:leave", (boardId) => {
            socket.leave(boardRoom(boardId));
            socket.to(boardRoom(boardId)).emit("presence:leave", {
                user: { id: user.id, name: user.name },
                boardId
            });
        });

        socket.on("presence:cursor", ({boardId, x, y}) => {
            socket.to(boardRoom(boardId)).emit("presence:cursor", {
                user: { id: user.id, name: user.name },
                x, 
                y
            });
        });

        socket.on("disconnecting", () => {
            for (const room of socket.rooms) {
                if (room === socket.id) continue;
                socket.to(room).emit("presence:leave", {
                    user: { id: user.id, name: user.name },
                });
            }
        });
    });

    setIo(io);
    return io;
};

module.exports = {initSocket};