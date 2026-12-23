import * as Phaser from 'phaser';
import { socketService } from '../services/socket.service';
import { BOARD_CELLS } from '../constants/board.constant';

// Bảng màu 8 nhóm đất đồng bộ phong cách tươi sáng của HUD
const colorMap: Record<string, number> = {
  BROWN: 0x92400e,
  LIGHT_BLUE: 0x38bdf8,
  PINK: 0xf472b6,
  ORANGE: 0xf97316,
  RED: 0xef4444,
  YELLOW: 0xfacc15,
  GREEN: 0x16a34a,
  DARK_BLUE: 0x2563eb,
};

export default class MainScene extends Phaser.Scene {
  private dimMap: Map<number, Phaser.GameObjects.Container> = new Map();

  private readonly boardSize = 800;
  private readonly cornerSize = 100;
  private readonly cellWidth = (800 - 2 * 100) / 9;

  constructor() {
    super('MainScene');
  }

  init() {
    // Quân cờ và nhà 3D đã được chuyển sang Board3DPiecesLayer
  }

  private getCellBounds(position: number) {
    let x = 0, y = 0, w = 0, h = 0;
    const p = position % 40;

    if (p === 0) {
      x = this.boardSize - this.cornerSize;
      y = this.boardSize - this.cornerSize;
      w = this.cornerSize;
      h = this.cornerSize;
    } else if (p >= 1 && p <= 9) {
      x = this.boardSize - this.cornerSize - p * this.cellWidth;
      y = this.boardSize - this.cornerSize;
      w = this.cellWidth;
      h = this.cornerSize;
    } else if (p === 10) {
      x = 0;
      y = this.boardSize - this.cornerSize;
      w = this.cornerSize;
      h = this.cornerSize;
    } else if (p >= 11 && p <= 19) {
      x = 0;
      y = this.boardSize - this.cornerSize - (p - 10) * this.cellWidth;
      w = this.cornerSize;
      h = this.cellWidth;
    } else if (p === 20) {
      x = 0;
      y = 0;
      w = this.cornerSize;
      h = this.cornerSize;
    } else if (p >= 21 && p <= 29) {
      x = this.cornerSize + (p - 20 - 1) * this.cellWidth;
      y = 0;
      w = this.cellWidth;
      h = this.cornerSize;
    } else if (p === 30) {
      x = this.boardSize - this.cornerSize;
      y = 0;
      w = this.cornerSize;
      h = this.cornerSize;
    } else if (p >= 31 && p <= 39) {
      x = this.boardSize - this.cornerSize;
      y = this.cornerSize + (p - 30 - 1) * this.cellWidth;
      w = this.cornerSize;
      h = this.cellWidth;
    }

    return { x, y, w, h, cx: x + w / 2, cy: y + h / 2 };
  }

  create() {
    // Khớp hệ tọa độ 800x800 vào canvas độ phân giải thực 1600x1600
    this.cameras.main.setZoom(2);
    this.cameras.main.centerOn(this.boardSize / 2, this.boardSize / 2);

    let boardData = this.cache.json.get('boardData');
    if (!boardData || !Array.isArray(boardData)) {
      console.warn('Không tìm thấy dữ liệu bàn cờ trong cache, sử dụng BOARD_CELLS mặc định!');
      boardData = BOARD_CELLS;
    }

    this.drawCenterBoard();

    boardData.forEach((cell: any) => {
      const p = cell.position;
      const bounds = this.getCellBounds(p);
      this.createCell(p, bounds.x, bounds.y, bounds.w, bounds.h, cell);
    });

    // Viền khung ngoài gọn gàng ôm quanh toàn bộ 40 ô
    const outerFrame = this.add.graphics();
    outerFrame.lineStyle(3, 0x1e293b, 1);
    outerFrame.strokeRect(1.5, 1.5, this.boardSize - 3, this.boardSize - 3);
    outerFrame.setDepth(3);

    socketService.connect();

    socketService.on('PROPERTY_MORTGAGED', this.handlePropertyMortgaged);
    socketService.on('PROPERTY_UNMORTGAGED', this.handlePropertyUnmortgaged);

    this.events.on('shutdown', () => {
      socketService.off('PROPERTY_MORTGAGED', this.handlePropertyMortgaged);
      socketService.off('PROPERTY_UNMORTGAGED', this.handlePropertyUnmortgaged);
    });
  }

