export type CardMood = 'joy' | 'cry' | 'smug' | 'salty' | 'relief' | 'jail';

export type BadgeTone = 'emerald' | 'ruby' | 'gold' | 'slate';

/**
 * Bảng đường dẫn ảnh meme tập trung cho Card Modal (đặt trong apps/monopoly_fe/public/images/).
 * - jail & cry giữ nguyên 2 ảnh khóc hiện có (cry-1.jpeg cho tù, cry-2.jpeg cho mất tiền).
 * - smug dùng ảnh cười đắc ý hiện có (laugh.jpg).
 * - joy, salty, relief có tên file riêng rõ ràng để dễ bổ sung ảnh mới về sau.
 */
export const CARD_MEME_PATHS: Record<CardMood, string> = {
  jail: '/images/jail.jpg',
  cry: '/images/cry.jpg',
  smug: '/images/laugh.jpg',
  joy: '/images/joy.jpg',
  salty: '/images/salty.jpg',
  relief: '/images/relief.jpg',
};

export interface CardReactionInput {
  id?: string;
  type?: string;
  text?: string;
  action?: string;
  value?: number;
  houseCost?: number;
  hotelCost?: number;
}

export interface ResolveCardReactionParams {
  card: CardReactionInput;
  drawerId: string | null;
  viewerId: string;
  isViewerSpectator?: boolean;
  players: any[];
  boardData: any[];
}

export interface CardReactionResult {
  mood: CardMood;
  imageSrc: string;
  badgeText: string | null;
  badgeTone: BadgeTone;
  subtitle: string;
  buttonLabel: string;
}

const RAILROAD_POSITIONS = [5, 15, 25, 35];
const UTILITY_POSITIONS = [12, 28];
const RAILROAD_RENTS = [25, 50, 100, 200];

function formatMoney(val: number): string {
  return Math.abs(val).toLocaleString();
}

function computeTargetDestination(
  action: string,
  value: number | undefined,
  currentPos: number,
): { targetPos: number; willPassGo: boolean } {
  if (action === 'MOVE_TO') {
    const targetPos = ((value ?? 0) % 40 + 40) % 40;
    const willPassGo = targetPos < currentPos && targetPos !== 10;
    return { targetPos, willPassGo };
  }

  if (action === 'MOVE_BY') {
    const steps = value ?? 0;
    const raw = currentPos + steps;
    const willPassGo = raw >= 40;
    const targetPos = ((raw % 40) + 40) % 40;
    return { targetPos, willPassGo };
  }

  if (action === 'ADVANCE_TO_NEAREST_RAILROAD') {
    const nextRR = RAILROAD_POSITIONS.find((pos) => pos > currentPos);
    if (nextRR === undefined) {
      return { targetPos: RAILROAD_POSITIONS[0], willPassGo: true };
    }
    return { targetPos: nextRR, willPassGo: false };
  }

  if (action === 'ADVANCE_TO_NEAREST_UTILITY') {
    const nextUtil = UTILITY_POSITIONS.find((pos) => pos > currentPos);
    if (nextUtil === undefined) {
      return { targetPos: UTILITY_POSITIONS[0], willPassGo: true };
    }
    return { targetPos: nextUtil, willPassGo: false };
  }

  return { targetPos: currentPos, willPassGo: false };
}

