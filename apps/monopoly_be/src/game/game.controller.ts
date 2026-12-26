import {
  Controller,
  Get,
  Param,
  Post,
  Body,
  UseGuards,
  Request,
} from '@nestjs/common';
import { BOARD_CELLS } from './constants/board.constant';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RoomService } from './services/room.service';
import { PropertyService } from './services/property.service';
import { GameGateway } from './game.gateway';
import { AuthenticatedRequest } from '../auth/types/request.types';

@Controller('game')
export class GameController {
  constructor(
    private readonly roomService: RoomService,
    private readonly propertyService: PropertyService,
    private readonly gameGateway: GameGateway,
  ) {}

  @Get('board')
  getBoard() {
    return BOARD_CELLS;
  }

  @Get(':sessionId/players')
  getPlayers(@Param('sessionId') sessionId: string) {
    return this.roomService.getPlayersInSession(sessionId);
  }

  @Get('state/:sessionId')
  getGameState(@Param('sessionId') sessionId: string) {
    return this.roomService.getGameState(sessionId);
  }

  @Get(':sessionId/players/:playerId/properties')
  getPlayerProperties(
    @Param('sessionId') sessionId: string,
    @Param('playerId') playerId: string,
  ) {
    return this.propertyService.getPlayerProperties(sessionId, playerId);
  }

  /**
   * GET /game/active-room
   * Trả về phòng đang hoạt động hiện tại của user (nếu có) để đồng bộ đa tab.
   */
  @UseGuards(JwtAuthGuard)
  @Get('active-room')
  async getActiveRoom(@Request() req: AuthenticatedRequest) {
    const room = await this.roomService.getActiveRoom(req.user.userId);
    return { activeRoom: room };
  }

  /**
   * POST /game/join
   * Yêu cầu JWT. userId được lấy từ token, không từ body.
   * Nếu user đang ở phòng khác, tự động rời phòng cũ và thông báo realtime cho phòng cũ.
   */
  @UseGuards(JwtAuthGuard)
  @Post('join')
  async joinRoom(
    @Request() req: AuthenticatedRequest,
    @Body()
    body: { roomId?: string; role?: string; characterType?: string },
  ) {
    const userId = req.user.userId;
    const username = req.user.username;
    const joined = await this.roomService.joinRoom(
      username,
      body.roomId,
      userId,
      body.role,
      body.characterType,
    );

    const leftRooms = await this.roomService.leaveOtherActiveRooms(
      userId,
      joined.sessionId,
    );
    for (const left of leftRooms) {
      this.gameGateway.broadcastPlayerLeft(
        left.sessionId,
        left.playerId,
        left.result,
      );
    }

    return joined;
  }
}
