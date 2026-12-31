import { io, Socket } from 'socket.io-client';

export interface ChatMessagePayload {
  id: string;
  sessionId: string;
  playerId: string;
  username: string;
  text: string;
  timestamp: number;
  mentions?: string[];
}

export interface ChatTypingPayload {
  playerId: string;
  username: string;
  isTyping: boolean;
}

export interface SendChatAck {
  ok: boolean;
  id?: string;
  message?: ChatMessagePayload;
  error?: string;
}

export type CharacterType = 'male' | 'female' | 'y';

export interface BuyoutOfferPayload {
  type: 'BUYOUT_OFFER';
  tileId: number;
  tileName: string;
  houses: number;
  buyerId: string;
  sellerId: string;
  sellerUsername: string;
  basePrice: number;
  buyerBalance: number;
  nextTurnId: string;
}

export interface ActiveNegotiationPayload {
  tileId: number;
  tileName: string;
  houses: number;
  buyerId: string;
  buyerUsername: string;
  sellerId: string;
  sellerUsername: string;
  basePrice: number;
  currentOffer: number;
  proposerId: string;
  responderId: string;
  round: number;
  maxRounds: number;
  expiresAt: number;
  nextTurnId: string;
  buyerBalance: number;
}

export type ThrowableItemType =
  | 'brick'
  | 'rock'
  | 'slipper'
  | 'tomato'
  | 'boba';

export interface TalismanPlacedPayload {
  id: string;
  playerId: string;
  username: string;
  tilePosition: number;
  angle: number;
  expiresAt: number;
}

export interface TalismanTriggeredPayload {
  sessionId: string;
  tilePosition: number;
  victimPlayerId: string;
  victimUsername: string;
  ownerUsernames: string[];
  talismanIds: string[];
}

export interface ItemThrownPayload {
  id: string;
  fromPlayerId: string;
  fromUsername: string;
  targetPlayerId: string;
  targetUsername: string;
  item: ThrowableItemType;
  createdAt: number;
}

export interface InteractionAck {
  ok: boolean;
  id?: string;
  talisman?: TalismanPlacedPayload;
  error?: string;
}

class SocketService {
  private socket: Socket | null = null;
  private listeners: Record<string, Function[]> = {};

