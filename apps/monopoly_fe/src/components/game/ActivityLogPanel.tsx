'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ScrollText,
  MessageCircle,
  Send,
  X,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Info,
} from 'lucide-react';
import type { ChatMessagePayload } from '@/game/services/socket.service';

export interface ActivityLogItem {
  id: string;
  message: string;
  type: 'info' | 'success' | 'warning' | 'error';
  time: string;
}

export type DrawerTab = 'chat' | 'log';

const QUICK_TAUNTS = [
  'Lắc nhẹ thôi!',
  'Bào tiền nào!',
  'Cứu tôi!',
  'Đừng vào đất tôi!',
  'Hên quá!',
];

// Bảng 8 màu nhân vật đồng bộ với PlayerScoreboard & Board3DPiecesLayer
const PLAYER_DOT_COLORS = [
  '#10b981', // emerald
  '#3b82f6', // blue
  '#f59e0b', // amber
  '#a855f7', // purple
  '#ec4899', // pink
  '#f43f5e', // rose
  '#14b8a6', // teal
  '#6366f1', // indigo
];

interface MentionCandidate {
  key: string;
  token: string;
  label: string;
  sublabel?: string;
  color: string;
  isAll?: boolean;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function renderChatTextWithMentions(
  text: string,
  players: any[],
  currentPlayerId: string,
): React.ReactNode {
  if (!text || !text.includes('@')) return text;

  const byNameDesc = players
    .filter((p) => p?.id && p?.user?.username?.trim())
    .map((p) => ({
      id: p.id as string,
      username: (p.user.username as string).trim(),
      lower: (p.user.username as string).trim().toLowerCase(),
    }))
    .sort((a, b) => b.username.length - a.username.length);

  const tokenMap = new Map<string, string[]>();
  for (const entry of byNameDesc) {
    const list = tokenMap.get(entry.lower) ?? [];
    list.push(entry.id);
    tokenMap.set(entry.lower, list);
  }

  const candidates = ['all', ...tokenMap.keys()].sort(
    (a, b) => b.length - a.length,
  );
  if (candidates.length === 0) return text;

  const pattern = candidates.map(escapeRegExp).join('|');
  const regex = new RegExp(
    `(?<![\\p{L}\\p{N}_@.])@(${pattern})(?=$|\\s|[),!?;:}\\]"']|\\.(?:$|\\s))`,
    'giu',
  );

  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    const start = match.index;
    const fullMatch = match[0];
    const rawToken = match[1]?.toLowerCase() ?? '';

    if (start > lastIndex) {
      nodes.push(text.slice(lastIndex, start));
    }

    const ids = tokenMap.get(rawToken) ?? [];
    const targetsMe = rawToken === 'all' || ids.includes(currentPlayerId);

    nodes.push(
      <span
        key={`mention-${start}`}
        className={`inline-block rounded px-1 leading-tight border ${
          targetsMe
            ? 'bg-amber-300/90 border-amber-700/70 text-slate-950 font-extrabold'
            : 'bg-sky-100 border-sky-400/70 text-sky-900 font-bold'
        }`}
      >
        {fullMatch}
      </span>,
    );

    lastIndex = start + fullMatch.length;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes.length > 0 ? nodes : text;
}

interface ActivityLogPanelProps {
  logs: ActivityLogItem[];
  chatMessages: ChatMessagePayload[];
  players: any[];
  currentPlayerId: string;
  isOpen: boolean;
  activeTab: DrawerTab;
  unreadLogCount: number;
  unreadChatCount: number;
  hasUnreadMention?: boolean;
  typingUsernames: string[];
  compact?: boolean;
  onToggle: () => void;
  onSelectTab: (tab: DrawerTab) => void;
  onSendChat: (text: string) => Promise<{ ok: boolean; error?: string }>;
  onTypingChange: (isTyping: boolean) => void;
}

export const ActivityLogPanel: React.FC<ActivityLogPanelProps> = ({
  logs,
  chatMessages,
  players,
  currentPlayerId,
  isOpen,
  activeTab,
  unreadLogCount,
  unreadChatCount,
  hasUnreadMention = false,
  typingUsernames,
  compact = false,
  onToggle,
  onSelectTab,
  onSendChat,
  onTypingChange,
}) => {
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);