function estimateTargetRentLabel(
  action: string,
  targetCell: any,
  owner: any,
  ownedProp: any,
): string | null {
  if (!targetCell || !owner || !ownedProp || ownedProp.isMortgaged) return null;

  if (targetCell.type === 'PROPERTY') {
    let rent = targetCell.baseRent || 0;
    if (ownedProp.hotels > 0) rent = targetCell.rentHotel || 0;
    else if (ownedProp.houses === 4) rent = targetCell.rent4Houses || 0;
    else if (ownedProp.houses === 3) rent = targetCell.rent3Houses || 0;
    else if (ownedProp.houses === 2) rent = targetCell.rent2Houses || 0;
    else if (ownedProp.houses === 1) rent = targetCell.rent1House || 0;
    return rent > 0 ? `$${formatMoney(rent)}` : null;
  }

  if (targetCell.type === 'RAILROAD') {
    const ownedCount = (owner.properties || []).filter((pr: any) =>
      RAILROAD_POSITIONS.includes(pr.position),
    ).length;
    const base = RAILROAD_RENTS[Math.min(Math.max(ownedCount - 1, 0), 3)];
    const finalRent = action === 'ADVANCE_TO_NEAREST_RAILROAD' ? base * 2 : base;
    return `$${formatMoney(finalRent)}`;
  }

  if (targetCell.type === 'UTILITY') {
    if (action === 'ADVANCE_TO_NEAREST_UTILITY') {
      return '10× xúc xắc';
    }
    const ownedCount = (owner.properties || []).filter((pr: any) =>
      UTILITY_POSITIONS.includes(pr.position),
    ).length;
    return `${ownedCount >= 2 ? 10 : 4}× xúc xắc`;
  }

  return null;
}