  connect() {
    if (this.socket) return;

    const apiUrl = (
      process.env.NEXT_PUBLIC_SOCKET_URL ||
      process.env.NEXT_PUBLIC_API_URL ||
      'http://localhost:3000'
    ).replace(/\/+$/, '');
    this.socket = io(`${apiUrl}/game`, {
      transports: ['websocket', 'polling'],
      extraHeaders: {
        'ngrok-skip-browser-warning': 'true',
      },
    });

    this.socket.on('connect', () => {
      console.log('Connected to Game Socket Gateway');
      this.emitLocal('SOCKET_CONNECTED', {});
    });

    this.socket.on('disconnect', (reason) => {
      console.warn('Disconnected from Game Socket Gateway:', reason);
      this.emitLocal('SOCKET_DISCONNECTED', { reason });
    });

    // Listeners for game events
    this.socket.on('CHAT_MESSAGE', (data) => this.emitLocal('CHAT_MESSAGE', data));
    this.socket.on('CHAT_TYPING', (data) => this.emitLocal('CHAT_TYPING', data));
    this.socket.on('TALISMAN_PLACED', (data) => this.emitLocal('TALISMAN_PLACED', data));
    this.socket.on('TALISMAN_TRIGGERED', (data) => this.emitLocal('TALISMAN_TRIGGERED', data));
    this.socket.on('ITEM_THROWN', (data) => this.emitLocal('ITEM_THROWN', data));
    this.socket.on('PLAYER_JOINED', (data) => this.emitLocal('PLAYER_JOINED', data));
    this.socket.on('PLAYER_READY_UPDATED', (data) => this.emitLocal('PLAYER_READY_UPDATED', data));
    this.socket.on('GAME_STARTED', (data) => this.emitLocal('GAME_STARTED', data));
    this.socket.on('PLAYER_CHARACTER_UPDATED', (data) => this.emitLocal('PLAYER_CHARACTER_UPDATED', data));
    this.socket.on('BUYOUT_OFFER_AVAILABLE', (data) => this.emitLocal('BUYOUT_OFFER_AVAILABLE', data));
    this.socket.on('BUYOUT_NEGOTIATION_UPDATED', (data) => this.emitLocal('BUYOUT_NEGOTIATION_UPDATED', data));
    this.socket.on('BUYOUT_COMPLETED', (data) => this.emitLocal('BUYOUT_COMPLETED', data));
    this.socket.on('BUYOUT_CANCELLED', (data) => this.emitLocal('BUYOUT_CANCELLED', data));
    this.socket.on('PLAYER_MOVED', (data) => this.emitLocal('PLAYER_MOVED', data));
    this.socket.on('PROPERTY_BOUGHT', (data) => this.emitLocal('PROPERTY_BOUGHT', data));
    this.socket.on('PROPERTY_UPGRADED', (data) => this.emitLocal('PROPERTY_UPGRADED', data));
    this.socket.on('JAIL_FINE_PAID', (data) => this.emitLocal('JAIL_FINE_PAID', data));
    this.socket.on('UTILITY_RENT_RESOLVED', (data) => this.emitLocal('UTILITY_RENT_RESOLVED', data));
    this.socket.on('RENT_PAID', (data) => this.emitLocal('RENT_PAID', data));
    this.socket.on('PROPERTY_MORTGAGED', (data) => this.emitLocal('PROPERTY_MORTGAGED', data));
    this.socket.on('PROPERTY_UNMORTGAGED', (data) => this.emitLocal('PROPERTY_UNMORTGAGED', data));
    this.socket.on('JAIL_CARD_USED', (data) => this.emitLocal('JAIL_CARD_USED', data));
    this.socket.on('GAME_RESET', () => this.emitLocal('GAME_RESET', {}));
    this.socket.on('ROOM_DELETED', () => this.emitLocal('ROOM_DELETED', {}));
    this.socket.on('TURN_ENDED', (data) => this.emitLocal('TURN_ENDED', data));
    this.socket.on('AUCTION_STARTED', (data) => this.emitLocal('AUCTION_STARTED', data));
    this.socket.on('AUCTION_UPDATED', (data) => this.emitLocal('AUCTION_UPDATED', data));
    this.socket.on('AUCTION_ENDED', (data) => this.emitLocal('AUCTION_ENDED', data));
    this.socket.on('PLAYER_BANKRUPT', (data) => this.emitLocal('PLAYER_BANKRUPT', data));
    this.socket.on('PLAYER_LEFT', (data) => this.emitLocal('PLAYER_LEFT', data));
    this.socket.on('PLAYER_STATUS_CHANGED', (data) => this.emitLocal('PLAYER_STATUS_CHANGED', data));
    this.socket.on('VOTE_END_UPDATED', (data) => this.emitLocal('VOTE_END_UPDATED', data));
    this.socket.on('VOTE_END_CANCELLED', (data) => this.emitLocal('VOTE_END_CANCELLED', data));
    this.socket.on('GAME_OVER', (data) => this.emitLocal('GAME_OVER', data));
  }

  isConnected(): boolean {
    return Boolean(this.socket?.connected);
  }

  disconnect() {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
  }

  joinRoom(gameSessionId: string, playerId: string, role: string = 'PLAYER') {
    if (!this.socket) return;
    this.socket.emit('JOIN_ROOM', { gameSessionId, playerId, role }, (response: any) => {
      console.log('Join room response:', response);
    });
  }