  private drawCenterBoard() {
    const g = this.add.graphics();

    // Nền vải nỉ xanh ngọc có chiều sâu 2 lớp
    g.fillStyle(0x115e3b, 1);
    g.fillRect(0, 0, this.boardSize, this.boardSize);

    const innerStart = this.cornerSize;
    const innerSize = this.boardSize - this.cornerSize * 2;

    // Mặt sân trung tâm sáng hơn nhẹ
    g.fillStyle(0x157347, 1);
    g.fillRect(innerStart, innerStart, innerSize, innerSize);

    // Các vòng ánh sáng tâm rất nhẹ tạo cảm giác đèn bàn
    g.fillStyle(0x198754, 0.45);
    g.fillCircle(400, 400, 225);
    g.fillStyle(0x20a464, 0.22);
    g.fillCircle(400, 400, 145);

    // Đường kẻ trang trí viền đôi màu vàng kem
    g.lineStyle(2, 0xfde68a, 0.38);
    g.strokeRect(innerStart + 16, innerStart + 16, innerSize - 32, innerSize - 32);
    g.lineStyle(1, 0xfde68a, 0.22);
    g.strokeRect(innerStart + 22, innerStart + 22, innerSize - 44, innerSize - 44);

    // Hai khay rút thẻ Khí Vận (trên-trái) và Cơ Hội (dưới-phải)
    this.drawCardDeckSlot(215, 225, -45, 'KHÍ VẬN', '★', 0x0ea5e9, 0xe0f2fe);
    this.drawCardDeckSlot(585, 575, -45, 'CƠ HỘI', '?', 0xf59e0b, 0xfef3c7);

    // Bảng biểu trưng MONOPOLY dạng dải băng cổ điển viền vàng
    const banner = this.add.container(this.boardSize / 2, this.boardSize / 2);
    const bg = this.add.graphics();
    // Bóng đổ dải băng
    bg.fillStyle(0x052e16, 0.48);
    bg.fillRoundedRect(-208, -42, 416, 92, 16);
    // Thân băng đỏ thẫm + viền vàng kem
    bg.fillStyle(0xdc2626, 1);
    bg.fillRoundedRect(-210, -48, 420, 90, 16);
    bg.lineStyle(4, 0xfef08a, 1);
    bg.strokeRoundedRect(-210, -48, 420, 90, 16);
    bg.lineStyle(1.5, 0x991b1b, 0.8);
    bg.strokeRoundedRect(-202, -40, 404, 74, 11);
    banner.add(bg);

    const logoText = this.add
      .text(0, -3, 'MONOPOLY', {
        fontFamily: 'Outfit, Plus Jakarta Sans, Arial, sans-serif',
        fontSize: '58px',
        color: '#ffffff',
        fontStyle: 'bold',
        stroke: '#7f1d1d',
        strokeThickness: 6,
        shadow: { offsetX: 0, offsetY: 3, color: 'rgba(0,0,0,0.45)', blur: 4, fill: true },
      })
      .setOrigin(0.5)
      .setResolution(2);
    banner.add(logoText);

    const subText = this.add
      .text(0, 56, 'EDITION VIỆT NAM', {
        fontFamily: 'Outfit, Plus Jakarta Sans, Arial, sans-serif',
        fontSize: '12px',
        color: '#fef08a',
        fontStyle: 'bold',
        letterSpacing: 4,
      })
      .setOrigin(0.5)
      .setResolution(2);
    banner.add(subText);
  }

