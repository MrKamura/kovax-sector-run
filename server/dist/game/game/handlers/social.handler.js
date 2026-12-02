"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SocialHandler = void 0;
const constants_1 = require("../../config/constants");
/**
 * Social message handlers extracted from MessageHandlerService
 * Handles chat_message, chat_history_request, tournament_leaderboard, and request_exit message types
 */
class SocialHandler {
    constructor(services) {
        this.services = services;
    }
    async handleChatMessage(user, message, services) {
        const text = String(message.text ?? "").trim();
        if (!text)
            return;
        const safeText = text.slice(0, 240);
        const scope = message.scope === "private" ? "private" : message.scope === "global" ? "global" : "sector";
        const entry = services.presence.getEntry(user.id);
        const sectorId = entry?.sectorId ?? "unknown";
        const nickname = entry?.nickname ?? user.nickname ?? `Пилот ${user.id}`;
        if (scope === "private") {
            const targetUserId = Number(message.targetUserId);
            if (!Number.isFinite(targetUserId) || targetUserId <= 0 || targetUserId === user.id)
                return;
            if (!services.presence.hasClient(targetUserId))
                return;
            const chatEntry = {
                id: `pm-${Date.now()}-${user.id}-${targetUserId}`,
                userId: user.id,
                nickname,
                text: safeText,
                createdAt: Date.now(),
                targetUserId,
            };
            await services.chat.persistChatMessage(chatEntry, "private", "", services.db, targetUserId);
            services.broadcast.sendPrivateChat(chatEntry, user.id, targetUserId, services.presence);
            return;
        }
        const chatEntry = {
            id: `${Date.now()}-${user.id}`,
            userId: user.id,
            nickname,
            text: safeText,
            createdAt: Date.now(),
        };
        await services.chat.persistChatMessage(chatEntry, scope, sectorId, services.db);
        services.broadcast.broadcastChat(chatEntry, scope, sectorId, services.presence);
    }
    async handleChatHistoryRequest(user, message, socket, services) {
        const scope = message.scope === "private" ? "private" : message.scope === "global" ? "global" : "sector";
        if (scope === "private") {
            const targetUserId = Number(message.targetUserId);
            if (!Number.isFinite(targetUserId) || targetUserId <= 0)
                return;
            const messages = await services.chat.loadChatHistory("private", undefined, services.db, user.id, targetUserId);
            try {
                socket.send(JSON.stringify({
                    type: "chat_history",
                    scope: "private",
                    targetUserId,
                    messages,
                }));
            }
            catch {
                // ignore
            }
            return;
        }
        if (scope === "global") {
            const messages = await services.chat.loadChatHistory("global", undefined, services.db);
            try {
                socket.send(JSON.stringify({
                    type: "chat_history",
                    scope: "global",
                    messages,
                }));
            }
            catch {
                // ignore
            }
            return;
        }
        const entry = services.presence.getEntry(user.id);
        const sectorId = entry?.sectorId;
        if (!sectorId)
            return;
        const messages = await services.chat.loadChatHistory("sector", sectorId, services.db);
        try {
            socket.send(JSON.stringify({
                type: "chat_history",
                scope: "sector",
                sectorId,
                messages,
            }));
        }
        catch {
            // ignore
        }
    }
    async handleTournamentLeaderboard(_user, message, socket, services) {
        const tournament = services.tournament;
        if (!tournament)
            return;
        const validCategories = [
            "rating_total",
            "rating_week",
            "pve_total_kills",
            "pve_weekly_kills",
            "pve_best_streak",
            "pve_quests_week",
            "pvp_total_kills",
            "pvp_weekly_kills",
            "pvp_best_streak",
            "pvp_revenge_week",
        ];
        const category = typeof message.category === "string" && validCategories.includes(message.category)
            ? message.category
            : "rating_total";
        const limit = Math.min(50, Math.max(10, Number(message.limit) || 50));
        const list = await tournament.getLeaderboard(category, limit);
        try {
            socket.send(JSON.stringify({
                type: "tournament_leaderboard",
                category,
                list,
            }));
        }
        catch {
            // ignore
        }
    }
    handleRequestExit(user, socket, services) {
        const entry = services.presence.getEntry(user.id);
        if (entry) {
            const now = Date.now();
            entry.invulnerableUntil = Math.max(entry.invulnerableUntil || 0, now + constants_1.EXIT_GRACE_MS + 1000);
            services.presence.setEntry(user.id, entry);
            services.broadcast.broadcastPresence(entry.sectorId, services.presence);
            services.broadcast.sendSelfUpdate(user.id, { serverTime: now, invulnerableUntil: entry.invulnerableUntil }, services.presence);
            setTimeout(async () => {
                const current = services.presence.getEntry(user.id);
                if (current)
                    await services.player.savePlayerPosition(current, services.db);
                try {
                    socket.send(JSON.stringify({ type: "exit_ready" }));
                }
                catch {
                    // client may already be gone
                }
                socket.close(1000);
            }, constants_1.EXIT_GRACE_MS);
        }
        else {
            socket.close(1000);
        }
    }
    handle(user, message, socket, services) {
        if (message.type === "chat_message") {
            void this.handleChatMessage(user, message, services);
            return;
        }
        if (message.type === "chat_history_request") {
            void this.handleChatHistoryRequest(user, message, socket, services);
            return;
        }
        if (message.type === "tournament_leaderboard") {
            void this.handleTournamentLeaderboard(user, message, socket, services);
            return;
        }
        if (message.type === "request_exit") {
            this.handleRequestExit(user, socket, services);
            return;
        }
    }
}
exports.SocialHandler = SocialHandler;