  updateCharacter(
    gameSessionId: string,
    playerId: string,
    characterType: CharacterType,
  ): Promise<{ ok: boolean; error?: string }> {
    return new Promise((resolve) => {
      if (!this.socket) {
        resolve({ ok: false, error: 'Chưa kết nối tới máy chủ.' });
        return;
      }
      this.socket.emit(
        'UPDATE_CHARACTER',
        { gameSessionId, playerId, characterType },
        (response: any) => {
          if (response?.status === 'success') {
            resolve({ ok: true });
          } else {
            resolve({
              ok: false,
              error: response?.message || 'Không thể đổi nhân vật lúc này.',
            });
          }
        },
      );
    });
  }

  rollDice(gameSessionId: string, playerId: string) {
    if (!this.socket || !this.socket.connected) {
      this.emitLocal(
        'ROLL_ERROR',
        'Mất kết nối máy chủ (server đang cập nhật). Vui lòng chờ kết nối lại rồi thử tung lại!',
      );
      return;
    }

    const sock = this.socket;
    let settled = false;

    const cleanup = () => {
      clearTimeout(timer);
      sock.off('disconnect', onDisconnect);
    };

    const fail = (message: string) => {
      if (settled) return;
      settled = true;
      cleanup();
      this.emitLocal('ROLL_ERROR', message);
    };

    const onDisconnect = () => {
      fail(
        'Mất kết nối trong lúc tung xúc xắc (server đang khởi động lại). Đang tự đồng bộ lại bàn cờ...',
      );
    };

    const timer = setTimeout(() => {
      fail(
        'Máy chủ phản hồi quá lâu khi tung xúc xắc. Đang đồng bộ lại trạng thái phòng...',
      );
    }, 10_000);

    sock.once('disconnect', onDisconnect);

    sock.emit('ROLL_DICE', { gameSessionId, playerId }, (response: any) => {
      if (settled) return;
      settled = true;
      cleanup();
      if (response && response.status === 'error') {
        this.emitLocal('ROLL_ERROR', response.message);
      }
    });
  }

