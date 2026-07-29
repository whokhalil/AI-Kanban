const { query } = require("../config/db");
const ApiError = require("../utils/ApiError");
const asyncHandler = require("../utils/asyncHandler");

const requireBoardAccess = asyncHandler(async (req, _res, next) => {
    const boardId = req.params.boardId || req.params.id || req.body.board_id || req.query.board_id;

    if (!boardId) throw ApiError.badRequest("board id is required");

    console.log (boardId, req.user.id);

    const { rows } = await query(
        `select b.id, b.owner_id, m.role
        from boards b
        left join board_members m on m.board_id = b.id and m.user_id = $2
        where b.id = $1;`,
        [boardId, req.user.id]
    );

    console.log(rows)

    const board = rows[0];
    if (!board) throw ApiError.notFound("Board not found");

    const isOwner = board.owner_id === req.user.id;
    if (!isOwner && !board.role) {
        throw ApiError.forbidden("You do not have access to this board");
    }

    req.board = {
        id: board.id,
        owner_id: board.owner_id,
        role: isOwner ? "owner" : board.role
    };
    next();
});

module.exports = { requireBoardAccess };