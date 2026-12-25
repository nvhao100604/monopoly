import { GameGateway } from './game.gateway';
import type { RoomService } from './services/room.service';
import type { TurnService } from './services/turn.service';
import type { PropertyService } from './services/property.service';
import type { ActionService } from './services/action.service';
import type { WsThrottlerGuard } from './guards/ws-throttler.guard';
import type { ChatService } from './services/chat.service';
import type { InteractionService } from './services/interaction.service';
import type { Server, Socket } from 'socket.io';

describe('GameGateway — multi-tab socket synchronization', () => {
  let gateway: GameGateway;
  let markPlayerOnlineMock: jest.Mock;
  let markPlayerOfflineMock: jest.Mock;
  let cancelAuctionMock: jest.Mock;
  let clearClientMock: jest.Mock;
  let roomEmitMock: jest.Mock;

  const createMockSocket = (id: string): Socket =>
    ({
      id,
      join: jest.fn().mockResolvedValue(undefined),
      to: jest.fn().mockReturnValue({ emit: jest.fn() }),
      volatile: {
        to: jest.fn().mockReturnValue({ emit: jest.fn() }),
      },
    }) as unknown as Socket;

  beforeEach(() => {
    markPlayerOnlineMock = jest.fn().mockImplementation((playerId: string) =>
      Promise.resolve({
        playerId,
        gameSessionId: 'session-1',
        username: 'PlayerOne',
        role: 'PLAYER',
      }),
    );
    markPlayerOfflineMock = jest.fn().mockResolvedValue({
      gameSessionId: 'session-1',
      playerId: 'player-1',
      lastSeen: new Date('2026-12-25T12:00:00Z'),
    });
    cancelAuctionMock = jest
      .fn()
      .mockResolvedValue({ auctionCancelled: false });
    clearClientMock = jest.fn();
    roomEmitMock = jest.fn();

    const roomService = {
      markPlayerOnline: markPlayerOnlineMock,
      markPlayerOffline: markPlayerOfflineMock,
    } as unknown as RoomService;

    const actionService = {
      cancelAuctionIfParticipantOffline: cancelAuctionMock,
    } as unknown as ActionService;

    const wsThrottlerGuard = {
      clearClient: clearClientMock,
    } as unknown as WsThrottlerGuard;

    const interactionService = {
      registerActiveRoomChecker: jest.fn(),
    } as unknown as InteractionService;

    gateway = new GameGateway(
      roomService,
      {} as TurnService,
      {} as PropertyService,
      actionService,
      wsThrottlerGuard,
      {} as ChatService,
      interactionService,
    );

    gateway.server = {
      to: jest.fn().mockReturnValue({ emit: roomEmitMock }),
    } as unknown as Server;
  });

  it('keeps player ONLINE and rebinds remaining socket when closing 1 of 2 open browser tabs', async () => {
    const tab1 = createMockSocket('sock-tab-1');
    const tab2 = createMockSocket('sock-tab-2');

    await gateway.handleJoinRoom(tab1, {
      gameSessionId: 'session-1',
      playerId: 'player-1',
      role: 'PLAYER',
    });
    await gateway.handleJoinRoom(tab2, {
      gameSessionId: 'session-1',
      playerId: 'player-1',
      role: 'PLAYER',
    });

    markPlayerOnlineMock.mockClear();
    roomEmitMock.mockClear();

    // Đóng tab 2 trong khi tab 1 vẫn mở
    await gateway.handleDisconnect(tab2);

    expect(markPlayerOfflineMock).not.toHaveBeenCalled();
    expect(cancelAuctionMock).not.toHaveBeenCalled();
    expect(markPlayerOnlineMock).toHaveBeenCalledWith('player-1', 'sock-tab-1');
    expect(roomEmitMock).not.toHaveBeenCalledWith(
      'PLAYER_STATUS_CHANGED',
      expect.objectContaining({ connectionStatus: 'OFFLINE' }),
    );

    // Đóng nốt tab 1 -> lúc này mới thực sự đánh dấu OFFLINE
    await gateway.handleDisconnect(tab1);

    expect(markPlayerOfflineMock).toHaveBeenCalledWith('sock-tab-1');
    expect(roomEmitMock).toHaveBeenCalledWith(
      'PLAYER_STATUS_CHANGED',
      expect.objectContaining({
        playerId: 'player-1',
        connectionStatus: 'OFFLINE',
      }),
    );
  });
});