  private drawCardDeckSlot(
    x: number,
    y: number,
    angle: number,
    label: string,
    symbol: string,
    accentHex: number,
    tintHex: number
  ) {
    const deck = this.add.container(x, y);
    deck.setAngle(angle);

    const g = this.add.graphics();
    // Chồng thẻ giả tạo chiều dày
    g.fillStyle(0x064e3b, 0.45);
    g.fillRoundedRect(-64, -38, 134, 82, 10);
    g.fillStyle(0xffffff, 0.88);
    g.fillRoundedRect(-66, -42, 132, 80, 10);
    g.fillStyle(tintHex, 1);
    g.fillRoundedRect(-68, -45, 132, 80, 10);
    g.lineStyle(2.5, accentHex, 0.95);
    g.strokeRoundedRect(-68, -45, 132, 80, 10);
    g.lineStyle(1, accentHex, 0.35);
    g.strokeRoundedRect(-61, -38, 118, 66, 6);
    deck.add(g);

    const icon = this.add
      .text(0, -14, symbol, {
        fontFamily: 'Outfit, Arial, sans-serif',
        fontSize: '28px',
        color: `#${accentHex.toString(16).padStart(6, '0')}`,
        fontStyle: 'bold',
      })
      .setOrigin(0.5)
      .setResolution(2);
    deck.add(icon);

    const title = this.add
      .text(0, 18, label, {
        fontFamily: 'Outfit, Plus Jakarta Sans, Arial, sans-serif',
        fontSize: '11px',
        color: '#1e293b',
        fontStyle: 'bold',
      })
      .setOrigin(0.5)
      .setResolution(2);
    deck.add(title);
  }