  buyProperty(
    gameSessionId: string,
    playerId: string,
    position: number,
    onAck?: (ok: boolean, error?: string, turnEnded?: boolean) => void,
    nextTurnId?: string | null,
  ) {
    if (!this.socket || !this.socket.connected) {
      onAck?.(
        false,
        'Mất kết nối máy chủ (server đang cập nhật). Vui lòng thử lại sau giây lát!',
        false,
      );
      return;
    }
    const sock = this.socket;
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      onAck?.(false, 'Máy chủ phản hồi quá lâu khi mua đất.', false);
    }, 10_000);

    sock.emit(
      'BUY_PROPERTY',
      { gameSessionId, playerId, position, nextTurnId },
      (response?: {
        status?: string;
        message?: string;
        turnEnded?: boolean;
      }) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (!onAck) return;
        if (response?.status === 'error') {
          onAck(false, response.message, false);
        } else {
          onAck(true, undefined, Boolean(response?.turnEnded));
        }
      },
    );
  }

  upgradeProperty(
    gameSessionId: string,
    playerId: string,
    position: number,
    onAck?: (ok: boolean, error?: string, turnEnded?: boolean) => void,
    nextTurnId?: string | null,
  ) {
    if (!this.socket || !this.socket.connected) {
      onAck?.(
        false,
        'Mất kết nối máy chủ (server đang cập nhật). Vui lòng thử lại sau giây lát!',
        false,
      );
      return;
    }
    const sock = this.socket;
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      onAck?.(false, 'Máy chủ phản hồi quá lâu khi xây nhà.', false);
    }, 10_000);

    sock.emit(
      'UPGRADE_PROPERTY',
      { gameSessionId, playerId, position, nextTurnId },
      (response?: {
        status?: string;
        message?: string;
        turnEnded?: boolean;
      }) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (!onAck) return;
        if (response?.status === 'error') {
          onAck(false, response.message, false);
        } else {
          onAck(true, undefined, Boolean(response?.turnEnded));
        }
      },
    );
  }

  toggleReady(
    gameSessionId: string,
    playerId: string,
  ): Promise<{ ok: boolean; error?: string; gameStarted?: boolean }> {
    return new Promise((resolve) => {
      if (!this.socket) {
        resolve({ ok: false, error: 'Chưa kết nối máy chủ' });
        return;
      }
      this.socket.emit(
        'TOGGLE_READY',
        { gameSessionId, playerId },
        (response?: {
          status?: string;
          message?: string;
          gameStarted?: boolean;
        }) => {
          if (response?.status === 'error') {
            resolve({ ok: false, error: response.message });
          } else {
            resolve({ ok: true, gameStarted: Boolean(response?.gameStarted) });
          }
        },
      );
    });
  }

  payJailFine(gameSessionId: string, playerId: string) {
    if (!this.socket) return;
    this.socket.emit('PAY_JAIL_FINE', { gameSessionId, playerId });
  }

  rollUtility(gameSessionId: string, playerId: string, position: number) {
    if (!this.socket) return;
    this.socket.emit('ROLL_UTILITY', { gameSessionId, playerId, position });
  }

  payRent(gameSessionId: string, playerId: string, position: number) {
    if (!this.socket) return;
    this.socket.emit('PAY_RENT', { gameSessionId, playerId, position });
  }

  resetGame(gameSessionId: string) {
    if (!this.socket) return;
    this.socket.emit('RESET_GAME', { gameSessionId });
  }

  deleteRoom(gameSessionId: string) {
    if (!this.socket) return;
    this.socket.emit('DELETE_ROOM', { gameSessionId });
  }

  endTurn(gameSessionId: string, nextTurnId: string, playerId?: string) {
    if (!this.socket) return;
    this.socket.emit('END_TURN', { gameSessionId, nextTurnId, playerId });
  }

  initiateBuyout(
    gameSessionId: string,
    playerId: string,
  ): Promise<{ ok: boolean; error?: string }> {
    return new Promise((resolve) => {
      if (!this.socket) {
        resolve({ ok: false, error: 'Chưa kết nối máy chủ' });
        return;
      }
      this.socket.emit(
        'INITIATE_BUYOUT',
        { gameSessionId, playerId },
        (res?: { status?: string; message?: string }) => {
          if (res?.status === 'error') {
            resolve({ ok: false, error: res.message });
          } else {
            resolve({ ok: true });
          }
        },
      );
    });
  }

  skipBuyout(
    gameSessionId: string,
    playerId: string,
  ): Promise<{ ok: boolean; error?: string }> {
    return new Promise((resolve) => {
      if (!this.socket) {
        resolve({ ok: false, error: 'Chưa kết nối máy chủ' });
        return;
      }
      this.socket.emit(
        'SKIP_BUYOUT',
        { gameSessionId, playerId },
        (res?: { status?: string; message?: string }) => {
          if (res?.status === 'error') {
            resolve({ ok: false, error: res.message });
          } else {
            resolve({ ok: true });
          }
        },
      );
    });
  }

  respondBuyout(
    gameSessionId: string,
    playerId: string,
    action: 'ACCEPT' | 'REJECT' | 'COUNTER',
    newPrice?: number,
  ): Promise<{ ok: boolean; error?: string }> {
    return new Promise((resolve) => {
      if (!this.socket) {
        resolve({ ok: false, error: 'Chưa kết nối máy chủ' });
        return;
      }
      this.socket.emit(
        'RESPOND_BUYOUT',
        { gameSessionId, playerId, action, newPrice },
        (res?: { status?: string; message?: string }) => {
          if (res?.status === 'error') {
            resolve({ ok: false, error: res.message });
          } else {
            resolve({ ok: true });
          }
        },
      );
    });
  }

  applyCardEffect(gameSessionId: string, playerId: string, card: any) {
    if (!this.socket) return;
    this.socket.emit('APPLY_CARD_EFFECT', { gameSessionId, playerId, card });
  }

  mortgageProperty(gameSessionId: string, playerId: string, position: number) {
    if (!this.socket) return;
    this.socket.emit('MORTGAGE_PROPERTY', { gameSessionId, playerId, position });
  }

  unmortgageProperty(gameSessionId: string, playerId: string, position: number) {
    if (!this.socket) return;
    this.socket.emit('UNMORTGAGE_PROPERTY', { gameSessionId, playerId, position });
  }

  forceGoToJail(gameSessionId: string, playerId: string) {
    if (!this.socket) return;
    this.socket.emit('FORCE_GO_TO_JAIL', { gameSessionId, playerId });
  }

  useJailCard(gameSessionId: string, playerId: string) {
    if (!this.socket) return;
    this.socket.emit('USE_JAIL_CARD', { gameSessionId, playerId });
  }

  declineProperty(
    gameSessionId: string,
    position: number,
    nextTurnId: string,
    playerId?: string,
  ) {
    if (!this.socket) return;
    this.socket.emit('DECLINE_PROPERTY', {
      gameSessionId,
      position,
      nextTurnId,
      playerId,
    });
  }

  placeBid(gameSessionId: string, playerId: string, amount: number) {
    if (!this.socket) return;
    this.socket.emit('PLACE_BID', { gameSessionId, playerId, amount }, (response: any) => {
      if (response && response.status === 'error') {
        // Emit error local
        this.emitLocal('AUCTION_ERROR', response.message);
      }
    });
  }

  passBid(gameSessionId: string, playerId: string) {
    if (!this.socket) return;
    this.socket.emit('PASS_BID', { gameSessionId, playerId });
  }

  declineEndGame(gameSessionId: string) {
    this.socket?.emit('DECLINE_END_GAME', { gameSessionId });
  }

  declareBankruptcy(gameSessionId: string, playerId: string) {
    if (!this.socket) return;
    this.socket.emit('DECLARE_BANKRUPTCY', { gameSessionId, playerId });
  }

  leaveRoom(gameSessionId: string, playerId: string, onDone?: () => void) {
    if (!this.socket) {
      onDone?.();
      return;
    }
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      onDone?.();
    };
    const timer = setTimeout(finish, 400);
    this.socket.emit('LEAVE_ROOM', { gameSessionId, playerId }, () => {
      clearTimeout(timer);
      finish();
    });
  }

  skipOfflineTurn(gameSessionId: string, playerId: string) {
    if (!this.socket) return;
    this.socket.emit('SKIP_OFFLINE_TURN', { gameSessionId, playerId }, (response: any) => {
      if (response && response.status === 'error') {
        this.emitLocal('SKIP_TURN_ERROR', response.message);
      }
    });
  }

  voteEndGame(gameSessionId: string, playerId: string) {
    if (!this.socket) return;
    this.socket.emit('VOTE_END_GAME', { gameSessionId, playerId });
  }

  sendChatMessage(
    gameSessionId: string,
    playerId: string,
    username: string,
    text: string,
  ): Promise<SendChatAck> {
    return new Promise((resolve) => {
      if (!this.socket || !this.socket.connected) {
        resolve({ ok: false, error: 'Chưa kết nối tới máy chủ.' });
        return;
      }

      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        resolve({ ok: false, error: 'Hết thời gian chờ gửi tin nhắn.' });
      }, 4000);

      this.socket.emit(
        'SEND_CHAT',
        { gameSessionId, sessionId: gameSessionId, playerId, username, text },
        (ack: SendChatAck | undefined) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          if (ack && typeof ack.ok === 'boolean') {
            resolve(ack);
          } else {
            resolve({ ok: false, error: 'Không nhận được phản hồi từ máy chủ.' });
          }
        },
      );
    });
  }

  fetchChatHistory(gameSessionId: string): Promise<ChatMessagePayload[]> {
    return new Promise((resolve) => {
      if (!this.socket) {
        resolve([]);
        return;
      }

      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        resolve([]);
      }, 4000);

      this.socket.emit(
        'GET_CHAT_HISTORY',
        { gameSessionId, sessionId: gameSessionId },
        (ack: { ok?: boolean; messages?: ChatMessagePayload[] } | undefined) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          if (ack?.ok && Array.isArray(ack.messages)) {
            resolve(ack.messages);
          } else {
            resolve([]);
          }
        },
      );
    });
  }

  emitTyping(
    gameSessionId: string,
    playerId: string,
    username: string,
    isTyping: boolean,
  ) {
    this.socket?.volatile.emit('CHAT_TYPING', {
      gameSessionId,
      sessionId: gameSessionId,
      playerId,
      username,
      isTyping,
    });
  }

  fetchActiveTalismans(gameSessionId: string): Promise<{
    talismans: TalismanPlacedPayload[];
    usedPlayerIds: string[];
  }> {
    return new Promise((resolve) => {
      if (!this.socket) {
        resolve({ talismans: [], usedPlayerIds: [] });
        return;
      }

      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        resolve({ talismans: [], usedPlayerIds: [] });
      }, 3000);

      this.socket.emit(
        'GET_ACTIVE_TALISMANS',
        { gameSessionId, sessionId: gameSessionId },
        (
          ack:
            | {
                ok?: boolean;
                talismans?: TalismanPlacedPayload[];
                usedPlayerIds?: string[];
              }
            | undefined,
        ) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          if (ack?.ok && Array.isArray(ack.talismans)) {
            resolve({
              talismans: ack.talismans,
              usedPlayerIds: Array.isArray(ack.usedPlayerIds)
                ? ack.usedPlayerIds
                : [],
            });
          } else {
            resolve({ talismans: [], usedPlayerIds: [] });
          }
        },
      );
    });
  }

  placeTalisman(
    gameSessionId: string,
    playerId: string,
    username: string,
    tilePosition: number,
  ): Promise<InteractionAck> {
    return new Promise((resolve) => {
      if (!this.socket || !this.socket.connected) {
        resolve({ ok: false, error: 'Chưa kết nối tới máy chủ.' });
        return;
      }

      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        resolve({ ok: false, error: 'Hết thời gian chờ dán bùa.' });
      }, 3000);

      this.socket.emit(
        'PLACE_TALISMAN',
        {
          gameSessionId,
          sessionId: gameSessionId,
          playerId,
          username,
          tilePosition,
        },
        (ack: InteractionAck | undefined) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          if (ack && typeof ack.ok === 'boolean') {
            resolve(ack);
          } else {
            resolve({ ok: false, error: 'Không thể dán bùa lúc này.' });
          }
        },
      );
    });
  }

  throwItem(
    gameSessionId: string,
    playerId: string,
    fromUsername: string,
    targetPlayerId: string,
    item: ThrowableItemType,
  ): Promise<InteractionAck> {
    return new Promise((resolve) => {
      if (!this.socket || !this.socket.connected) {
        resolve({ ok: false, error: 'Chưa kết nối tới máy chủ.' });
        return;
      }

      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        resolve({ ok: false, error: 'Hết thời gian chờ ném đồ.' });
      }, 3000);

      this.socket.emit(
        'THROW_ITEM',
        {
          gameSessionId,
          sessionId: gameSessionId,
          playerId,
          fromUsername,
          targetPlayerId,
          item,
        },
        (ack: InteractionAck | undefined) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          if (ack && typeof ack.ok === 'boolean') {
            resolve(ack);
          } else {
            resolve({ ok: false, error: 'Không thể ném đồ lúc này.' });
          }
        },
      );
    });
  }

  // Simple event emitter wrapper for Phaser/React
  on(event: string, callback: Function) {
    if (!this.listeners[event]) this.listeners[event] = [];
    this.listeners[event].push(callback);
  }

  off(event: string, callback: Function) {
    if (!this.listeners[event]) return;
    this.listeners[event] = this.listeners[event].filter(cb => cb !== callback);
  }

  private emitLocal(event: string, data: any) {
    if (!this.listeners[event]) return;
    this.listeners[event].forEach(cb => cb(data));
  }
}

export const socketService = new SocketService();
