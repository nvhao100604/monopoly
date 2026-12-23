import { io, Socket } from 'socket.io-client';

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
    });

    // Listeners for game events
    this.socket.on('PLAYER_JOINED', (data) => this.emitLocal('PLAYER_JOINED', data));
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

  rollDice(gameSessionId: string, playerId: string) {
    if (!this.socket) return;
    this.socket.emit('ROLL_DICE', { gameSessionId, playerId }, (response: any) => {
      if (response && response.status === 'error') {
        this.emitLocal('ROLL_ERROR', response.message);
      }
    });
  }

  buyProperty(gameSessionId: string, playerId: string, position: number) {
    if (!this.socket) return;
    this.socket.emit('BUY_PROPERTY', { gameSessionId, playerId, position });
  }

  upgradeProperty(gameSessionId: string, playerId: string, position: number) {
    if (!this.socket) return;
    this.socket.emit('UPGRADE_PROPERTY', { gameSessionId, playerId, position });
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

  endTurn(gameSessionId: string, nextTurnId: string) {
    if (!this.socket) return;
    this.socket.emit('END_TURN', { gameSessionId, nextTurnId });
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
