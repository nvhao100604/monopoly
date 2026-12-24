import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { randomUUID } from 'crypto';

export type ThrowableItemType =
  'brick' | 'rock' | 'slipper' | 'tomato' | 'boba';

export const VALID_THROWABLE_ITEMS: readonly ThrowableItemType[] = [
  'brick',
  'rock',
  'slipper',
  'tomato',
  'boba',
];

// Trần an toàn trên RAM phòng trường hợp phòng bị bỏ treo giữa lượt (vòng đời chuẩn xóa ngay khi kết thúc lượt)
export const TALISMAN_SAFETY_TTL_MS = 10 * 60_000;
export const THROW_ITEM_COOLDOWN_MS = 1000;

// Trọng số xúc xắc khi có bùa đối thủ trong tầm 2..12 ô phía trước
export const TALISMAN_BONUS_PER_STAMP = 0.02;
export const TALISMAN_MAX_TOTAL_BONUS = 0.14;

// Dọn dẹp định kỳ phòng bỏ hoang trên RAM
export const ROOM_CLEANUP_INTERVAL_MS = 20 * 60_000; // 20 phút
export const ROOM_INACTIVE_TTL_MS = 2 * 60 * 60_000; // 2 giờ

export interface TalismanStamp {
  id: string;
  sessionId: string;
  playerId: string;
  username: string;
  tilePosition: number;
  angle: number;
  turnOwnerId: string | null;
  createdAt: number;
  expiresAt: number;
}

export interface ThrownItemEvent {
  id: string;
  sessionId: string;
  fromPlayerId: string;
  fromUsername: string;
  targetPlayerId: string;
  targetUsername: string;
  item: ThrowableItemType;
  createdAt: number;
}

export type PlaceTalismanResult =
  { ok: true; talisman: TalismanStamp } | { ok: false; error: string };

export type ThrowItemResult =
  { ok: true; event: ThrownItemEvent } | { ok: false; error: string };

export interface WeightedDiceProbabilities {
  probs: Float64Array;
  bonus: Float64Array;
  totalBonus: number;
}

export interface WeightedDiceRollResult {
  dice1: number;
  dice2: number;
  isDouble: boolean;
  total: number;
  cursedHit: boolean;
  triggeredTalismans: TalismanStamp[];
}

// Bảng 36 cặp xúc xắc chuẩn nhóm theo tổng 2..12
const DICE_PAIRS_BY_SUM: ReadonlyArray<
  ReadonlyArray<readonly [number, number]>
> = (() => {
  const buckets: Array<Array<readonly [number, number]>> = Array.from(
    { length: 13 },
    () => [],
  );
  for (let d1 = 1; d1 <= 6; d1++) {
    for (let d2 = 1; d2 <= 6; d2++) {
      buckets[d1 + d2].push([d1, d2]);
    }
  }
  return buckets;
})();

const BASE_SUM_PROB: Float64Array = (() => {
  const arr = new Float64Array(13);
  for (let s = 2; s <= 12; s++) {
    arr[s] = DICE_PAIRS_BY_SUM[s].length / 36;
  }
  return arr;
})();

/**
 * Tính bảng phân phối xác suất cho tổng xúc xắc 2..12 khi có bùa đối thủ (+2%/lá, trần +14%).
 */
