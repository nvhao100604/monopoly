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
import { AuthenticatedRequest } from '../auth/types/request.types';

@Controller('game')
export class GameController {
  constructor(
    private readonly roomService: RoomService,
    private readonly propertyService: PropertyService,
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
   * POST /game/join
   * Yêu cầu JWT. userId được lấy từ token, không từ body.
   */
  @UseGuards(JwtAuthGuard)
  @Post('join')
  async joinRoom(
    @Request() req: AuthenticatedRequest,
    @Body() body: { roomId?: string; role?: string },
  ) {
    const userId = req.user.userId;
    const username = req.user.username;
    return this.roomService.joinRoom(username, body.roomId, userId, body.role);
  }
}