  // State gợi ý tag @
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [mentionStartIndex, setMentionStartIndex] = useState<number>(-1);
  const [mentionDismissed, setMentionDismissed] = useState(false);
  const [activeMentionIdx, setActiveMentionIdx] = useState(0);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const lastTypingEmitRef = useRef<number>(0);
  const stopTypingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const errorTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (isOpen && activeTab === 'chat') {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [chatMessages.length, isOpen, activeTab]);

  useEffect(() => {
    return () => {
      if (stopTypingTimerRef.current) clearTimeout(stopTypingTimerRef.current);
      if (errorTimerRef.current) clearTimeout(errorTimerRef.current);
    };
  }, []);

  const showTempError = (msg: string) => {
    setChatError(msg);
    if (errorTimerRef.current) clearTimeout(errorTimerRef.current);
    errorTimerRef.current = setTimeout(() => setChatError(null), 2600);
  };

  const getPlayerColor = (pid: string): string => {
    const activePlayers = players.filter((p) => p.role !== 'SPECTATOR');
    const idx = activePlayers.findIndex((p) => p.id === pid);
    if (idx === -1) return '#64748b';
    return PLAYER_DOT_COLORS[idx % PLAYER_DOT_COLORS.length];
  };

  const formatChatTime = (ts: number): string => {
    try {
      return new Date(ts).toLocaleTimeString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return '';
    }
  };

  const mentionSuggestions = useMemo<MentionCandidate[]>(() => {
    if (mentionQuery === null || mentionDismissed) return [];
    const q = mentionQuery.toLowerCase();

    const list: MentionCandidate[] = [];
    if ('all'.startsWith(q)) {
      list.push({
        key: 'ALL',
        token: 'all',
        label: '@all',
        sublabel: 'Gọi cả bàn',
        color: '#f59e0b',
        isAll: true,
      });
    }

    const seen = new Set<string>();
    const activePlayers = players.filter((p) => p.role !== 'SPECTATOR');
    activePlayers.forEach((p, idx) => {
      const name = p?.user?.username?.trim();
      if (!p?.id || !name || p.id === currentPlayerId || seen.has(p.id)) return;
      seen.add(p.id);
      if (!name.toLowerCase().includes(q)) return;
      list.push({
        key: p.id,
        token: name,
        label: name,
        color: PLAYER_DOT_COLORS[idx % PLAYER_DOT_COLORS.length],
      });
    });

    return list;
  }, [mentionQuery, mentionDismissed, players, currentPlayerId]);

  const isMentionPopoverOpen =
    mentionQuery !== null && !mentionDismissed && mentionSuggestions.length > 0;
  const safeMentionIdx =
    mentionSuggestions.length > 0
      ? activeMentionIdx % mentionSuggestions.length
      : 0;

  const updateMentionState = (value: string, cursorPos: number | null) => {
    const pos = cursorPos ?? value.length;
    const beforeCursor = value.slice(0, pos);
    const match = beforeCursor.match(/(?:^|\s)@([^\s@]*)$/);

    if (match) {
      const query = match[1] ?? '';
      const atIdx = pos - query.length - 1;
      setMentionQuery(query);
      setMentionStartIndex(atIdx);
      setMentionDismissed(false);
      setActiveMentionIdx(0);
    } else {
      setMentionQuery(null);
      setMentionStartIndex(-1);
      setMentionDismissed(false);
    }
  };

  const insertMention = (candidate: MentionCandidate) => {
    const input = inputRef.current;
    const cursorPos = input?.selectionStart ?? draft.length;
    if (mentionStartIndex < 0) return;

    const insertion = `@${candidate.token} `;
    const nextDraft =
      draft.slice(0, mentionStartIndex) + insertion + draft.slice(cursorPos);
    const clipped = nextDraft.slice(0, 180);
    const nextCursor = Math.min(mentionStartIndex + insertion.length, clipped.length);

    setDraft(clipped);
    setMentionQuery(null);
    setMentionStartIndex(-1);
    setMentionDismissed(false);
    setActiveMentionIdx(0);

    requestAnimationFrame(() => {
      inputRef.current?.focus();
      inputRef.current?.setSelectionRange(nextCursor, nextCursor);
    });
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setDraft(val);
    updateMentionState(val, e.target.selectionStart);

    const hasContent = val.trim().length > 0;
    const now = Date.now();

    if (hasContent) {
      // Throttle emit typing tối đa 1.5s/lần
      if (now - lastTypingEmitRef.current >= 1500) {
        lastTypingEmitRef.current = now;
        onTypingChange(true);
      }
      if (stopTypingTimerRef.current) clearTimeout(stopTypingTimerRef.current);
      stopTypingTimerRef.current = setTimeout(() => {
        onTypingChange(false);
      }, 2400);
    } else {
      if (stopTypingTimerRef.current) clearTimeout(stopTypingTimerRef.current);
      onTypingChange(false);
    }
  };

