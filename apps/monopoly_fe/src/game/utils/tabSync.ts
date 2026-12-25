export type CrossTabEvent =
  | { type: 'AUTH_LOGIN'; token: string }
  | { type: 'AUTH_LOGOUT' }
  | { type: 'USERNAME_UPDATED'; username: string }
  | {
      type: 'ROOM_JOINED';
      sessionId: string;
      playerId: string;
      role: string;
    }
  | { type: 'ROOM_LEFT'; sessionId?: string }
  | { type: 'GAME_STATE_SYNC'; sessionId: string };

interface CrossTabEnvelope {
  senderTabId: string;
  timestamp: number;
  event: CrossTabEvent;
}

const CHANNEL_NAME = 'monopoly_cross_tab_v1';
const STORAGE_PING_KEY = 'monopoly_cross_tab_ping_v1';

const currentTabId =
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `tab-${Date.now()}-${Math.random().toString(36).slice(2)}`;

let sharedChannel: BroadcastChannel | null = null;

function getChannel(): BroadcastChannel | null {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') {
    return null;
  }
  if (!sharedChannel) {
    try {
      sharedChannel = new BroadcastChannel(CHANNEL_NAME);
    } catch {
      sharedChannel = null;
    }
  }
  return sharedChannel;
}

/**
 * Phát thông điệp đồng bộ tức thì tới tất cả các tab khác đang mở cùng trình duyệt
 * (kết hợp BroadcastChannel và localStorage ping dự phòng).
 */
export function broadcastTabEvent(event: CrossTabEvent): void {
  if (typeof window === 'undefined') return;

  const envelope: CrossTabEnvelope = {
    senderTabId: currentTabId,
    timestamp: Date.now(),
    event,
  };

  const channel = getChannel();
  if (channel) {
    try {
      channel.postMessage(envelope);
    } catch {
      // ignore
    }
  }

  try {
    window.localStorage.setItem(STORAGE_PING_KEY, JSON.stringify(envelope));
  } catch {
    // ignore
  }
}

/**
 * Lắng nghe sự kiện đồng bộ từ các tab khác trên cùng trình duyệt.
 * Tự động lọc bỏ sự kiện do chính tab hiện tại phát ra và chống trùng lặp giữa BroadcastChannel & storage.
 */
export function subscribeTabEvents(
  handler: (event: CrossTabEvent) => void,
): () => void {
  if (typeof window === 'undefined') return () => {};

  let lastSeenKey = '';

  const deliver = (raw: unknown) => {
    if (!raw || typeof raw !== 'object') return;
    const env = raw as Partial<CrossTabEnvelope>;
    if (!env.senderTabId || env.senderTabId === currentTabId || !env.event) {
      return;
    }
    const dedupeKey = `${env.senderTabId}:${env.timestamp}:${env.event.type}`;
    if (dedupeKey === lastSeenKey) return;
    lastSeenKey = dedupeKey;
    handler(env.event);
  };

  const channel = getChannel();
  const onChannelMessage = (e: MessageEvent) => {
    deliver(e.data);
  };
  if (channel) {
    channel.addEventListener('message', onChannelMessage);
  }

  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_PING_KEY && e.newValue) {
      try {
        deliver(JSON.parse(e.newValue));
      } catch {
        // ignore
      }
      return;
    }

    // Dự phòng khi localStorage bị sửa/xóa trực tiếp
    if (e.key === 'monopoly_jwt') {
      if (e.newValue) {
        handler({ type: 'AUTH_LOGIN', token: e.newValue });
      } else {
        handler({ type: 'AUTH_LOGOUT' });
      }
      return;
    }

    if (e.key === 'monopoly_active_session') {
      if (!e.newValue) {
        handler({ type: 'ROOM_LEFT' });
      } else {
        try {
          const parsed = JSON.parse(e.newValue) as {
            sessionId?: string;
            playerId?: string;
            role?: string;
          };
          if (parsed?.sessionId && parsed?.playerId) {
            handler({
              type: 'ROOM_JOINED',
              sessionId: parsed.sessionId,
              playerId: parsed.playerId,
              role: parsed.role || 'PLAYER',
            });
          }
        } catch {
          // ignore
        }
      }
    }
  };

  window.addEventListener('storage', onStorage);

  return () => {
    if (channel) {
      channel.removeEventListener('message', onChannelMessage);
    }
    window.removeEventListener('storage', onStorage);
  };
}
