import { Injectable } from '@nestjs/common';
import {
  BoardCell,
  CellType,
  CHANCE_CARDS,
  COMMUNITY_CHEST_CARDS,
  GameCard,
} from '../constants/board.constant';

export interface DiceResult {
  dice1: number;
  dice2: number;
  isDouble: boolean;
  total: number;
}

export interface PositionResult {
  newPosition: number;
  passedGo: boolean;
}

@Injectable()
export class GameEngineService {
  /**
   * Tung 2 viên xúc xắc
   */
  rollDice(): DiceResult {
    const dice1 = Math.floor(Math.random() * 6) + 1;
    const dice2 = Math.floor(Math.random() * 6) + 1;
    return {
      dice1,
      dice2,
      isDouble: dice1 === dice2,
      total: dice1 + dice2,
    };
  }

  /**
   * Rút thẻ Cơ Hội
   */
  drawChanceCard(): GameCard {
    const index = Math.floor(Math.random() * CHANCE_CARDS.length);
    return CHANCE_CARDS[index];
  }

  /**
   * Rút thẻ Khí Vận
   */
  drawCommunityChestCard(): GameCard {
    const index = Math.floor(Math.random() * COMMUNITY_CHEST_CARDS.length);
    return COMMUNITY_CHEST_CARDS[index];
  }

  /**
   * Tính toán vị trí mới
   */
  calculateNewPosition(
    currentPosition: number,
    diceSum: number,
  ): PositionResult {
    const newPosition = (currentPosition + diceSum) % 40;
    const passedGo = currentPosition + diceSum >= 40;
    return { newPosition, passedGo };
  }

  /**
   * Tính tiền thuê cho Đất, Ga Tàu và Điện/Nước
   */
  calculateRent(
    cell: BoardCell,
    diceSum: number,
    isMonopoly: boolean, // Có đủ bộ màu hay không (cho PROPERTY)
    buildings: number, // 0-4 nhà, 5 là khách sạn (cho PROPERTY)
    ownedRailroads: number, // 1-4 (cho RAILROAD)
    ownedUtilities: number, // 1-2 (cho UTILITY)
  ): number {
    if (cell.type === CellType.PROPERTY) {
      if (buildings === 0) {
        return isMonopoly
          ? cell.rentWithColorSet || cell.baseRent! * 2
          : cell.baseRent!;
      }
      switch (buildings) {
        case 1:
          return cell.rent1House!;
        case 2:
          return cell.rent2Houses!;
        case 3:
          return cell.rent3Houses!;
        case 4:
          return cell.rent4Houses!;
        case 5:
          return cell.rentHotel!;
      }
    }

    if (cell.type === CellType.RAILROAD) {
      switch (ownedRailroads) {
        case 1:
          return 25;
        case 2:
          return 50;
        case 3:
          return 100;
        case 4:
          return 200;
      }
    }

    if (cell.type === CellType.UTILITY) {
      if (ownedUtilities === 1) return diceSum * 4;
      if (ownedUtilities === 2) return diceSum * 10;
    }

    return 0;
  }
}