  private createCell(p: number, x: number, y: number, w: number, h: number, cell: any) {
    const cx = x + w / 2;
    const cy = y + h / 2;
    const container = this.add.container(cx, cy);

    let angle = 0;
    let cellW = w;
    let cellH = h;

    if (p >= 1 && p <= 9) {
      angle = 0;
      cellW = w;
      cellH = h;
    } else if (p >= 11 && p <= 19) {
      angle = 90;
      cellW = h;
      cellH = w;
    } else if (p >= 21 && p <= 29) {
      angle = 180;
      cellW = w;
      cellH = h;
    } else if (p >= 31 && p <= 39) {
      angle = -90;
      cellW = h;
      cellH = w;
    } else {
      cellW = w;
      cellH = h;
      if (p === 0) angle = 0;
      if (p === 10) angle = 90;
      if (p === 20) angle = 180;
      if (p === 30) angle = -90;
    }

    container.setAngle(angle);

    // Chọn nền giấy ngà ấm hoặc tông nhạt theo loại ô
    let bgFill = 0xfdfbf7;
    if (p % 10 === 0) {
      if (p === 0) bgFill = 0xecfdf5;
      else if (p === 10) bgFill = 0xfff7ed;
      else if (p === 20) bgFill = 0xf0f9ff;
      else if (p === 30) bgFill = 0xfef2f2;
    } else if (cell.type === 'CHANCE') {
      bgFill = 0xfffbeb;
    } else if (cell.type === 'COMMUNITY_CHEST') {
      bgFill = 0xf0f9ff;
    } else if (cell.type === 'INCOME_TAX' || cell.type === 'LUXURY_TAX') {
      bgFill = 0xfef2f2;
    } else if (cell.type === 'RAILROAD') {
      bgFill = 0xf8fafc;
    }

    const bg = this.add.graphics();
    bg.fillStyle(bgFill, 1);
    bg.fillRect(-cellW / 2, -cellH / 2, cellW, cellH);
    bg.lineStyle(1.5, 0x334155, 0.9);
    bg.strokeRect(-cellW / 2, -cellH / 2, cellW, cellH);
    container.add(bg);

    // Xử lý 4 ô góc nổi bật
    if (p % 10 === 0) {
      this.decorateCornerCell(container, p, cellW, cellH);
      return;
    }

    // Thanh màu nhóm đất có dải sáng nhẹ phía trên
    if (cell.color && colorMap[cell.color] !== undefined) {
      const colorHex = colorMap[cell.color];
      const barSize = 22;
      const colorBar = this.add.graphics();
      colorBar.fillStyle(colorHex, 1);
      colorBar.fillRect(-cellW / 2, -cellH / 2, cellW, barSize);
      // Dải bóng sáng mỏng phía trên thanh màu
      colorBar.fillStyle(0xffffff, 0.24);
      colorBar.fillRect(-cellW / 2 + 1, -cellH / 2 + 1, cellW - 2, 5);
      colorBar.lineStyle(1.5, 0x334155, 0.9);
      colorBar.strokeRect(-cellW / 2, -cellH / 2, cellW, barSize);
      container.add(colorBar);
    } else {
      // Biểu tượng minh họa gọn cho các ô đặc biệt không có thanh màu
      const badgeMap: Record<string, { symbol: string; color: string }> = {
        CHANCE: { symbol: '?', color: '#d97706' },
        COMMUNITY_CHEST: { symbol: '★', color: '#0284c7' },
        RAILROAD: { symbol: '🚆', color: '#334155' },
        UTILITY: { symbol: cell.position === 12 ? '⚡' : '💧', color: '#0284c7' },
        INCOME_TAX: { symbol: '₫', color: '#dc2626' },
        LUXURY_TAX: { symbol: '♦', color: '#dc2626' },
      };
      const badge = badgeMap[cell.type];
      if (badge) {
        const iconText = this.add
          .text(0, 6, badge.symbol, {
            fontFamily: 'Outfit, Arial, sans-serif',
            fontSize: '20px',
            color: badge.color,
            fontStyle: 'bold',
          })
          .setOrigin(0.5)
          .setResolution(2);
        container.add(iconText);
      }
    }

    // Tên ô đất gọn gàng, đậm rõ để dễ đọc khi nghiêng 3D
    let displayName = cell.name.replace(/^Đường\s+/i, '');
    const words = displayName.split(' ');
    if (words.length > 2) {
      displayName = words.slice(0, 2).join(' ') + '\n' + words.slice(2).join(' ');
    }

    const textY = cell.color ? -cellH / 2 + 27 : -cellH / 2 + 10;
    const nameText = this.add
      .text(0, textY, displayName, {
        fontFamily: 'Plus Jakarta Sans, Arial, sans-serif',
        fontSize: '10px',
        color: '#0f172a',
        fontStyle: 'bold',
        align: 'center',
        lineSpacing: -1,
        wordWrap: { width: cellW - 6 },
      })
      .setOrigin(0.5, 0)
      .setResolution(2);
    container.add(nameText);

    // Nhãn giá tiền nổi bật ở đáy ô
    if (cell.price) {
      const pricePill = this.add.graphics();
      pricePill.fillStyle(0xf1f5f9, 1);
      pricePill.fillRoundedRect(-cellW / 2 + 6, cellH / 2 - 19, cellW - 12, 14, 4);
      container.add(pricePill);

      const priceText = this.add
        .text(0, cellH / 2 - 12, `$${cell.price}`, {
          fontFamily: 'Outfit, Arial, sans-serif',
          fontSize: '10.5px',
          color: '#047857',
          fontStyle: 'bold',
        })
        .setOrigin(0.5, 0.5)
        .setResolution(2);
      container.add(priceText);
    }
  }