export function computeWeightedDiceProbabilities(
  currentPos: number,
  activeTalismans: readonly TalismanStamp[],
  rollerId: string,
  inJail = false,
): WeightedDiceProbabilities {
  const bonus = new Float64Array(13);
  const probs = new Float64Array(13);

  if (!inJail && activeTalismans.length > 0) {
    const normCurrent = ((currentPos % 40) + 40) % 40;
    for (const t of activeTalismans) {
      if (t.playerId === rollerId) continue;
      const normTile = ((t.tilePosition % 40) + 40) % 40;
      const dist = (normTile - normCurrent + 40) % 40;
      if (dist >= 2 && dist <= 12) {
        bonus[dist] += TALISMAN_BONUS_PER_STAMP;
      }
    }
  }

  let rawTotalBonus = 0;
  for (let s = 2; s <= 12; s++) {
    rawTotalBonus += bonus[s];
  }

  if (rawTotalBonus <= 0) {
    for (let s = 2; s <= 12; s++) {
      probs[s] = BASE_SUM_PROB[s];
    }
    return { probs, bonus, totalBonus: 0 };
  }

  let totalBonus = rawTotalBonus;
  if (rawTotalBonus > TALISMAN_MAX_TOTAL_BONUS) {
    const scale = TALISMAN_MAX_TOTAL_BONUS / rawTotalBonus;
    for (let s = 2; s <= 12; s++) {
      bonus[s] *= scale;
    }
    totalBonus = TALISMAN_MAX_TOTAL_BONUS;
  }

  let uncursedBaseSum = 0;
  for (let s = 2; s <= 12; s++) {
    if (bonus[s] === 0) {
      uncursedBaseSum += BASE_SUM_PROB[s];
    }
  }

  if (uncursedBaseSum > totalBonus) {
    const reductionRatio = totalBonus / uncursedBaseSum;
    for (let s = 2; s <= 12; s++) {
      if (bonus[s] > 0) {
        probs[s] = BASE_SUM_PROB[s] + bonus[s];
      } else {
        probs[s] = BASE_SUM_PROB[s] * (1 - reductionRatio);
      }
    }
  } else {
    // Dự phòng khi quá nhiều tổng điểm bị yểm khiến uncursedBaseSum <= totalBonus
    const denom = 1 + totalBonus;
    for (let s = 2; s <= 12; s++) {
      probs[s] = (BASE_SUM_PROB[s] + bonus[s]) / denom;
    }
  }

  return { probs, bonus, totalBonus };
}

/**
 * Hàm thuần lắc 2 viên xúc xắc có trọng số theo bùa đối thủ trong tầm 2..12 ô.
 * - Bỏ qua bùa của chính người đang lắc (t.playerId === rollerId).
 * - Bỏ qua hoàn toàn trọng số khi người chơi đang ở trong tù (inJail === true).
 */
export function rollWeightedDice(
  currentPos: number,
  activeTalismans: readonly TalismanStamp[],
  rollerId: string,
  options?: {
    inJail?: boolean;
    rng?: () => number;
  },
): WeightedDiceRollResult {
  const inJail = Boolean(options?.inJail);
  const rng = options?.rng ?? Math.random;

  const { probs, totalBonus } = computeWeightedDiceProbabilities(
    currentPos,
    activeTalismans,
    rollerId,
    inJail,
  );

  let dice1: number;
  let dice2: number;

  if (totalBonus <= 0) {
    dice1 = Math.min(6, Math.floor(rng() * 6) + 1);
    dice2 = Math.min(6, Math.floor(rng() * 6) + 1);
  } else {
    const r = rng();
    let chosenSum = 12;
    let cumulative = 0;
    for (let s = 2; s <= 12; s++) {
      cumulative += probs[s];
      if (r < cumulative) {
        chosenSum = s;
        break;
      }
    }
    const pairs = DICE_PAIRS_BY_SUM[chosenSum];
    const pairIdx = Math.min(
      pairs.length - 1,
      Math.floor(rng() * pairs.length),
    );
    [dice1, dice2] = pairs[pairIdx];
  }

  const total = dice1 + dice2;
  const normCurrent = ((currentPos % 40) + 40) % 40;
  const landedPos = (normCurrent + total) % 40;

  const triggeredTalismans = inJail
    ? []
    : activeTalismans.filter(
        (t) =>
          t.playerId !== rollerId &&
          ((t.tilePosition % 40) + 40) % 40 === landedPos,
      );

  return {
    dice1,
    dice2,
    isDouble: dice1 === dice2,
    total,
    cursedHit: triggeredTalismans.length > 0,
    triggeredTalismans,
  };
}

