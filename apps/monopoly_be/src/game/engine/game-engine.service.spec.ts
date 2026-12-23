import { Test, TestingModule } from '@nestjs/testing';
import { GameEngineService } from './game-engine.service';
import {
  BoardCell,
  CellType,
  ColorGroup,
  CHANCE_CARDS,
  COMMUNITY_CHEST_CARDS,
} from '../constants/board.constant';

describe('GameEngineService', () => {
  let service: GameEngineService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [GameEngineService],
    }).compile();

    service = module.get<GameEngineService>(GameEngineService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('rollDice', () => {
    it('should return valid dice numbers between 1 and 6', () => {
      const result = service.rollDice();
      expect(result.dice1).toBeGreaterThanOrEqual(1);
      expect(result.dice1).toBeLessThanOrEqual(6);
      expect(result.dice2).toBeGreaterThanOrEqual(1);
      expect(result.dice2).toBeLessThanOrEqual(6);
    });

    it('should correctly identify doubles and calculate total', () => {
      const result = service.rollDice();
      expect(result.total).toBe(result.dice1 + result.dice2);
      expect(result.isDouble).toBe(result.dice1 === result.dice2);
    });
  });

  describe('drawChanceCard & drawCommunityChestCard', () => {
    it('should draw a valid chance card', () => {
      const card = service.drawChanceCard();
      expect(card).toBeDefined();
      expect(CHANCE_CARDS).toContain(card);
    });

    it('should draw a valid community chest card', () => {
      const card = service.drawCommunityChestCard();
      expect(card).toBeDefined();
      expect(COMMUNITY_CHEST_CARDS).toContain(card);
    });
  });

  describe('calculateNewPosition', () => {
    it('should calculate new position without passing GO', () => {
      const result = service.calculateNewPosition(0, 5); // Start at GO (0), move 5
      expect(result.newPosition).toBe(5);
      expect(result.passedGo).toBe(false);
    });

    it('should correctly calculate position and passedGo flag when passing GO', () => {
      const result = service.calculateNewPosition(38, 5); // Board size is 40
      // 38 + 5 = 43. 43 % 40 = 3
      expect(result.newPosition).toBe(3);
      expect(result.passedGo).toBe(true);
    });
  });

  describe('calculateRent', () => {
    const mockProperty: BoardCell = {
      position: 1,
      name: 'Old Kent Road',
      type: CellType.PROPERTY,
      color: ColorGroup.BROWN,
      price: 60,
      baseRent: 2,
      rentWithColorSet: 4,
      rent1House: 10,
      rent2Houses: 30,
      rent3Houses: 90,
      rent4Houses: 160,
      rentHotel: 250,
      housePrice: 50,
    };

    const mockRailroad: BoardCell = {
      position: 5,
      name: 'Kings Cross Station',
      type: CellType.RAILROAD,
      price: 200,
    };

    const mockUtility: BoardCell = {
      position: 12,
      name: 'Electric Company',
      type: CellType.UTILITY,
      price: 150,
    };

    it('should calculate base rent for a property correctly', () => {
      const rent = service.calculateRent(mockProperty, 0, false, 0, 0, 0);
      expect(rent).toBe(2);
    });

    it('should calculate double rent for a property when color set is owned (monopoly) and 0 buildings', () => {
      const rent = service.calculateRent(mockProperty, 0, true, 0, 0, 0);
      expect(rent).toBe(4); // Double of baseRent or rentWithColorSet
    });

    it('should calculate rent correctly based on number of buildings (houses/hotel)', () => {
      expect(service.calculateRent(mockProperty, 0, true, 1, 0, 0)).toBe(10);
      expect(service.calculateRent(mockProperty, 0, true, 2, 0, 0)).toBe(30);
      expect(service.calculateRent(mockProperty, 0, true, 5, 0, 0)).toBe(250); // Hotel
    });

    it('should calculate railroad rent correctly based on owned railroads', () => {
      expect(service.calculateRent(mockRailroad, 0, false, 0, 1, 0)).toBe(25);
      expect(service.calculateRent(mockRailroad, 0, false, 0, 2, 0)).toBe(50);
      expect(service.calculateRent(mockRailroad, 0, false, 0, 3, 0)).toBe(100);
      expect(service.calculateRent(mockRailroad, 0, false, 0, 4, 0)).toBe(200);
    });

    it('should calculate utility rent correctly based on dice roll and owned utilities', () => {
      const diceSum = 7;
      expect(service.calculateRent(mockUtility, diceSum, false, 0, 0, 1)).toBe(
        28,
      ); // 7 * 4
      expect(service.calculateRent(mockUtility, diceSum, false, 0, 0, 2)).toBe(
        70,
      ); // 7 * 10
    });
  });
});