  private decorateCornerCell(
    container: Phaser.GameObjects.Container,
    p: number,
    cellW: number,
    cellH: number
  ) {
    const inner = this.add.container(0, 0);
    inner.setAngle(-45);

    if (p === 0) {
      const title = this.add
        .text(0, -14, 'BẮT ĐẦU', {
          fontFamily: 'Outfit, Arial, sans-serif',
          fontSize: '13px',
          color: '#047857',
          fontStyle: 'bold',
        })
        .setOrigin(0.5)
        .setResolution(2);
      const goBadge = this.add
        .text(0, 5, 'GO', {
          fontFamily: 'Outfit, Arial, sans-serif',
          fontSize: '24px',
          color: '#dc2626',
          fontStyle: 'bold',
        })
        .setOrigin(0.5)
        .setResolution(2);
      const reward = this.add
        .text(0, 24, '+$200', {
          fontFamily: 'Outfit, Arial, sans-serif',
          fontSize: '11px',
          color: '#059669',
          fontStyle: 'bold',
        })
        .setOrigin(0.5)
        .setResolution(2);
      inner.add([title, goBadge, reward]);
    } else if (p === 10) {
      // Khu vực song sắt nhỏ tượng trưng cho ô Tù
      const jailBox = this.add.graphics();
      jailBox.fillStyle(0xfdba74, 0.45);
      jailBox.fillRoundedRect(-24, -24, 48, 34, 6);
      jailBox.lineStyle(1.5, 0x9a3412, 0.8);
      jailBox.strokeRoundedRect(-24, -24, 48, 34, 6);
      for (let i = -14; i <= 14; i += 7) {
        jailBox.lineBetween(i, -24, i, 10);
      }
      const label = this.add
        .text(0, 22, 'THĂM TÙ', {
          fontFamily: 'Outfit, Arial, sans-serif',
          fontSize: '12px',
          color: '#9a3412',
          fontStyle: 'bold',
        })
        .setOrigin(0.5)
        .setResolution(2);
      inner.add([jailBox, label]);
    } else if (p === 20) {
      const icon = this.add
        .text(0, -10, 'P', {
          fontFamily: 'Outfit, Arial, sans-serif',
          fontSize: '28px',
          color: '#0284c7',
          fontStyle: 'bold',
        })
        .setOrigin(0.5)
        .setResolution(2);
      const label = this.add
        .text(0, 18, 'ĐẬU XE', {
          fontFamily: 'Outfit, Arial, sans-serif',
          fontSize: '12px',
          color: '#0369a1',
          fontStyle: 'bold',
        })
        .setOrigin(0.5)
        .setResolution(2);
      inner.add([icon, label]);
    } else if (p === 30) {
      const icon = this.add
        .text(0, -10, '!', {
          fontFamily: 'Outfit, Arial, sans-serif',
          fontSize: '28px',
          color: '#dc2626',
          fontStyle: 'bold',
        })
        .setOrigin(0.5)
        .setResolution(2);
      const label = this.add
        .text(0, 18, 'VÀO TÙ', {
          fontFamily: 'Outfit, Arial, sans-serif',
          fontSize: '13px',
          color: '#b91c1c',
          fontStyle: 'bold',
        })
        .setOrigin(0.5)
        .setResolution(2);
      inner.add([icon, label]);
    }

    // Viền phụ góc tạo điểm nhấn tinh tế
    const cornerAccent = this.add.graphics();
    cornerAccent.lineStyle(1, 0x94a3b8, 0.35);
    cornerAccent.strokeRect(-cellW / 2 + 5, -cellH / 2 + 5, cellW - 10, cellH - 10);
    container.add([cornerAccent, inner]);
  }

  private handlePropertyMortgaged = (data: any) => {
    const position = data.position;
    if (this.dimMap.has(position)) return;

    const bounds = this.getCellBounds(position);
    const dimContainer = this.add.container(bounds.cx, bounds.cy);
    dimContainer.setDepth(4);

    let angle = 0;
    if (position >= 11 && position <= 19) angle = 90;
    else if (position >= 21 && position <= 29) angle = 180;
    else if (position >= 31 && position <= 39) angle = -90;

    const g = this.add.graphics();
    g.fillStyle(0x0f172a, 0.45);
    g.fillRect(-bounds.w / 2, -bounds.h / 2, bounds.w, bounds.h);
    dimContainer.add(g);

    const badge = this.add
      .text(0, 0, 'THẾ CHẤP', {
        fontFamily: 'Outfit, Arial, sans-serif',
        fontSize: '8.5px',
        color: '#ffffff',
        fontStyle: 'bold',
        backgroundColor: '#dc2626',
        padding: { x: 4, y: 2 },
      })
      .setOrigin(0.5)
      .setAngle(angle)
      .setResolution(2);
    dimContainer.add(badge);

    this.dimMap.set(position, dimContainer);
  };

  private handlePropertyUnmortgaged = (data: any) => {
    const position = data.position;
    if (this.dimMap.has(position)) {
      this.dimMap.get(position)?.destroy();
      this.dimMap.delete(position);
    }
  };
}
