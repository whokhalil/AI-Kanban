const { query } = require("../config/db");
const asyncHandler = require("../utils/asyncHandler");

const searchUsers = asyncHandler(async ( req, res) => {
    const q = (req.query.q || "").trim();
    if (q.length < 2) return res.json({users: []});

    const { rows } = await query(
        `select id, name, email, avatar_url
        from users where name ilike $1 or email ilike $1 order by name limit 10`,
        [`%${q}%`]
    );
    res.json({ users: rows });
});

module.exports = { searchUsers };