const { query, withTransation } = require("../config/db");
const ApiError = require("../utils/ApiError");
const asyncHandler = require("../utils/asyncHandler");
const { emitToBoard, logActivity } = require("../realtime");

const DEFAULT_COLUMNS = ["Todo", "In Progress", "Review", "Done"];

const listBoards = asyncHandler(async (req,res) => {
    const { rows } = await query(
        `select b.*, (b.owner_id = $1) as is_owner, (select count(*) from tasks t where t.board_id = b.id) as task_count,
        (select count(*) from board_members m where m.board_id = b.id) as member_count
        from boards b
        left join board_members mm on mm.board_id = b.id and mm.user_id = $1
        where b.owner_id = $1 or mm.user_id = $1
        order by b.updated_at desc;`,
        [req.user.id]
    );
    res.json({
        boards: rows
    });
});

const createBoard = asyncHandler(async (req, res) => {
    const title = (req.body.title || "").trim();
    const desription = (req.body.desription || "").trim() || null;
    const color = req.body.color || "#6366f1";
    if (!title) throw ApiError.badRequest("Board title is required");

    const board = await withTransation(async (client) => {
        const { rows } = await client.query(
            `insert into boards (title, description, color, owner_id)
            values ($1, $2, $3, $4) returning *`,
            [title, desription, color, req.user.id]
        );

        const b = rows[0];
        
        await client.query(`insert into board_members (board_id, user_id, role) values ($1, $2, 'owner')`, [b.id, req.user.id]);

        for (let i = 0; i < DEFAULT_COLUMNS.length; i++) {
            await client.query(
                `insert into columns (board_id, title, position) values ($1, $2, $3)`, [b.id, DEFAULT_COLUMNS[i], (i+1)*1000]
            );
        }

        return b;
    });

    res.status(201).json({ board });
});

const getBoard = asyncHandler(async (req, res) => {
    const boardId = req.board.id;

    const [boardRes, columnRes, taskRes, memberRes] = await Promise.all([
        query("select * from boards where id = $1", [boardId]),
        query("select * from columns where board_id = $1 order by position", [boardId]),
        query(`select t.*, a.name as assignee_name, a.email as assignee_email, a.avatar_url as assignee_avatar
            from tasks t
            left join users a on a.id = t.assignee_id
            where t.board_id = $1
            order by t.position asc;`,
        [boardId]),
        query(`
            select u.id, u.name, u.email, u.avatar_url, m.role, m.joined_at
            from board_members m
            join users u on u.id = m.user_id
            where m.board_id = $1
            order by m.joined_at;
            `, [boardId])
    ]);

    res.json({
        board: boardRes.rows[0],
        columns: columnRes.rows,
        tasks: taskRes.rows,
        members: memberRes.rows,
        role: req.board.role
    });
})

const updateBoard = asyncHandler(async (req, res) => {
    const { title, description, color } = req.body;
    const { rows } = await query(
        `update boards set title = coalesce($2, title), description = coalesce($3, description), color = coalesce($4, color), updated_at = now()
        where id = $1 returning *`, [req.board.id, title ?? null, description ?? null, color ?? null]
    );
    emitToBoard(req.board.id, " board:updated", rows[0]);
    res.json({ board: rows[0]})
});

const deleteBoard = asyncHandler(async (req, res) => {
    if ( req.board.role !== "owner") throw ApiError.forbidden("Only the owner can delete this board");

    await query("delete from boards where id = $1", [req.board.id]);
    emitToBoard(req.board.id, " board:deleted", { id: req.board.id });
    res.json({ success: true});
});

const getActivity = asyncHandler(async (req, res) => {
    const limit = Math.min(parseInt(req.query.limit, 10) || 30, 100);
    const { rows } = await query(`
        select act.*, u.name as user_name, u.avatar_url as user_avatar
        from activities act
        left join users u on u.id = act.user_id
        where act.board_id = $1
        order by act.created_at desc limit $2;`,
        [req.board.id, limit]
    );
    res.json({ activities: rows });
});

const addMember = asyncHandler(async (req, res) => {
    if (req.board.role !== "owner" && req.board.role !== "admin") throw ApiError.forbidden("Only owners or admins can add members");

    const email = (req.body.email || "").trim().toLowerCase();
    const role = req.body.role === "admin" ? "admin" : "member";
    if (!email) throw ApiError.badRequest("Member email is required");

    const userRes = await query("select id, name, email, avatar_url from users where email = $1", [email]);
    const user = userRes.rows[0];
    if (!user) throw ApiError.notFound("No user found with that email");

    await query(
        `insert into board_members (board_id, user_id, role)
        values ($1, $2, $3)
        on conflict (board_id, user_id) do update set role = excluded.role`,
        [req.board.id, user.id, role]
    );

    await logActivity({
        boardId: req.board.id,
        userId: req.user.id,
        action: "member.added",
        message: `${req.user.name} added ${user.name} to the board`,
        metadata: {memberId: user.id}
    });

    res.status(201).json({ member: { ...user, role }});
});

const removeMember = asyncHandler(async (req, res) => {
    if (req.board.role !== "owner" && req.board.role !== "admin") throw ApiError.forbidden("Only owners or admin can remove members");

    const { userId } = req.params;
    if (userId === req.board.owner_id) throw ApiError.badRequest("Cannot remove the board owner");

    await query("delete from board_members where board_id = $1 and user_id = $2", [req.board.id, userId]);
    res.json({ success: true });
})


module.exports = { listBoards, createBoard, getBoard, updateBoard, deleteBoard, getActivity, addMember, removeMember };