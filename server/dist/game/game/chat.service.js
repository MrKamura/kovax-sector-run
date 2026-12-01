"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ChatService = void 0;
const constants_1 = require("../config/constants");
class ChatService {
    constructor(db) {
        this.db = db;
    }
    async loadChatHistory(scope, sectorId, db, myUserId, targetUserId) {
        const dbService = db ?? this.db;
        try {
            if (scope === "global") {
                const rows = await dbService.pool.query(`SELECT id, user_id, nickname, text, created_at FROM chat_messages 
           WHERE scope = 'global' 
           ORDER BY created_at DESC 
           LIMIT $1`, [constants_1.CHAT_HISTORY_LIMIT]);
                return rows.rows
                    .map((row) => ({
                    id: String(row.id),
                    userId: Number(row.user_id),
                    nickname: String(row.nickname),
                    text: String(row.text),
                    createdAt: Number(row.created_at),
                }))
                    .reverse();
            }
            if (scope === "private" && myUserId != null && targetUserId != null) {
                const rows = await dbService.pool.query(`SELECT id, user_id, nickname, text, created_at, target_user_id 
           FROM chat_messages 
           WHERE scope = 'private' AND 
                 (user_id = $1 AND target_user_id = $2 OR 
                  user_id = $2 AND target_user_id = $1)
           ORDER BY created_at ASC 
           LIMIT $3`, [myUserId, targetUserId, constants_1.CHAT_HISTORY_LIMIT]);
                return rows.rows.map((row) => ({
                    id: String(row.id),
                    userId: Number(row.user_id),
                    nickname: String(row.nickname),
                    text: String(row.text),
                    createdAt: Number(row.created_at),
                    targetUserId: row.target_user_id != null ? Number(row.target_user_id) : null,
                }));
            }
            if (!sectorId)
                return [];
            const rows = await dbService.pool.query(`SELECT id, user_id, nickname, text, created_at FROM chat_messages 
         WHERE scope = 'sector' AND sector_id = $1 
         ORDER BY created_at DESC 
         LIMIT $2`, [sectorId, constants_1.CHAT_HISTORY_LIMIT]);
            return rows.rows
                .map((row) => ({
                id: String(row.id),
                userId: Number(row.user_id),
                nickname: String(row.nickname),
                text: String(row.text),
                createdAt: Number(row.created_at),
            }))
                .reverse();
        }
        catch (err) {
            console.error("Failed to load chat history:", err);
            return [];
        }
    }
    async persistChatMessage(message, scope, sectorId, db, targetUserId) {
        const dbService = db ?? this.db;
        try {
            const existing = await dbService.pool.query(`SELECT id FROM chat_messages WHERE id = $1`, [message.id]);
            const createdAtMs = Number(message.createdAt);
            if (existing.rows.length > 0) {
                await dbService.pool.query(`UPDATE chat_messages SET 
           scope = $1, 
           sector_id = $2, 
           target_user_id = $3, 
           user_id = $4, 
           nickname = $5, 
           text = $6, 
           created_at = $7 
           WHERE id = $8`, [
                    scope,
                    scope === "global" ? null : sectorId,
                    scope === "private" ? targetUserId ?? null : null,
                    message.userId,
                    message.nickname,
                    message.text,
                    createdAtMs,
                    message.id,
                ]);
            }
            else {
                await dbService.pool.query(`INSERT INTO chat_messages 
           (id, scope, sector_id, target_user_id, user_id, nickname, text, created_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`, [
                    message.id,
                    scope,
                    scope === "global" ? null : sectorId,
                    scope === "private" ? targetUserId ?? null : null,
                    message.userId,
                    message.nickname,
                    message.text,
                    createdAtMs,
                ]);
            }
        }
        catch (err) {
            console.error("Failed to persist chat message:", err);
        }
    }
}
exports.ChatService = ChatService;
