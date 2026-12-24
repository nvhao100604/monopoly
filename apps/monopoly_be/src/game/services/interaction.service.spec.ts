import {
  computeWeightedDiceProbabilities,
  InteractionService,
  rollWeightedDice,
  ROOM_INACTIVE_TTL_MS,
  TALISMAN_BONUS_PER_STAMP,
  TALISMAN_MAX_TOTAL_BONUS,
  TALISMAN_SAFETY_TTL_MS,
  THROW_ITEM_COOLDOWN_MS,
  type TalismanStamp,
} from './interaction.service';

function makeStamp(
  id: string,
  playerId: string,
  tilePosition: number,
  username = `User-${playerId}`,
  expiresAt = 999_999,
): TalismanStamp {
  return {
    id,
    sessionId: 'room-1',
    playerId,
    username,
    tilePosition,
    angle: 0,
    turnOwnerId: 'roller',
    createdAt: 1000,
    expiresAt,
  };
}

describe('InteractionService & rollWeightedDice', () => {
  let service: InteractionService;

  beforeEach(() => {
    service = new InteractionService();
  });

  afterEach(() => {
    service.onModuleDestroy();
  });

  describe('placeTalisman (giữ nguyên rule mỗi lượt đối thủ dán 1 tờ)', () => {
    it('kiểm tra tilePosition hợp lệ trong khoảng 0..39', () => {
      expect(
        service.placeTalisman({
          sessionId: 'room-1',
          playerId: 'p2',
          username: 'Bình',
          tilePosition: -1,
          currentTurnId: 'p1',
          now: 1000,
        }).ok,
      ).toBe(false);

      expect(
        service.placeTalisman({
          sessionId: 'room-1',
          playerId: 'p2',
          username: 'Bình',
          tilePosition: 40,
          currentTurnId: 'p1',
          now: 1000,
        }).ok,
      ).toBe(false);

      expect(
        service.placeTalisman({
          sessionId: 'room-1',
          playerId: 'p2',
          username: 'Bình',
          tilePosition: 3.5,
          currentTurnId: 'p1',
          now: 1000,
        }).ok,
      ).toBe(false);

      const okRes = service.placeTalisman({
        sessionId: 'room-1',
        playerId: 'p2',
        username: 'Bình',
        tilePosition: 39,
        currentTurnId: 'p1',
        now: 1000,
      });
      expect(okRes.ok).toBe(true);
    });

    it('chặn người đang giữ lượt tự dán bùa trong lượt của chính mình', () => {
      const ownTurnAttempt = service.placeTalisman({
        sessionId: 'room-1',
        playerId: 'p1',
        username: 'An',
        tilePosition: 10,
        currentTurnId: 'p1',
        now: 1000,
      });
      expect(ownTurnAttempt.ok).toBe(false);
    });

    it('mỗi lượt đối thủ chỉ được dán 1 lần, hết lượt tự mất bùa, sang người mới tự hồi lại', () => {
      const p2First = service.placeTalisman({
        sessionId: 'room-1',
        playerId: 'p2',
        username: 'Bình',
        tilePosition: 5,
        currentTurnId: 'p1',
        now: 1000,
      });
      expect(p2First.ok).toBe(true);

      const p2SecondSameTurn = service.placeTalisman({
        sessionId: 'room-1',
        playerId: 'p2',
        username: 'Bình',
        tilePosition: 12,
        currentTurnId: 'p1',
        now: 5000,
      });
      expect(p2SecondSameTurn.ok).toBe(false);

      const p3First = service.placeTalisman({
        sessionId: 'room-1',
        playerId: 'p3',
        username: 'Chi',
        tilePosition: 20,
        currentTurnId: 'p1',
        now: 1500,
      });
      expect(p3First.ok).toBe(true);
      expect(service.getActiveTalismans('room-1', 2000)).toHaveLength(2);

      // p1 đổ đôi được đi tiếp -> bùa giữ nguyên
      expect(service.advanceTurn('room-1', 'p1', 2500)).toBe(false);
      expect(service.getActiveTalismans('room-1', 2500)).toHaveLength(2);

      // Hết lượt p1 sang p2 -> mất bùa & hồi lượt dán
      expect(service.advanceTurn('room-1', 'p2', 3000)).toBe(true);
      expect(service.getActiveTalismans('room-1', 3000)).toHaveLength(0);
      expect(service.getUsedTalismanPlayerIds('room-1')).toHaveLength(0);

      expect(
        service.placeTalisman({
          sessionId: 'room-1',
          playerId: 'p2',
          username: 'Bình',
          tilePosition: 8,
          now: 3100,
        }).ok,
      ).toBe(false);

      expect(
        service.placeTalisman({
          sessionId: 'room-1',
          playerId: 'p1',
          username: 'An',
          tilePosition: 8,
          now: 3100,
        }).ok,
      ).toBe(true);
    });
  });

  describe('rollWeightedDice & computeWeightedDiceProbabilities', () => {
    const sumProbs = (probs: Float64Array) => {
      let total = 0;
      for (let s = 2; s <= 12; s++) {
        expect(probs[s]).toBeGreaterThan(0);
        total += probs[s];
      }
      return total;
    };

    it('không tính bùa của chính người đang lắc và giữ nguyên xác suất chuẩn 36 cặp', () => {
      const ownStamps = [
        makeStamp('t1', 'roller', 7),
        makeStamp('t2', 'roller', 9),
      ];
      const { probs, totalBonus } = computeWeightedDiceProbabilities(
        0,
        ownStamps,
        'roller',
        false,
      );
      expect(totalBonus).toBe(0);
      expect(sumProbs(probs)).toBeCloseTo(1, 10);
      expect(probs[7]).toBeCloseTo(6 / 36, 10);

      // Dù lắc trúng ô 7 có bùa của chính mình cũng không tính cursedHit
      const roll = rollWeightedDice(0, ownStamps, 'roller', {
        rng: () => 0.5, // d1=4, d2=4 -> total=8 hoặc tương đương; ép rng về 3+4=7
      });
      expect(roll.cursedHit).toBe(false);
      expect(roll.triggeredTalismans).toHaveLength(0);
    });

    it('bỏ qua hoàn toàn trọng số và kích hoạt bùa khi người chơi đang ở trong tù (inJail = true)', () => {
      const stamps = [
        makeStamp('t1', 'opp1', 16), // dist = 6 từ ô tù 10
        makeStamp('t2', 'opp2', 16),
      ];
      const { probs, totalBonus } = computeWeightedDiceProbabilities(
        10,
        stamps,
        'roller',
        true,
      );
      expect(totalBonus).toBe(0);
      expect(sumProbs(probs)).toBeCloseTo(1, 10);
      expect(probs[6]).toBeCloseTo(5 / 36, 10);

      // Giả lập rng ra (3, 3) -> tổng 6 đúng vị trí ô 16, nhưng đang ở tù nên không kích hoạt bùa
      const seq = [0.4, 0.4]; // floor(0.4*6)+1 = 3
      let idx = 0;
      const res = rollWeightedDice(10, stamps, 'roller', {
        inJail: true,
        rng: () => seq[idx++ % seq.length],
      });
      expect(res.dice1).toBe(3);
      expect(res.dice2).toBe(3);
      expect(res.isDouble).toBe(true);
      expect(res.cursedHit).toBe(false);
      expect(res.triggeredTalismans).toHaveLength(0);
    });

    it('cộng dồn +2%/lá (kể cả vòng qua ô GO) và chặn trần tổng cộng thêm ở +14%', () => {
      // Đứng ở ô 37, 3 lá bùa đối thủ dán ở ô 3 (dist = (3 - 37 + 40) % 40 = 6) -> +6%
      const threeStamps = [
        makeStamp('t1', 'p2', 3, 'Bình'),
        makeStamp('t2', 'p3', 3, 'Chi'),
        makeStamp('t3', 'p4', 3, 'Dũng'),
      ];
      const dist3 = computeWeightedDiceProbabilities(
        37,
        threeStamps,
        'p1',
        false,
      );
      expect(dist3.totalBonus).toBeCloseTo(3 * TALISMAN_BONUS_PER_STAMP, 10);
      expect(dist3.probs[6]).toBeCloseTo(5 / 36 + 0.06, 10);
      expect(sumProbs(dist3.probs)).toBeCloseTo(1, 10);

      // 9 lá bùa đối thủ trong tầm (raw = 18% > 14%) -> thu gọn tỷ lệ về đúng trần +14%
      const nineStamps = Array.from({ length: 9 }, (_, i) =>
        makeStamp(`s-${i}`, `opp-${i}`, i < 6 ? 6 : 8),
      );
      const capped = computeWeightedDiceProbabilities(
        0,
        nineStamps,
        'roller',
        false,
      );
      expect(capped.totalBonus).toBeCloseTo(TALISMAN_MAX_TOTAL_BONUS, 10);
      expect(capped.bonus[6] + capped.bonus[8]).toBeCloseTo(0.14, 10);
      // Tỷ lệ 6 lá vs 3 lá vẫn giữ đúng 2 : 1 sau khi thu gọn
      expect(capped.bonus[6] / capped.bonus[8]).toBeCloseTo(2, 10);
      expect(sumProbs(capped.probs)).toBeCloseTo(1, 10);
    });

    it('xử lý an toàn không âm / không chia 0 khi >= 8 tổng điểm cùng bị yểm khiến uncursedBaseSum <= totalBonus', () => {
      // Yểm 10 trên 11 tổng điểm (từ 3..12), chỉ chừa tổng 2 (baseP = 1/36 ≈ 0.0277 < totalBonus 0.14)
      const heavyCurse: TalismanStamp[] = [];
      for (let s = 3; s <= 12; s++) {
        heavyCurse.push(makeStamp(`c-${s}`, `opp-${s}`, s));
      }
      const { probs, totalBonus } = computeWeightedDiceProbabilities(
        0,
        heavyCurse,
        'roller',
        false,
      );
      expect(totalBonus).toBeCloseTo(0.14, 10);
      expect(sumProbs(probs)).toBeCloseTo(1, 10);
      for (let s = 2; s <= 12; s++) {
        expect(Number.isNaN(probs[s])).toBe(false);
        expect(probs[s]).toBeGreaterThan(0);
      }
    });

    it('trả về đúng cặp (d1, d2), cờ cursedHit = true và danh sách bùa kích hoạt khi đáp trúng ô bị yểm', () => {
      // Dán 2 lá bùa ở ô 2 (dist = 2 từ ô 0 -> chỉ có cặp (1, 1))
      const stamps = [
        makeStamp('t1', 'p2', 2, 'Bình'),
        makeStamp('t2', 'p3', 2, 'Chi'),
      ];
      // r = 0.001 rơi chắc chắn vào bucket s = 2 (probs[2] = 1/36 + 0.04 ≈ 0.0677)
      const seq = [0.001, 0];
      let i = 0;
      const hit = rollWeightedDice(0, stamps, 'p1', {
        rng: () => seq[i++ % seq.length],
      });
      expect(hit.total).toBe(2);
      expect(hit.dice1).toBe(1);
      expect(hit.dice2).toBe(1);
      expect(hit.isDouble).toBe(true);
      expect(hit.cursedHit).toBe(true);
      expect(hit.triggeredTalismans.map((t) => t.username)).toEqual([
        'Bình',
        'Chi',
      ]);
    });
  });

  describe('throwItem (cooldown 1000ms)', () => {
    const roomPlayers = ['p1', 'p2', 'p3'];

    it('từ chối tự ném chính mình, vật phẩm lạ hoặc mục tiêu không thuộc phòng', () => {
      expect(
        service.throwItem({
          sessionId: 'room-1',
          fromPlayerId: 'p1',
          fromUsername: 'An',
          targetPlayerId: 'p1',
          targetUsername: 'An',
          item: 'brick',
          roomPlayerIds: roomPlayers,
          now: 1000,
        }).ok,
      ).toBe(false);

      expect(
        service.throwItem({
          sessionId: 'room-1',
          fromPlayerId: 'p1',
          fromUsername: 'An',
          targetPlayerId: 'p2',
          targetUsername: 'Bình',
          item: 'banana',
          roomPlayerIds: roomPlayers,
          now: 1000,
        }).ok,
      ).toBe(false);

      expect(
        service.throwItem({
          sessionId: 'room-1',
          fromPlayerId: 'p1',
          fromUsername: 'An',
          targetPlayerId: 'stranger',
          targetUsername: 'Lạ',
          item: 'slipper',
          roomPlayerIds: roomPlayers,
          now: 1000,
        }).ok,
      ).toBe(false);
    });

    it('áp dụng rate-limit đúng 1000ms (1 giây) theo sessionId:fromPlayerId', () => {
      expect(THROW_ITEM_COOLDOWN_MS).toBe(1000);

      expect(
        service.throwItem({
          sessionId: 'room-1',
          fromPlayerId: 'p1',
          fromUsername: 'An',
          targetPlayerId: 'p2',
          targetUsername: 'Bình',
          item: 'boba',
          roomPlayerIds: roomPlayers,
          now: 1000,
        }).ok,
      ).toBe(true);

      expect(
        service.throwItem({
          sessionId: 'room-1',
          fromPlayerId: 'p1',
          fromUsername: 'An',
          targetPlayerId: 'p3',
          targetUsername: 'Chi',
          item: 'tomato',
          roomPlayerIds: roomPlayers,
          now: 1999,
        }).ok,
      ).toBe(false);

      expect(
        service.throwItem({
          sessionId: 'room-1',
          fromPlayerId: 'p1',
          fromUsername: 'An',
          targetPlayerId: 'p3',
          targetUsername: 'Chi',
          item: 'rock',
          roomPlayerIds: roomPlayers,
          now: 2000,
        }).ok,
      ).toBe(true);
    });
  });

  describe('Dọn lười & sweepStaleRooms (dọn RAM phòng bỏ hoang)', () => {
    it('dọn lười các lá bùa đã quá expiresAt ngay khi đọc', () => {
      service.placeTalisman({
        sessionId: 'room-lazy',
        playerId: 'p2',
        username: 'Bình',
        tilePosition: 9,
        currentTurnId: 'p1',
        now: 1000,
      });
      expect(service.getActiveTalismans('room-lazy', 2000)).toHaveLength(1);
      expect(
        service.getActiveTalismans(
          'room-lazy',
          1000 + TALISMAN_SAFETY_TTL_MS + 1,
        ),
      ).toHaveLength(0);
    });

    it('xóa sạch dữ liệu phòng có lastActivityAt quá 2 giờ hoặc không còn socket kết nối', () => {
      const t0 = 10_000;
      service.placeTalisman({
        sessionId: 'room-stale-idle',
        playerId: 'p2',
        username: 'Bình',
        tilePosition: 4,
        currentTurnId: 'p1',
        now: t0,
      });
      service.placeTalisman({
        sessionId: 'room-no-socket',
        playerId: 'p2',
        username: 'Bình',
        tilePosition: 8,
        currentTurnId: 'p1',
        now: t0 + ROOM_INACTIVE_TTL_MS - 5000,
      });
      service.placeTalisman({
        sessionId: 'room-alive',
        playerId: 'p2',
        username: 'Bình',
        tilePosition: 12,
        currentTurnId: 'p1',
        now: t0 + ROOM_INACTIVE_TTL_MS - 5000,
      });

      const sweepTime = t0 + ROOM_INACTIVE_TTL_MS + 100;
      const evicted = service.sweepStaleRooms(
        sweepTime,
        (sid) => sid !== 'room-no-socket',
      );

      expect(evicted).toBe(2);
      expect(service.getRoomLastActivityAt('room-stale-idle')).toBeNull();
      expect(service.getRoomLastActivityAt('room-no-socket')).toBeNull();
      expect(service.getCurrentTurnId('room-alive')).toBe('p1');
    });

    it('clearRoom xóa toàn bộ bùa, trạng thái lượt, lastActivityAt và rate-limit', () => {
      service.placeTalisman({
        sessionId: 'room-x',
        playerId: 'p2',
        username: 'Bình',
        tilePosition: 10,
        currentTurnId: 'p1',
        now: 1000,
      });
      service.throwItem({
        sessionId: 'room-x',
        fromPlayerId: 'p1',
        fromUsername: 'An',
        targetPlayerId: 'p2',
        targetUsername: 'Bình',
        item: 'slipper',
        now: 1000,
      });

      service.clearRoom('room-x');

      expect(service.getActiveTalismans('room-x', 1100)).toHaveLength(0);
      expect(service.getCurrentTurnId('room-x')).toBeNull();
      expect(service.getRoomLastActivityAt('room-x')).toBeNull();
    });
  });
});
