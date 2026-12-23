import * as Phaser from 'phaser';
import { BOARD_CELLS } from '../constants/board.constant';

export default class BootScene extends Phaser.Scene {
  constructor() {
    super('BootScene');
  }

  preload() {
    const apiUrl = (
      process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000'
    ).replace(/\/+$/, '');
    this.load.json('boardData', `${apiUrl}/game/board`, undefined, {
      responseType: 'text',
      header: 'ngrok-skip-browser-warning',
      headerValue: 'true',
    });
  }

  create() {
    // Nếu load từ API thất bại (hoặc server offline), sử dụng BOARD_CELLS dự phòng
    const loadedData = this.cache.json.get('boardData');
    if (!loadedData || !Array.isArray(loadedData)) {
      console.warn('Không thể tải boardData từ server, dùng dữ liệu bàn cờ mặc định (fallback)');
      this.cache.json.add('boardData', BOARD_CELLS);
    }

    // Lấy dữ liệu từ registry (được set lúc khởi tạo game)
    const sessionId = this.registry.get('sessionId');
    const playerId = this.registry.get('playerId');

    // Sau khi load xong, chuyển thẳng sang MainScene kèm tham số
    this.scene.start('MainScene', { sessionId, playerId });
  }
}
