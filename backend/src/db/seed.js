require("dotenv").config();
const bcrypt = require("bcryptjs");
const { pool, withTransation } = require("../config/db");

const PASSWORD = "Test@1234";
const DAY = 86400000;
const COLUMNS = ["Todo", "In Progress", "Review", "Done"];

const USERS = [
  { key: "khalil", name: "Khalil Ullah", email: "khalil@xyz.com" },
  { key: "michika", name: "Michika Gayari", email: "michika@xyz.com"},
  { key: "super", name: "Super Man", email: "super@xyz.com" },
  { key: "iron", name: "Iron Man", email: "iron@xyz.com" },
  { key: "katrina", name: "Katrina Kaif", email: "katrina@xyz.com" },
  { key: "priyanka", name: "Priyanka Chopra", email: "priyanka@xyz.com" },
];

const BOARDS = [
    { 
        title: "Product Roadmap",
        description: "Participation planning", 
        color: "#2f8159", 
        owner: "khalil", 
        members: ["michika", "priyanka", "katrina"], 
        updatedDaysAgo: 0.3,
        tasks: [
            "Calculation Bugs", 
            "Prioritize backlog",
            "Amendment Calculation", 
            "Pricing experiment",
        ]
    },
    { 
        title: "Engineering Sprint",
        description: "Current two-week delivery sprint.", 
        color: "#c26a45",
        owner: "khalil", 
        members: ["michika", "super", "iron"], 
        updatedDaysAgo: 1.2,
        tasks: [
            "Refactor auth module", 
            "Fix websocket reconnect", 
            "Add rate limiting", 
            "Database index tuning", 
            "API pagination", 
            "Integration tests", 
            "Upgrade Node 22", 
            "Cache layer"
        ]
    }
];

const COL_CYCLE = [0, 1, 1, 2, 3, 0, 2, 3, 1, 3, 0 , 1];
const PRIO_CYCLE = ["medium", "high", "low", "urgent", "medium", "high", "low", "urgent"];
const DUE_CYCLE = [-9, 2, null, 5, -2, 14, 1, null, 20, -4, 6, 9, 3, null, 12, -1, 7];

const run = async () => {
    await withTransation(async (c) => {

        await c.query("delete from users where email = any($1)", [
            USERS.map((u) => u.email.toLowerCase())
        ]);

        const hash = await bcrypt.hash(PASSWORD, 10);
        const uid = {};
        for (const u of USERS) {
            const { rows } = await c.query(
                `insert into users (name, email, password_hash, created_at)
                values ($1, $2, $3, now() - interval '60 days') returning id`,
                [u.name, u.email.toLowerCase(), hash]
            );
            uid[u.key] = rows[0].id;
        }

        let taskTotal = 0;

        for (const b of BOARDS) {
            const ownerId = uid[b.owner];
            const updatedAt = new Date(Date.now() - b.updatedDaysAgo * DAY);


            const { rows: br } = await c.query(
                `insert into boards (title, description, color, owner_id, created_at, updated_at)
                values ($1, $2, $3, $4, now() - interval '45 days', $5) returning id`,
                [b.title, b.description, b.color, ownerId, updatedAt]
            );
            const boardId = br[0].id;

            let memberKeys = [b.owner, ...b.members];
            if (!memberKeys.includes("khalil")) memberKeys.push("khalil");
            memberKeys = [...new Set(memberKeys)];

            for (let mi = 0; mi < memberKeys.length; mi++) {
                const mk = memberKeys[mi];
                const role = mk === b.owner ? "owner" : mi === 1 ? "admin" : "member";

                await c.query(`
                    insert into board_members (board_id, user_id, role)
                    values ($1, $2, $3) on conflict do nothing`,
                [boardId, uid[mk], role]);
            }

            const colIds = [];

            for (let i= 0; i< COLUMNS.length; i++) {
                const { rows: cr } = await c.query(
                    `insert into columns (board_id, title, position)
                    values ($1, $2, $3) returning id`,
                    [boardId, COLUMNS[i], (i+1)*1000]
                );
                colIds.push(cr[0].id);
            }

            const assignPool = ["khalil", "khalil", ...memberKeys];

            for (let i = 0; i< b.tasks.length; i++) {
                const colIdx = COL_CYCLE[i % COL_CYCLE.length];
                const priority = PRIO_CYCLE[(i + b.title.length) % PRIO_CYCLE.length];
                const offset = DUE_CYCLE[(i+ b.tasks.length) % DUE_CYCLE.length];
                const dueDate = offset === null ? null : new Date(Date.now() + offset * DAY);
                const assigneeKey = i % 5 === 4 ? null : assignPool[i % assignPool.length];
                const assigneeId = assigneeKey ? uid[assigneeKey] : null;

                await c.query(
                    `insert into tasks
                    (board_id, column_id, title, description, priority, due_date, assignee_id, position, created_by, created_at, updated_at)
                    values ($1, $2, $3, $4, $5, $6, $7, $8, $9, now() - interval '20 days', $10)
                    `,
                    [
                        boardId,
                        colIds[colIdx],
                        b.tasks[i],
                        i % 3 === 0 ? `${b.tasks[i]} - details and acceptance criteria.` : null,
                        priority,
                        dueDate,
                        assigneeId,
                        (i + 1) * 1000,
                        ownerId,
                        updatedAt
                    ]
                );
                taskTotal += 1;
            }

            const ownerName = USERS.find((u) => u.key === b.owner).name;
            const acts = [
                {action: "board.created", message: `${ownerName} created the board`},
                {action: "task.created", message: `${ownerName} added "${b.tasks[0]}"`},
                {action: "task.moved", message: `${USERS.find((u) => u.key === memberKeys[1] || u.key === b.owner)?.name || ownerName} moved "${b.tasks[Math.min(3, b.tasks.length - 1)]}" to Done`},
            ];

            for (let ai = 0; ai < acts.length; ai++) {
                await c.query(`
                    insert into activities (board_id, user_id, action, message, created_at)
                    values ($1, $2, $3, $4, now() - ($5 || 'hours')::interval)`,
                [boardId, ownerId, acts[ai].action, acts[ai].message, (ai + 1) * 7]);
            }
        }

        return taskTotal;
    }).then((taskTotal) => {
        console.log(" Demo workspace seeded.");
        console.log(`   Users: ${USERS.length}  .   Boards: ${BOARDS.length} .  Tasks: ${taskTotal}`);
        console.log("   Login: khalil@xyz.com  /  Test@1234");
        console.log("   (teamates share the same password)");
    });
};


run().catch((err) => {
    console.log(err)
    console.error(" Seed failed:", err.message);
    process.exitCode = 1;
}).finally(() => pool.end());