  const submitMessage = async (textToSend: string, clearDraft: boolean) => {
    const cleaned = textToSend.trim();
    if (!cleaned || sending) return;

    setSending(true);
    if (stopTypingTimerRef.current) clearTimeout(stopTypingTimerRef.current);
    onTypingChange(false);

    const res = await onSendChat(cleaned);
    setSending(false);

    if (res.ok) {
      if (clearDraft) {
        setDraft('');
        setMentionQuery(null);
        setMentionStartIndex(-1);
        setMentionDismissed(false);
      }
      setChatError(null);
    } else if (res.error) {
      showTempError(res.error);
    }
  };

  const renderIcon = (type: ActivityLogItem['type']) => {
    switch (type) {
      case 'success':
        return <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />;
      case 'warning':
        return <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />;
      case 'error':
        return <XCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />;
      default:
        return <Info className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />;
    }
  };

  const typingText =
    typingUsernames.length === 0
      ? null
      : typingUsernames.length === 1
        ? `${typingUsernames[0]} đang nhập...`
        : `${typingUsernames.slice(0, 2).join(', ')} đang nhập...`;

  return (
    <>
      {compact && isOpen && (
        <div
          className="fixed inset-0 bg-slate-950/25 z-[144]"
          onClick={onToggle}
          aria-hidden="true"
        />
      )}
      <div
        className={`absolute z-[145] flex flex-col items-start ${
          compact ? 'gap-1.5' : 'bottom-5 left-6 gap-2.5'
        }`}
        style={
          compact
            ? {
                bottom: 'max(8px, var(--safe-bottom))',
                left: 'max(8px, var(--safe-left))',
              }
            : undefined
        }
      >
        {isOpen && (
          <div
            className={`bg-panel-tactile rounded-2xl overflow-visible animate-toast-pop flex flex-col ${
              compact
                ? 'w-[min(320px,calc(100vw-24px))] max-h-[calc(100dvh-54px)]'
                : 'w-80'
            }`}
          >
          {/* Header 2 tab: Chat | Nhật ký */}
          <div className="bg-[#f4f1ea] border-b border-[#e2ddd2] rounded-t-2xl px-2.5 py-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 flex-1 min-w-0">
              <button
                type="button"
                onClick={() => onSelectTab('chat')}
                className={`flex-1 py-1.5 px-2.5 rounded-xl text-xs font-display font-bold uppercase tracking-wide flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  activeTab === 'chat'
                    ? 'bg-amber-400 text-amber-950'
                    : 'bg-transparent text-slate-600 hover:bg-[#e8e3d9]'
                }`}
              >
                <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                <span>Chat</span>
                {activeTab !== 'chat' && hasUnreadMention && (
                  <span
                    title="Có người nhắc đến bạn"
                    className="min-w-[18px] h-[18px] px-1 rounded-full bg-amber-300 text-amber-950 text-[10px] font-bold flex items-center justify-center leading-none"
                  >
                    @
                  </span>
                )}
                {activeTab !== 'chat' && unreadChatCount > 0 && (
                  <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center leading-none">
                    {unreadChatCount > 9 ? '9+' : unreadChatCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => onSelectTab('log')}
                className={`flex-1 py-1.5 px-2.5 rounded-xl text-xs font-display font-bold uppercase tracking-wide flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  activeTab === 'log'
                    ? 'bg-amber-400 text-amber-950'
                    : 'bg-transparent text-slate-600 hover:bg-[#e8e3d9]'
                }`}
              >
                <ScrollText className="w-3.5 h-3.5 shrink-0" />
                <span>Nhật ký</span>
                {activeTab !== 'log' && unreadLogCount > 0 && (
                  <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center leading-none">
                    {unreadLogCount > 9 ? '9+' : unreadLogCount}
                  </span>
                )}
              </button>
            </div>

            <button
              type="button"
              onClick={onToggle}
              className="p-1.5 rounded-lg hover:bg-slate-900/10 text-slate-700 transition-colors cursor-pointer shrink-0"
              title="Thu gọn"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Nội dung Tab Chat */}
          {activeTab === 'chat' ? (
            <div
              className={`${
                compact ? 'p-2 flex-1 min-h-0' : 'p-3'
              } flex flex-col gap-2`}
            >
              {/* Danh sách tin nhắn */}
              <div
                className={`${
                  compact ? 'flex-1 min-h-[96px] max-h-[34dvh]' : 'h-56'
                } overflow-y-auto custom-scrollbar flex flex-col gap-2 pr-0.5`}
              >
                {chatMessages.length === 0 ? (
                  <div className="bg-inset-well rounded-xl py-8 px-3 text-center text-xs font-semibold text-slate-500 italic my-auto">
                    Chưa có tin nhắn nào. Cà khịa nhẹ một câu nhé!
                  </div>
                ) : (
                  chatMessages.map((msg) => {
                    const isMine = msg.playerId === currentPlayerId;
                    const dotColor = getPlayerColor(msg.playerId);
                    const isMentionedMe =
                      !isMine &&
                      Array.isArray(msg.mentions) &&
                      (msg.mentions.includes(currentPlayerId) ||
                        msg.mentions.includes('ALL'));

                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                      >
                        <div
                          className={`max-w-[88%] rounded-xl px-2.5 py-1.5 ${
                            isMentionedMe
                              ? 'bg-amber-50 border border-amber-400 text-slate-900'
                              : isMine
                                ? 'bg-emerald-50 text-slate-900'
                                : 'bg-[#f4f1ea] text-slate-900'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 mb-0.5">
                            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-800 truncate">
                              <span
                                className="w-2 h-2 rounded-full shrink-0"
                                style={{ backgroundColor: dotColor }}
                              />
                              <span className="truncate">
                                {isMine ? 'Bạn' : msg.username}
                              </span>
                            </span>
                            <span className="text-[10px] font-bold text-slate-400 tabular-nums shrink-0">
                              {formatChatTime(msg.timestamp)}
                            </span>
                          </div>
                          <p className="text-xs font-semibold text-slate-800 leading-snug break-words">
                            {renderChatTextWithMentions(
                              msg.text,
                              players,
                              currentPlayerId,
                            )}
                          </p>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={chatEndRef} />
              </div>

              {/* Dòng chữ tĩnh hiển thị người đang nhập */}
              {typingText && (
                <div className="text-[11px] font-bold text-slate-500 italic px-1 leading-tight">
                  {typingText}
                </div>
              )}

              {/* Dãy 5 nút chat nhanh cà khịa 1 chạm */}
              <div className="flex flex-wrap gap-1">
                {QUICK_TAUNTS.map((taunt) => (
                  <button
                    key={taunt}
                    type="button"
                    disabled={sending}
                    onClick={() => void submitMessage(taunt, false)}
                    className="px-2 py-1 rounded-lg bg-[#f4f1ea] hover:bg-amber-100 text-[10px] font-bold text-slate-700 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {taunt}
                  </button>
                ))}
              </div>

              {/* Thông báo nhẹ nếu chạm rate limit / lỗi gửi */}
              {chatError && (
                <div className="text-[11px] font-bold text-red-600 px-1 leading-tight">
                  {chatError}
                </div>
              )}

              {/* Ô nhập tin nhắn + Popover gợi ý @tag */}
              <div className="relative flex items-center gap-1.5">
                {isMentionPopoverOpen && (
                  <div className="absolute bottom-full left-0 right-0 mb-1.5 z-50 bg-panel-tactile rounded-xl p-1.5 max-h-44 overflow-y-auto custom-scrollbar flex flex-col gap-1">
                    {mentionSuggestions.map((candidate, idx) => {
                      const isActive = idx === safeMentionIdx;
                      return (
                        <button
                          key={candidate.key}
                          type="button"
                          onMouseEnter={() => setActiveMentionIdx(idx)}
                          onMouseDown={(e) => {
                            e.preventDefault();
                            insertMention(candidate);
                          }}
                          className={`w-full px-2.5 py-1.5 rounded-lg flex items-center justify-between gap-2 text-left text-xs transition-colors cursor-pointer ${
                            isActive
                              ? 'bg-amber-200 text-slate-950 font-extrabold'
                              : 'bg-[#faf6ec] text-slate-800 font-bold hover:bg-amber-100'
                          }`}
                        >
                          <span className="inline-flex items-center gap-2 min-w-0">
                            <span
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{ backgroundColor: candidate.color }}
                            />
                            <span className="truncate">{candidate.label}</span>
                          </span>
                          {candidate.sublabel && (
                            <span className="text-[10px] font-bold text-slate-500 shrink-0">
                              {candidate.sublabel}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}

                <input
                  ref={inputRef}
                  type="text"
                  value={draft}
                  maxLength={180}
                  onChange={handleInputChange}
                  onClick={(e) =>
                    updateMentionState(
                      e.currentTarget.value,
                      e.currentTarget.selectionStart,
                    )
                  }
                  onKeyUp={(e) => {
                    if (
                      ['ArrowUp', 'ArrowDown', 'Enter', 'Tab', 'Escape'].includes(
                        e.key,
                      )
                    ) {
                      return;
                    }
                    updateMentionState(
                      e.currentTarget.value,
                      e.currentTarget.selectionStart,
                    );
                  }}
                  onKeyDown={(e) => {
                    if (isMentionPopoverOpen) {
                      if (e.key === 'ArrowDown') {
                        e.preventDefault();
                        setActiveMentionIdx(
                          (prev) => (prev + 1) % mentionSuggestions.length,
                        );
                        return;
                      }
                      if (e.key === 'ArrowUp') {
                        e.preventDefault();
                        setActiveMentionIdx(
                          (prev) =>
                            (prev - 1 + mentionSuggestions.length) %
                            mentionSuggestions.length,
                        );
                        return;
                      }
                      if (e.key === 'Tab' || e.key === 'Enter') {
                        e.preventDefault();
                        insertMention(mentionSuggestions[safeMentionIdx]);
                        return;
                      }
                      if (e.key === 'Escape') {
                        e.preventDefault();
                        setMentionDismissed(true);
                        return;
                      }
                    }

                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void submitMessage(draft, true);
                    }
                  }}
                  placeholder="Nhắn gì đó... (gõ @ để tag)"
                  className="bg-input-tactile flex-1 min-w-0 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none"
                />
                <button
                  type="button"
                  disabled={sending || !draft.trim()}
                  onClick={() => void submitMessage(draft, true)}
                  className="btn-3d-base btn-3d-emerald p-2 rounded-xl shrink-0 disabled:opacity-50"
                  title="Gửi tin nhắn"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ) : (
            /* Nội dung Tab Nhật ký */
            <div
              className={`${
                compact ? 'p-2 flex-1 min-h-0 max-h-[48dvh]' : 'p-3 max-h-72'
              } overflow-y-auto custom-scrollbar flex flex-col gap-2`}
            >
              {logs.length === 0 ? (
                <div className="bg-inset-well rounded-xl py-6 px-3 text-center text-xs font-semibold text-slate-500 italic">
                  Chưa có hoạt động nào trong ván đấu
                </div>
              ) : (
                logs.map((item) => (
                  <div
                    key={item.id}
                    className="bg-inset-well rounded-xl px-3 py-2 flex items-start gap-2 text-xs"
                  >
                    {renderIcon(item.type)}
                    <div className="flex-1 min-w-0">
                      <p className="text-slate-800 font-semibold leading-snug break-words">
                        {item.message}
                      </p>
                    </div>
                    <span className="text-[10px] font-bold text-slate-400 shrink-0 mt-0.5 tabular-nums">
                      {item.time}
                    </span>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      )}

      {/* Nút mở ngăn kéo góc dưới trái — tách riêng unreadLogCount để không hiện đỏ 9+ do log game */}
      <button
        type="button"
        onClick={onToggle}
        className={`btn-3d-base ${
          compact ? 'px-2.5 py-1.5 text-[11px] gap-1.5 rounded-xl' : 'px-3.5 py-2 text-xs gap-2'
        } flex items-center relative ${
          isOpen ? 'btn-3d-gold' : 'btn-3d-slate'
        }`}
      >
        <MessageCircle className={compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
        <span>{compact ? 'Chat' : 'Chat & Nhật ký'}</span>
        {!isOpen && hasUnreadMention && (
          <span
            title="Có người nhắc đến bạn trong chat"
            className="min-w-[18px] h-[18px] px-1 rounded-full bg-amber-300 text-amber-950 text-[10px] font-bold flex items-center justify-center leading-none"
          >
            @
          </span>
        )}
        {!isOpen && unreadChatCount > 0 && (
          <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center leading-none">
            {unreadChatCount > 9 ? '9+' : unreadChatCount}
          </span>
        )}
      </button>
      </div>
    </>
  );
};
