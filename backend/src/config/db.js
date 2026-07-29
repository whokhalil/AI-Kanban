const { Pool } = require("pg");

const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: {rejectUnauthorized: false},
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 30000
});

pool.on("error", (err) => {
    console.log("Unexpected PostgreSQL pool error:", err);
});

const query = (text, params) => pool.query(text, params);

const withTransation = async (callback) => {
    const client = await pool.connect();
    try {
        await client.query("begin");
        const result = await callback(client);
        await client.query("commit");
        return result;
    } catch (error) {
        await client.query("rollback");
        throw error;
    } finally {
        client.release();
    }
}

module.exports = { pool, query, withTransation };