@Injectable()
export class InteractionService implements OnModuleDestroy {
  // sessionId -> playerId đang giữ lượt hiện tại
  private readonly roomCurrentTurn = new Map<string, string>();
  // sessionId -> Map<playerId, TalismanStamp> (các bùa đang dán trong lượt hiện tại)
  private readonly roomTalismans = new Map<
    string,
    Map<string, TalismanStamp>
  >();
  // sessionId -> Set<playerId> đã dùng lượt dán bùa trong lượt đối thủ hiện tại
  private readonly roomUsedTalismanThisTurn = new Map<string, Set<string>>();
  private readonly lastThrowAt = new Map<string, number>();
  // sessionId -> mốc hoạt động gần nhất để quét dọn phòng bỏ hoang trên RAM
  private readonly roomLastActivityAt = new Map<string, number>();
  private activeRoomChecker?: (sessionId: string) => boolean;
  private cleanupTimer: ReturnType<typeof setInterval> | null = null;

  constructor() {
    this.cleanupTimer = setInterval(() => {
      this.sweepStaleRooms();
    }, ROOM_CLEANUP_INTERVAL_MS);
    this.cleanupTimer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.cleanupTimer) {
      clearInterval(this.cleanupTimer);
      this.cleanupTimer = null;
    }
  }

  registerActiveRoomChecker(checker: (sessionId: string) => boolean): void {
    this.activeRoomChecker = checker;
  }

  touchRoom(sessionId: string, now: number = Date.now()): void {
    if (!sessionId) return;
    this.roomLastActivityAt.set(sessionId, now);
  }

  getRoomLastActivityAt(sessionId: string): number | null {
    return this.roomLastActivityAt.get(sessionId) ?? null;
  }

  /**
   * Quét dọn dữ liệu tạm trên RAM cho các phòng không hoạt động quá 2 giờ
   * hoặc không còn bất kỳ socket nào đang kết nối.
   */
  sweepStaleRooms(
    now: number = Date.now(),
    hasActiveSockets?: (sessionId: string) => boolean,
  ): number {
    const checker = hasActiveSockets ?? this.activeRoomChecker;
    const roomIds = new Set<string>([
      ...this.roomLastActivityAt.keys(),
      ...this.roomCurrentTurn.keys(),
      ...this.roomTalismans.keys(),
      ...this.roomUsedTalismanThisTurn.keys(),
    ]);
    for (const rateKey of this.lastThrowAt.keys()) {
      const sepIdx = rateKey.indexOf(':');
      if (sepIdx > 0) {
        roomIds.add(rateKey.slice(0, sepIdx));
      }
    }

    let evicted = 0;
    for (const sessionId of roomIds) {
      // Dọn lười các bùa quá hạn trước
      const playerMap = this.roomTalismans.get(sessionId);
      if (playerMap) {
        for (const [pid, stamp] of playerMap.entries()) {
          if (stamp.expiresAt <= now) {
            playerMap.delete(pid);
          }
        }
        if (playerMap.size === 0) {
          this.roomTalismans.delete(sessionId);
        }
      }

      const lastAct = this.roomLastActivityAt.get(sessionId) ?? 0;
      const isIdleExpired = now - lastAct > ROOM_INACTIVE_TTL_MS;
      const hasNoSockets = checker ? !checker(sessionId) : false;

      if (isIdleExpired || hasNoSockets) {
        this.clearRoom(sessionId);
        evicted++;
      }
    }

    return evicted;
  }

  isValidItem(item: unknown): item is ThrowableItemType {
    return (
      typeof item === 'string' &&
      (VALID_THROWABLE_ITEMS as readonly string[]).includes(item)
    );
  }

  getCurrentTurnId(sessionId: string): string | null {
    return this.roomCurrentTurn.get(sessionId) ?? null;
  }

  /**
   * Đồng bộ currentTurnId hiện tại của phòng (dùng lúc khởi tạo / lắc xúc xắc).
   * Nếu phát hiện lượt đã chuyển sang người chơi mới thì dọn bùa cũ và hồi lượt dán bùa.
   */
  ensureCurrentTurn(
    sessionId: string,
    currentTurnId: string | null,
    now: number = Date.now(),
  ): void {
    if (!sessionId || !currentTurnId) return;
    this.touchRoom(sessionId, now);
    const prev = this.roomCurrentTurn.get(sessionId);
    if (prev === undefined) {
      this.roomCurrentTurn.set(sessionId, currentTurnId);
      return;
    }
    if (prev !== currentTurnId) {
      this.advanceTurn(sessionId, currentTurnId, now);
    }
  }

  /**
   * Gọi khi kết thúc lượt (TURN_ENDED):
   * - Nếu chuyển sang người chơi mới (nextTurnId !== prevTurnId): xóa toàn bộ bùa của lượt vừa qua
   *   và hồi lại lượt dán bùa cho tất cả người chơi.
   * - Nếu vẫn là chính người chơi đó (đổ xúc xắc đôi được đi tiếp): giữ nguyên bùa trong lượt đó.
   */
  advanceTurn(
    sessionId: string,
    nextTurnId: string | null,
    now: number = Date.now(),
  ): boolean {
    if (!sessionId) return false;
    this.touchRoom(sessionId, now);
    if (!nextTurnId) {
      this.roomCurrentTurn.delete(sessionId);
      this.roomTalismans.delete(sessionId);
      this.roomUsedTalismanThisTurn.delete(sessionId);
      return true;
    }

    const prevTurnId = this.roomCurrentTurn.get(sessionId);
    this.roomCurrentTurn.set(sessionId, nextTurnId);

    if (prevTurnId !== nextTurnId) {
      this.roomTalismans.delete(sessionId);
      this.roomUsedTalismanThisTurn.delete(sessionId);
      return true;
    }
    return false;
  }

  placeTalisman(params: {
    sessionId: string;
    playerId: string;
    username: string;
    tilePosition: number;
    currentTurnId?: string | null;
    angle?: number;
    now?: number;
  }): PlaceTalismanResult {
    const { sessionId, playerId, username, tilePosition } = params;
    const now = params.now ?? Date.now();

    if (!sessionId || !playerId) {
      return { ok: false, error: 'Thiếu thông tin phòng hoặc người chơi.' };
    }

    if (
      typeof tilePosition !== 'number' ||
      !Number.isInteger(tilePosition) ||
      tilePosition < 0 ||
      tilePosition > 39
    ) {
      return { ok: false, error: 'Vị trí ô dán bùa không hợp lệ (0..39).' };
    }

    this.touchRoom(sessionId, now);

    if (params.currentTurnId) {
      this.ensureCurrentTurn(sessionId, params.currentTurnId, now);
    }
    const activeTurnId =
      params.currentTurnId ?? this.roomCurrentTurn.get(sessionId) ?? null;

    if (activeTurnId && activeTurnId === playerId) {
      return {
        ok: false,
        error: 'Chỉ được dán bùa trong lượt của người chơi khác!',
      };
    }

    let usedSet = this.roomUsedTalismanThisTurn.get(sessionId);
    if (!usedSet) {
      usedSet = new Set<string>();
      this.roomUsedTalismanThisTurn.set(sessionId, usedSet);
    }

    if (usedSet.has(playerId)) {
      return {
        ok: false,
        error: 'Bạn đã dán bùa ở lượt này rồi, sang người mới sẽ hồi lại!',
      };
    }

    const computedAngle =
      typeof params.angle === 'number' && Number.isFinite(params.angle)
        ? Math.max(-25, Math.min(25, params.angle))
        : Math.round((Math.random() * 24 - 12) * 10) / 10;

    const talisman: TalismanStamp = {
      id: randomUUID(),
      sessionId,
      playerId,
      username: username.trim() || 'Người chơi',
      tilePosition,
      angle: computedAngle,
      turnOwnerId: activeTurnId,
      createdAt: now,
      expiresAt: now + TALISMAN_SAFETY_TTL_MS,
    };

    let playerMap = this.roomTalismans.get(sessionId);
    if (!playerMap) {
      playerMap = new Map<string, TalismanStamp>();
      this.roomTalismans.set(sessionId, playerMap);
    }

    // Dọn lười các lá bùa đã hết hạn khi ghi
    for (const [pid, existing] of playerMap.entries()) {
      if (existing.expiresAt <= now) {
        playerMap.delete(pid);
      }
    }

    playerMap.set(playerId, talisman);
    usedSet.add(playerId);

    return { ok: true, talisman };
  }

  getActiveTalismans(
    sessionId: string,
    now: number = Date.now(),
  ): TalismanStamp[] {
    if (!sessionId) return [];
    const playerMap = this.roomTalismans.get(sessionId);
    if (!playerMap) return [];

    this.touchRoom(sessionId, now);
    const active: TalismanStamp[] = [];
    // Dọn lười các lá bùa đã quá hạn ngay khi đọc
    for (const [pid, stamp] of playerMap.entries()) {
      if (stamp.expiresAt <= now) {
        playerMap.delete(pid);
      } else {
        active.push(stamp);
      }
    }
    if (playerMap.size === 0) {
      this.roomTalismans.delete(sessionId);
    }
    return active;
  }

  findTriggeredTalismans(
    sessionId: string,
    moverPlayerId: string,
    landedPosition: number,
    now: number = Date.now(),
  ): TalismanStamp[] {
    const active = this.getActiveTalismans(sessionId, now);
    if (active.length === 0) return [];
    const normTile = ((landedPosition % 40) + 40) % 40;
    return active.filter(
      (t) =>
        t.playerId !== moverPlayerId &&
        ((t.tilePosition % 40) + 40) % 40 === normTile,
    );
  }

  getUsedTalismanPlayerIds(sessionId: string): string[] {
    if (!sessionId) return [];
    return Array.from(this.roomUsedTalismanThisTurn.get(sessionId) ?? []);
  }

  throwItem(params: {
    sessionId: string;
    fromPlayerId: string;
    fromUsername: string;
    targetPlayerId: string;
    targetUsername: string;
    item: unknown;
    roomPlayerIds?: Set<string> | string[];
    now?: number;
  }): ThrowItemResult {
    const {
      sessionId,
      fromPlayerId,
      fromUsername,
      targetPlayerId,
      targetUsername,
      item,
      roomPlayerIds,
    } = params;
    const now = params.now ?? Date.now();

    if (!sessionId || !fromPlayerId || !targetPlayerId) {
      return { ok: false, error: 'Thiếu thông tin người ném hoặc mục tiêu.' };
    }

    if (fromPlayerId === targetPlayerId) {
      return {
        ok: false,
        error: 'Không thể tự ném vật phẩm vào chính mình!',
      };
    }

    if (!this.isValidItem(item)) {
      return { ok: false, error: 'Vật phẩm ném không hợp lệ.' };
    }

    if (roomPlayerIds) {
      const idSet =
        roomPlayerIds instanceof Set ? roomPlayerIds : new Set(roomPlayerIds);
      if (!idSet.has(fromPlayerId) || !idSet.has(targetPlayerId)) {
        return {
          ok: false,
          error: 'Người chơi mục tiêu không có mặt trong phòng.',
        };
      }
    }

    const rateKey = `${sessionId}:${fromPlayerId}`;
    const prevAt = this.lastThrowAt.get(rateKey);
    if (prevAt !== undefined && now - prevAt < THROW_ITEM_COOLDOWN_MS) {
      return {
        ok: false,
        error: 'Đang hồi chiêu ném đồ (1s)!',
      };
    }

    this.touchRoom(sessionId, now);

    const event: ThrownItemEvent = {
      id: randomUUID(),
      sessionId,
      fromPlayerId,
      fromUsername: fromUsername.trim() || 'Người chơi',
      targetPlayerId,
      targetUsername: targetUsername.trim() || 'Đối thủ',
      item,
      createdAt: now,
    };

    this.lastThrowAt.set(rateKey, now);
    return { ok: true, event };
  }

  clearRoom(sessionId: string): void {
    if (!sessionId) return;
    this.roomCurrentTurn.delete(sessionId);
    this.roomTalismans.delete(sessionId);
    this.roomUsedTalismanThisTurn.delete(sessionId);
    this.roomLastActivityAt.delete(sessionId);

    const prefix = `${sessionId}:`;
    for (const key of this.lastThrowAt.keys()) {
      if (key.startsWith(prefix)) {
        this.lastThrowAt.delete(key);
      }
    }
  }
}
