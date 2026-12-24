import { Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';

export interface MentionParticipant {
  playerId: string;
  username: string;
}

export interface ChatMessage {
  id: string;
  sessionId: string;
  playerId: string;
  username: string;
  text: string;
  timestamp: number;
  mentions: string[];
}

export type AddChatMessageResult =
  { ok: true; message: ChatMessage } | { ok: false; error: string };

export const CHAT_MAX_MESSAGES_PER_ROOM = 50;
export const CHAT_MAX_TEXT_LENGTH = 180;
export const CHAT_RATE_LIMIT_MS = 500;

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

@Injectable()
export class ChatService {
  private readonly roomBuffers = new Map<string, ChatMessage[]>();
  private readonly lastSentAt = new Map<string, number>();

  /**
   * Trích xuất danh sách playerId được tag hợp lệ (hoặc 'ALL' cho @all).
   * - Sắp xếp tên người chơi theo độ dài giảm dần để tránh khớp nhầm tiền tố (vd: hao vs haonguyen).
   * - Kiểm tra ranh giới ký tự để không khớp nhầm chuỗi con hoặc địa chỉ email.
   * - Loại bỏ trùng lặp và không tự tính người gửi.
   */
  extractMentions(
    text: string,
    participants: MentionParticipant[],
    senderId: string,
  ): string[] {
    if (!text || !text.includes('@')) return [];

    const byNameDesc = participants
      .filter((p) => p.playerId && p.username && p.username.trim().length > 0)
      .map((p) => ({
        playerId: p.playerId,
        username: p.username.trim(),
        lower: p.username.trim().toLowerCase(),
      }))
      .sort((a, b) => b.username.length - a.username.length);

    const tokenMap = new Map<string, string[]>();
    for (const entry of byNameDesc) {
      const list = tokenMap.get(entry.lower) ?? [];
      list.push(entry.playerId);
      tokenMap.set(entry.lower, list);
    }

    const candidates = ['all', ...tokenMap.keys()].sort(
      (a, b) => b.length - a.length,
    );
    if (candidates.length === 0) return [];

    const pattern = candidates.map(escapeRegExp).join('|');
    const regex = new RegExp(
      `(?<![\\p{L}\\p{N}_@.])@(${pattern})(?=$|\\s|[),!?;:}\\]"']|\\.(?:$|\\s))`,
      'giu',
    );

    const mentioned = new Set<string>();
    let match: RegExpExecArray | null;
    while ((match = regex.exec(text)) !== null) {
      const rawToken = match[1]?.toLowerCase();
      if (!rawToken) continue;

      if (rawToken === 'all') {
        mentioned.add('ALL');
        continue;
      }

      const ids = tokenMap.get(rawToken);
      if (ids) {
        for (const id of ids) {
          if (id !== senderId) {
            mentioned.add(id);
          }
        }
      }
    }

    return Array.from(mentioned);
  }

  addMessage(params: {
    sessionId: string;
    playerId: string;
    username: string;
    text: string;
    participants?: MentionParticipant[];
    now?: number;
  }): AddChatMessageResult {
    const { sessionId, playerId, username, participants = [] } = params;
    const now = params.now ?? Date.now();

    if (!sessionId || !playerId) {
      return { ok: false, error: 'Thiếu thông tin phòng hoặc người chơi.' };
    }

    const trimmed = (params.text ?? '').trim();
    if (!trimmed) {
      return { ok: false, error: 'Tin nhắn không được để trống.' };
    }

    const rateKey = `${sessionId}:${playerId}`;
    const prevSent = this.lastSentAt.get(rateKey);
    if (prevSent !== undefined && now - prevSent < CHAT_RATE_LIMIT_MS) {
      return {
        ok: false,
        error: 'Bạn gửi quá nhanh, chờ chút rồi nhắn tiếp nhé!',
      };
    }

    const sanitizedText = trimmed.slice(0, CHAT_MAX_TEXT_LENGTH);
    const mentions = this.extractMentions(
      sanitizedText,
      participants,
      playerId,
    );

    const message: ChatMessage = {
      id: randomUUID(),
      sessionId,
      playerId,
      username: username.trim() || 'Người chơi',
      text: sanitizedText,
      timestamp: now,
      mentions,
    };

    const buffer = this.roomBuffers.get(sessionId) ?? [];
    buffer.push(message);
    if (buffer.length > CHAT_MAX_MESSAGES_PER_ROOM) {
      buffer.splice(0, buffer.length - CHAT_MAX_MESSAGES_PER_ROOM);
    }
    this.roomBuffers.set(sessionId, buffer);
    this.lastSentAt.set(rateKey, now);

    return { ok: true, message };
  }

  getHistory(sessionId: string): ChatMessage[] {
    if (!sessionId) return [];
    const buffer = this.roomBuffers.get(sessionId);
    return buffer ? [...buffer] : [];
  }

  clearRoom(sessionId: string): void {
    if (!sessionId) return;
    this.roomBuffers.delete(sessionId);
    const prefix = `${sessionId}:`;
    for (const key of this.lastSentAt.keys()) {
      if (key.startsWith(prefix)) {
        this.lastSentAt.delete(key);
      }
    }
  }
}