export function resolveCardReaction({
  card,
  drawerId,
  viewerId,
  isViewerSpectator = false,
  players,
  boardData,
}: ResolveCardReactionParams): CardReactionResult {
  const drawer = players.find((p) => p.id === drawerId) ?? null;
  const drawerName: string = drawer?.user?.username || 'Người chơi';
  const viewer = players.find((p) => p.id === viewerId) ?? null;

  const isNeutral =
    Boolean(isViewerSpectator) ||
    viewer?.role === 'SPECTATOR' ||
    Boolean(viewer?.isBankrupt);
  const isDrawer = !isNeutral && Boolean(drawerId) && drawerId === viewerId;

  const activeOpponents = players.filter(
    (p) => p.role === 'PLAYER' && !p.isBankrupt && p.id !== drawerId,
  );
  const opponentCount = activeOpponents.length;

  const make = (
    mood: CardMood,
    badgeText: string | null,
    badgeTone: BadgeTone,
    subtitle: string,
    buttonLabel = 'ĐÃ HIỂU',
  ): CardReactionResult => ({
    mood,
    imageSrc: CARD_MEME_PATHS[mood],
    badgeText,
    badgeTone,
    subtitle,
    buttonLabel,
  });

  const action = card.action || '';
  const rawVal = card.value ?? 0;

  switch (action) {
    // 1. Nhận / Trả tiền với Ngân hàng
    case 'MONEY': {
      const amount = Math.abs(rawVal);
      if (rawVal >= 0) {
        if (isNeutral) {
          return make(
            'joy',
            `+$${formatMoney(amount)}`,
            'emerald',
            `${drawerName} nhận $${formatMoney(amount)} từ ngân hàng.`,
          );
        }
        if (isDrawer) {
          return make(
            'joy',
            `+$${formatMoney(amount)}`,
            'emerald',
            'Lộc trời cho! Tiền về thẳng ví.',
            `NHẬN +$${formatMoney(amount)}`,
          );
        }
        return make(
          'salty',
          `${drawerName} +$${formatMoney(amount)}`,
          'gold',
          `Nhìn ${drawerName} tự dưng hốt bạc mà cay!`,
        );
      }

      // rawVal < 0: Trả phạt cho Ngân hàng
      if (isNeutral) {
        return make(
          'cry',
          `-$${formatMoney(amount)}`,
          'ruby',
          `${drawerName} phải nộp phạt $${formatMoney(amount)} cho ngân hàng.`,
        );
      }
      if (isDrawer) {
        return make(
          'cry',
          `-$${formatMoney(amount)}`,
          'ruby',
          'Đau ví quá! Tiền không cánh mà bay.',
          `NỘP PHẠT -$${formatMoney(amount)}`,
        );
      }
      return make(
        'smug',
        `${drawerName} -$${formatMoney(amount)}`,
        'emerald',
        `Haha, ${drawerName} vừa bay màu $${formatMoney(amount)}!`,
      );
    }

    // 2. Thẻ Miễn Vào Tù
    case 'GET_OUT_OF_JAIL_FREE': {
      if (isNeutral) {
        return make(
          'joy',
          'THẺ MIỄN TÙ',
          'gold',
          `${drawerName} nhận được Thẻ Miễn Vào Tù.`,
        );
      }
      if (isDrawer) {
        return make(
          'joy',
          '+1 THẺ MIỄN TÙ',
          'emerald',
          'Kim bài miễn tử! Cất kỹ phòng khi sa cơ.',
          'CẤT VÀO VÍ',
        );
      }
      return make(
        'salty',
        `${drawerName} +1 Thẻ`,
        'gold',
        `${drawerName} vừa thủ sẵn kim bài miễn tử...`,
      );
    }

    // 3. Phát tiền cho mỗi người chơi khác (VD: Chủ tịch HĐQT trả mỗi người $50)
    case 'PAY_ALL_PLAYERS': {
      const perPlayer = Math.abs(rawVal);
      const totalLost = perPlayer * opponentCount;

      if (isNeutral) {
        return totalLost === 0
          ? make('relief', '$0', 'slate', `${drawerName} không phải trả tiền cho ai.`)
          : make(
              'cry',
              `-$${formatMoney(totalLost)}`,
              'ruby',
              `${drawerName} phải trả $${formatMoney(perPlayer)} cho mỗi người chơi (tổng -$${formatMoney(totalLost)}).`,
            );
      }
      if (isDrawer) {
        if (totalLost === 0) {
          return make(
            'relief',
            'Tốn $0 - Thoát nạn!',
            'emerald',
            'Không có đối thủ nào nhận tiền, giữ nguyên ví!',
            'THOÁT NẠN',
          );
        }
        return make(
          'cry',
          `-$${formatMoney(totalLost)}`,
          'ruby',
          `Làm Chủ tịch tốn kém quá — mất $${formatMoney(perPlayer)} × ${opponentCount} người!`,
          `PHÁT TIỀN -$${formatMoney(totalLost)}`,
        );
      }
      // Đối thủ còn sống được nhận tiền
      return make(
        'joy',
        `+$${formatMoney(perPlayer)}`,
        'emerald',
        `Cảm ơn Chủ tịch ${drawerName} đã phát lộc $${formatMoney(perPlayer)} nhé!`,
      );
    }

    // 4. Thu tiền từ mỗi người chơi khác (VD: Sinh nhật thu mỗi người $10)
    case 'COLLECT_FROM_ALL_PLAYERS': {
      const perPlayer = Math.abs(rawVal);
      const totalGain = perPlayer * opponentCount;

      if (isNeutral) {
        return make(
          'smug',
          `+$${formatMoney(totalGain)}`,
          'emerald',
          `${drawerName} thu $${formatMoney(perPlayer)} từ mỗi người chơi (tổng +$${formatMoney(totalGain)}).`,
        );
      }
      if (isDrawer) {
        if (totalGain === 0) {
          return make(
            'relief',
            '+$0',
            'slate',
            'Không có đối thủ nào để thu tiền.',
            'ĐÃ HIỂU',
          );
        }
        return make(
          'smug',
          `+$${formatMoney(totalGain)}`,
          'emerald',
          `Cảm ơn ${opponentCount} nhà tài trợ đã góp tiền nhé!`,
          `THU TIỀN +$${formatMoney(totalGain)}`,
        );
      }
      // Tất cả đối thủ bị trừ tiền cũng nhìn thấy meme cười khiêu khích + nhãn đỏ bị bào
      return make(
        'smug',
        `Bạn bị bào -$${formatMoney(perPlayer)}`,
        'ruby',
        `${drawerName} đang cười khẩy nhìn bạn móc ví $${formatMoney(perPlayer)} kìa!`,
      );
    }

    // 5. Sửa chữa nhà cửa / khách sạn
    case 'REPAIR_PROPERTY':
    case 'REPAIR_BUILDINGS': {
      const houseCost = card.houseCost ?? (rawVal > 0 ? rawVal : 25);
      const hotelCost = card.hotelCost ?? 100;
      const props: any[] = drawer?.properties || [];
      const totalHouses = props.reduce((sum, pr) => sum + (pr.houses || 0), 0);
      const totalHotels = props.reduce((sum, pr) => sum + (pr.hotels || 0), 0);
      const totalRepair = totalHouses * houseCost + totalHotels * hotelCost;

      if (isNeutral) {
        return make(
          totalRepair === 0 ? 'relief' : 'cry',
          totalRepair === 0 ? '$0' : `-$${formatMoney(totalRepair)}`,
          totalRepair === 0 ? 'slate' : 'ruby',
          `${drawerName} tốn $${formatMoney(totalRepair)} chi phí sửa chữa công trình.`,
        );
      }
      if (isDrawer) {
        if (totalRepair === 0) {
          return make(
            'relief',
            'Tốn $0 - Thoát nạn!',
            'emerald',
            'Chưa xây căn nhà nào nên không tốn một xu!',
            'THOÁT NẠN',
          );
        }
        return make(
          'cry',
          `-$${formatMoney(totalRepair)}`,
          'ruby',
          `Sửa ${totalHouses} nhà & ${totalHotels} khách sạn — xót hết cả ruột!`,
          `TRẢ PHÍ -$${formatMoney(totalRepair)}`,
        );
      }
      if (totalRepair === 0) {
        return make(
          'salty',
          `${drawerName} tốn $0`,
          'gold',
          `${drawerName} chưa có nhà nên thoát nạn ngoạn mục!`,
        );
      }
      return make(
        'smug',
        `${drawerName} -$${formatMoney(totalRepair)}`,
        'emerald',
        `Đất lắm nhà nhiều cho cố, ${drawerName} bay ngay $${formatMoney(totalRepair)}!`,
      );
    }

    // 6. Bắt vào tù
    case 'GO_TO_JAIL': {
      if (isNeutral) {
        return make(
          'jail',
          'VÀO TÙ',
          'ruby',
          `${drawerName} bị áp giải thẳng vào tù.`,
        );
      }
      if (isDrawer) {
        return make(
          'jail',
          'VÀO TÙ NGAY',
          'ruby',
          'Còng số 8 trao tay, mất luôn thưởng qua ô Bắt Đầu!',
          'CHẤP NHẬN VÀO TÙ',
        );
      }
      return make(
        'smug',
        `${drawerName} VÀO TÙ`,
        'emerald',
        `Tạm biệt ${drawerName}, chúc ngồi bóc lịch vui vẻ nhé!`,
      );
    }

    // 7. Các thẻ di chuyển (MOVE_TO, MOVE_BY, ADVANCE_TO_NEAREST_RAILROAD, ADVANCE_TO_NEAREST_UTILITY)
    case 'MOVE_TO':
    case 'MOVE_BY':
    case 'ADVANCE_TO_NEAREST_RAILROAD':
    case 'ADVANCE_TO_NEAREST_UTILITY': {
      const currentPos = drawer?.position ?? 0;
      const { targetPos, willPassGo } = computeTargetDestination(
        action,
        card.value,
        currentPos,
      );
      const targetCell = boardData.find((c) => c.position === targetPos) ?? null;
      const targetName = targetCell?.name || `Ô số ${targetPos}`;

      // Trường hợp lùi/tiến trúng ô Thuế (VD: ở ô 7 Cơ Hội lùi 3 ô trúng Thuế Thu Nhập ô 4)
      if (targetCell?.type === 'INCOME_TAX' || targetCell?.type === 'LUXURY_TAX') {
        const tax = targetCell.price || 0;
        if (isNeutral) {
          return make(
            'cry',
            `-$${formatMoney(tax)}`,
            'ruby',
            `${drawerName} di chuyển vào ${targetName} và nộp thuế $${formatMoney(tax)}.`,
          );
        }
        if (isDrawer) {
          return make(
            'cry',
            `Sắp nộp -$${formatMoney(tax)}`,
            'ruby',
            `Di chuyển thẳng vào ${targetName} mới đau!`,
            'ĐI NỘP THUẾ',
          );
        }
        return make(
          'smug',
          `${drawerName} -$${formatMoney(tax)}`,
          'emerald',
          `${drawerName} sắp dẫm thẳng vào ${targetName}!`,
        );
      }

      // Kiểm tra chủ sở hữu của ô đích
      let owner: any = null;
      let ownedProp: any = null;
      for (const p of players) {
        const found = (p.properties || []).find((pr: any) => pr.position === targetPos);
        if (found) {
          owner = p;
          ownedProp = found;
          break;
        }
      }

      const isOpponentActiveLand =
        Boolean(owner) &&
        owner.id !== drawerId &&
        !owner.isBankrupt &&
        Boolean(ownedProp) &&
        !ownedProp.isMortgaged;

      if (isOpponentActiveLand) {
        const rentLabel = estimateTargetRentLabel(action, targetCell, owner, ownedProp);
        const ownerName = owner.user?.username || 'đối thủ';

        if (isNeutral) {
          return make(
            'cry',
            rentLabel ? `Tô ${rentLabel}` : 'Đất có chủ',
            'ruby',
            `${drawerName} di chuyển tới ${targetName} (đất của ${ownerName}).`,
          );
        }
        if (isDrawer) {
          return make(
            'cry',
            rentLabel ? `Sắp nộp -${rentLabel}` : 'Đất đối thủ!',
            'ruby',
            `Ôi không! ${targetName} đang thuộc sở hữu của ${ownerName}!`,
            'ĐI NỘP TÔ...',
          );
        }
        if (viewerId === owner.id) {
          return make(
            'smug',
            rentLabel ? `Sắp thu +${rentLabel}` : 'Sắp thu tô!',
            'emerald',
            `Khách VIP ${drawerName} tới nộp tô tại ${targetName}!`,
          );
        }
        return make(
          'smug',
          `${drawerName} dẫm đất có chủ`,
          'gold',
          `${drawerName} sắp phải nộp tô cho ${ownerName} tại ${targetName}!`,
        );
      }

      // Đất đối thủ nhưng đang thế chấp -> thoát nạn
      const isOpponentMortgagedLand =
        Boolean(owner) &&
        owner.id !== drawerId &&
        Boolean(ownedProp?.isMortgaged);

      if (isOpponentMortgagedLand) {
        if (isNeutral) {
          return make(
            'relief',
            'Miễn tô (Thế chấp)',
            'slate',
            `${drawerName} tới ${targetName} đang thế chấp nên được miễn tiền tô.`,
          );
        }
        if (isDrawer) {
          return make(
            'relief',
            'Tốn $0 - Thoát nạn!',
            'emerald',
            `${targetName} đang thế chấp — hạ cánh miễn phí!`,
            'DI CHUYỂN NGAY',
          );
        }
        return make(
          'salty',
          'Miễn tô ($0)',
          'gold',
          `May cho ${drawerName}, ${targetName} đang thế chấp nên không mất đồng nào!`,
        );
      }

      // Đất trống / Đất của mình / Ô Bắt Đầu / Ô an toàn
      const givesGoBonus = willPassGo || targetPos === 0;
      const safeBadge = givesGoBonus
        ? '+$200 qua GO'
        : targetCell?.price && !owner
          ? `Đất trống ($${formatMoney(targetCell.price)})`
          : targetName;

      if (isNeutral) {
        return make(
          'joy',
          safeBadge,
          givesGoBonus ? 'emerald' : 'slate',
          `${drawerName} di chuyển tới ${targetName}.`,
        );
      }
      if (isDrawer) {
        return make(
          'joy',
          safeBadge,
          givesGoBonus ? 'emerald' : 'gold',
          givesGoBonus
            ? `Tiến tới ${targetName} và bỏ túi ngay +$200!`
            : `Đi tới ${targetName} thuận lợi!`,
          'DI CHUYỂN NGAY',
        );
      }
      return make(
        'salty',
        givesGoBonus ? `${drawerName} +$200` : safeBadge,
        'gold',
        givesGoBonus
          ? `${drawerName} vừa được đi vừa ẵm thêm $200 qua ô Bắt Đầu!`
          : `${drawerName} hạ cánh an toàn tại ${targetName}.`,
      );
    }

    default: {
      return make(
        isNeutral ? 'relief' : isDrawer ? 'joy' : 'salty',
        null,
        'slate',
        isDrawer ? 'Thực hiện hiệu ứng trên lá bài.' : `${drawerName} vừa rút một thẻ sự kiện.`,
        'ĐÃ HIỂU',
      );
    }
  }
}
