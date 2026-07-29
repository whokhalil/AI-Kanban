const { query } = require("../config/db");
const ApiError = require("../utils/ApiError");
const asyncHandler = require("../utils/asyncHandler");
const { emitToBoard, logActivity } = require("../realtime");
const ai = require("../services/aiService");

const generateTasks = asyncHandler(async (req, res) => {
    const goal = (req.body.goal || "").trim();
    if (!goal) throw ApiError.badRequest("A project goal is required");
    const count = Math.min(Math.max(parseInt(req.body.count, 10) || 6, 1), 15);

    const suggestions = await ai.generateTasks(goal, count);

    if (!req.body.column_id) {
        return res.json({ task: suggestions, persisted: false });
    }

    const colRes = await query("select id from columns where id = $1 and board_id = $2", [req.body.column_id, req.board.id]);
    if (!colRes.rows.length) throw ApiError.badRequest("column_id does not belong to this board");

    const baseRes = await query(
        "select coalesce(max(position), 0) as pos from tasks where column_id = $1",
        [req.body.column_id]
    );
    let pos = Number(baseRes.rows[0].pos);
    const created = [];

    for (const s of suggestions) {
        pos += 1000;
        const {rows} = await query(
            `insert into tasks (board_id, column_id, title, description, priority, position, created_by)
            values ($1, $2, $3, $4, $5, $6, $7)
            returning *`,
            [req.board.id, req.board.column_id, s.title, s.description, s.priority, pos, req.user.id]
        );
        created.push(rows[0]);
        emitToBoard(req.board.id, "task:created", rows[0]);
    }

    await logActivity({
        boardId: req.board.id,
        userId: req.user.id,
        action: "ai.generated_tasks",
        message: `${req.user.name} generated ${created.length} tasks with AI`,
        metadata: {goal, count: created.length}
    });

    res.status(201).json({ tasks: created, persisted: true });
});


const breakdownTask = asyncHandler(async (req, res) => {
    let { title, description } = req.body;
    const count = Math.min(Math.max(parseInt(req.body.count, 10) || 5, 1), 12);

    if (req.body.taskId) {
        const { rows } = await query(
            "select title, description from tasks where id = $1 and board_id = $2",
            [req.body.taskId, req.board.id]
        );
        if (!rows.length) throw ApiError.notFound("Task not found");
        title = rows[0].title;
        description = rows[0].description;
    }

    if (!title) throw ApiError.badRequest("A task title (or taskId) is required");
    const subtasks = await ai.breakdownTask(title, description, count);
    res.json({subtasks});
});

const summarizeBoard = asyncHandler(async (req, res) => {
    const [boardRes, colRes, tasksRes] = await Promise.all([
        query("select title from boards where id = $1", [req.board.id]),
        query("select id, title from columns where board_id = $1 order by position", [req.board.id]),
        query("select column_id, title, priority from tasks where board_id = $1", [req.board.id]),
    ]);

    const columns = colRes.rows.map((c) => ({
        title: c.title,
        tasks: tasksRes.rows.filter((t) => t.column_id === c.id)
    }));

    const summary = await ai.summarizeBoard({
        boardTitle: boardRes.rows[0]?.title || "Board",
        columns
    });
    res.json({summary});
});

module.exports = { generateTasks, breakdownTask, summarizeBoard };