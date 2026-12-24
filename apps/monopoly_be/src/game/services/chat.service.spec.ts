import {
  CHAT_MAX_MESSAGES_PER_ROOM,
  CHAT_MAX_TEXT_LENGTH,
  CHAT_RATE_LIMIT_MS,
  ChatService,
} from './chat.service';

describe('ChatService', () => {
  let service: ChatService;

  beforeEach(() => {
    service = new ChatService();
  });

  it('từ chối tin nhắn rỗng hoặc chỉ chứa khoảng trắng', () => {
    const result = service.addMessage({
      sessionId: 'room-1',
      playerId: 'p1',
      username: 'An',
      text: '    ',
      now: 1000,
    });

    expect(result.ok).toBe(false);
    expect(service.getHistory('room-1')).toHaveLength(0);
  });

  it('trim khoảng trắng hai đầu và cắt tối đa 180 ký tự', () => {
    const longText = `   ${'a'.repeat(250)}   `;
    const result = service.addMessage({
      sessionId: 'room-1',
      playerId: 'p1',
      username: 'An',
      text: longText,
      now: 1000,
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.message.text).toHaveLength(CHAT_MAX_TEXT_LENGTH);
      expect(result.message.text).toBe('a'.repeat(CHAT_MAX_TEXT_LENGTH));
    }
  });

  it('chặn spam trong vòng 500ms theo cặp sessionId:playerId nhưng cho phép người khác hoặc sau 500ms', () => {
    const first = service.addMessage({
      sessionId: 'room-1',
      playerId: 'p1',
      username: 'An',
      text: 'Hello',
      now: 1000,
    });
    expect(first.ok).toBe(true);

    // Cùng người chơi sau 200ms -> bị chặn
    const tooFast = service.addMessage({
      sessionId: 'room-1',
      playerId: 'p1',
      username: 'An',
      text: 'Spam!',
      now: 1200,
    });
    expect(tooFast.ok).toBe(false);

    // Người chơi khác cùng phòng sau 200ms -> hợp lệ
    const otherPlayer = service.addMessage({
      sessionId: 'room-1',
      playerId: 'p2',
      username: 'Bình',
      text: 'Hi!',
      now: 1200,
    });
    expect(otherPlayer.ok).toBe(true);

    // Người chơi p1 sau đủ 500ms -> hợp lệ trở lại
    const afterCooldown = service.addMessage({
      sessionId: 'room-1',
      playerId: 'p1',
      username: 'An',
      text: 'Ok rồi',
      now: 1000 + CHAT_RATE_LIMIT_MS,
    });
    expect(afterCooldown.ok).toBe(true);
  });

  it('giữ đúng tối đa 50 tin nhắn gần nhất theo cơ chế ring buffer', () => {
    const total = CHAT_MAX_MESSAGES_PER_ROOM + 10;
    for (let i = 1; i <= total; i++) {
      const res = service.addMessage({
        sessionId: 'room-ring',
        playerId: 'p1',
        username: 'An',
        text: `Tin số ${i}`,
        now: i * 1000,
      });
      expect(res.ok).toBe(true);
    }

    const history = service.getHistory('room-ring');
    expect(history).toHaveLength(CHAT_MAX_MESSAGES_PER_ROOM);
    expect(history[0].text).toBe('Tin số 11');
    expect(history[history.length - 1].text).toBe(`Tin số ${total}`);
  });

  it('clearRoom xóa sạch lịch sử chat và trạng thái rate limit của phòng đó', () => {
    service.addMessage({
      sessionId: 'room-a',
      playerId: 'p1',
      username: 'An',
      text: 'Hi A',
      now: 1000,
    });
    service.addMessage({
      sessionId: 'room-b',
      playerId: 'p2',
      username: 'Bình',
      text: 'Hi B',
      now: 1000,
    });

    service.clearRoom('room-a');

    expect(service.getHistory('room-a')).toHaveLength(0);
    expect(service.getHistory('room-b')).toHaveLength(1);

    // Sau khi clearRoom, p1 có thể gửi ngay lập tức dù chưa qua 500ms
    const afterClear = service.addMessage({
      sessionId: 'room-a',
      playerId: 'p1',
      username: 'An',
      text: 'New game',
      now: 1100,
    });
    expect(afterClear.ok).toBe(true);
  });

  describe('@mentions parsing', () => {
    const participants = [
      { playerId: 'p1', username: 'hao' },
      { playerId: 'p2', username: 'haonguyen' },
      { playerId: 'p3', username: 'Minh Anh' },
    ];

    it('nhận diện @username không phân biệt hoa thường và loại bỏ trùng lặp', () => {
      const res = service.addMessage({
        sessionId: 'room-m',
        playerId: 'p3',
        username: 'Minh Anh',
        text: '@HAO ơi, @hao trả tiền đi!',
        participants,
        now: 1000,
      });

      expect(res.ok).toBe(true);
      if (res.ok) {
        expect(res.message.mentions).toEqual(['p1']);
      }
    });

    it('ưu tiên tên dài hơn khi hai người chơi có tiền tố giống nhau (hao vs haonguyen)', () => {
      const onlyLong = service.addMessage({
        sessionId: 'room-m',
        playerId: 'p3',
        username: 'Minh Anh',
        text: 'Gọi @haonguyen thôi nhé',
        participants,
        now: 1000,
      });

      expect(onlyLong.ok).toBe(true);
      if (onlyLong.ok) {
        expect(onlyLong.message.mentions).toEqual(['p2']);
      }

      const both = service.addMessage({
        sessionId: 'room-m',
        playerId: 'p3',
        username: 'Minh Anh',
        text: '@hao, @haonguyen vào lắc nào!',
        participants,
        now: 2000,
      });

      expect(both.ok).toBe(true);
      if (both.ok) {
        expect(both.message.mentions.sort()).toEqual(['p1', 'p2']);
      }
    });

    it('nhận diện @all và không khớp nhầm chuỗi email', () => {
      const allRes = service.addMessage({
        sessionId: 'room-m',
        playerId: 'p1',
        username: 'hao',
        text: '@ALL chú ý, gửi mail test@hao.com và @all.',
        participants,
        now: 1000,
      });

      expect(allRes.ok).toBe(true);
      if (allRes.ok) {
        expect(allRes.message.mentions).toEqual(['ALL']);
      }

      const emailOnly = service.addMessage({
        sessionId: 'room-m',
        playerId: 'p3',
        username: 'Minh Anh',
        text: 'Liên hệ admin@hao.com hoặc @hao.com nhé',
        participants,
        now: 2000,
      });

      expect(emailOnly.ok).toBe(true);
      if (emailOnly.ok) {
        expect(emailOnly.message.mentions).toEqual([]);
      }
    });

    it('không tự tag chính người gửi', () => {
      const selfTag = service.addMessage({
        sessionId: 'room-m',
        playerId: 'p1',
        username: 'hao',
        text: '@hao tự gọi mình và @haonguyen',
        participants,
        now: 1000,
      });

      expect(selfTag.ok).toBe(true);
      if (selfTag.ok) {
        expect(selfTag.message.mentions).toEqual(['p2']);
      }
    });
  });
});
