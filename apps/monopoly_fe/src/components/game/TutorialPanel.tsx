'use client';

import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  Compass,
  Coins,
  Dices,
  HelpCircle,
  Home,
  Hotel,
  Lock,
  MessageCircle,
  Minimize2,
  Play,
  RotateCw,
  Settings,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import {
  THROWABLE_ITEMS_META,
  ThrowableItemSvg,
} from './Interaction3DEffects';

export type TutorialCategoryKey =
  | 'all'
  | 'basic'
  | 'talisman'
  | 'social'
  | 'controls'
  | 'audio';

interface TutorialEntry {
  id: string;
  title: string;
  description: string;
  tags: string[];
  visual: React.ReactNode;
}

interface TutorialSection {
  key: Exclude<TutorialCategoryKey, 'all'>;
  label: string;
  entries: TutorialEntry[];
}

const CATEGORY_TABS: ReadonlyArray<{
  key: TutorialCategoryKey;
  label: string;
}> = [
  { key: 'all', label: 'Tất cả' },
  { key: 'basic', label: 'Luật cơ bản' },
  { key: 'talisman', label: 'Dán bùa' },
  { key: 'social', label: 'Ném đồ & Chat' },
  { key: 'controls', label: 'Điều khiển' },
  { key: 'audio', label: 'Âm thanh' },
];

/**
 * Nút công tắc Bật/Tắt Hướng dẫn thống nhất đặt cạnh nút Cài đặt ở Sảnh chờ và Bàn cờ.
 */
export const TutorToggleButton: React.FC<{
  isOpen: boolean;
  onToggle: () => void;
  size?: 'lobby' | 'hud';
}> = ({ isOpen, onToggle, size = 'hud' }) => {
  const heightClass = size === 'lobby' ? 'h-10 px-3' : 'h-9 px-2';

  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={isOpen}
      aria-label="Bật tắt hướng dẫn"
      title={isOpen ? 'Đang bật hướng dẫn (nhấn để tắt)' : 'Mở hướng dẫn chơi'}
      className={`bg-panel-tactile ${heightClass} rounded-2xl flex items-center gap-1 text-xs font-display font-extrabold transition-colors cursor-pointer shrink-0 ${
        isOpen
          ? '!bg-amber-300 text-slate-950 ring-2 ring-amber-700'
          : 'text-slate-800 hover:bg-[#f3ede0]'
      }`}
    >
      <HelpCircle
        className={`w-4 h-4 shrink-0 ${
          isOpen ? 'text-amber-950' : 'text-amber-700'
        }`}
      />
      {size === 'lobby' && (
        <span className="hidden sm:inline tracking-wide">Hướng dẫn</span>
      )}
      <span
        className={`px-1.5 py-0.5 rounded-md text-[10px] font-black uppercase leading-none border ${
          isOpen
            ? 'bg-slate-900 text-amber-300 border-slate-900'
            : 'bg-[#efe7d6] text-slate-600 border-[#cfc3aa]'
        }`}
      >
        {isOpen ? 'Bật' : 'Tắt'}
      </span>
    </button>
  );
};

const InlineFallbackTalisman: React.FC = () => (
  <svg width="26" height="42" viewBox="0 0 32 52" fill="none">
    <path
      d="M4 5L9 2H23L28 5V49H4V5Z"
      fill="#facc15"
      stroke="#78350f"
      strokeWidth="2.2"
      strokeLinejoin="round"
    />
    <rect
      x="6.8"
      y="6"
      width="18.4"
      height="40"
      rx="1.5"
      stroke="#dc2626"
      strokeWidth="1.5"
    />
    <circle cx="16" cy="12" r="3.4" fill="#dc2626" />
    <path
      d="M11.5 18.5H20.5L13 23.5L20 27.5L12 32.5C15 34.5 19.5 34.5 19 37.5"
      stroke="#dc2626"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

interface TutorialPanelProps {
  isOpen: boolean;
  autoShowFirstTime: boolean;
  onClose: () => void;
  onChangeAutoShow: (enabled: boolean) => void;
}

export const TutorialPanel: React.FC<TutorialPanelProps> = ({
  isOpen,
  autoShowFirstTime,
  onClose,
  onChangeAutoShow,
}) => {
  const [activeCategory, setActiveCategory] =
    useState<TutorialCategoryKey>('all');
  const [talismanImgFailed, setTalismanImgFailed] = useState(false);

  // Ưu tiên bắt phím Esc ở pha capture để đóng Hướng dẫn trước khi hủy chế độ dán bùa / modal nền
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const sections: TutorialSection[] = [
    {
      key: 'basic',
      label: '1. Luật cơ bản',
      entries: [
        {
          id: 'roll-doubles',
          title: 'Lắc xúc xắc & Cặp đôi (Double)',
          description:
            'Mỗi người khởi đầu với $1,500. Đổ trúng 2 mặt giống nhau được lắc tiếp lượt nữa, nhưng đổ đôi 3 lần liên tiếp sẽ bị bắt thẳng vào tù.',
          tags: ['Vốn $1,500', 'Đôi → Đi tiếp', '3 đôi → Vào tù'],
          visual: (
            <div className="flex flex-col items-center gap-1">
              <div className="px-2.5 py-1.5 rounded-xl bg-emerald-500 border-2 border-slate-900 shadow-[0_2px_0_#0f172a] text-white font-display font-black text-[10px] flex items-center gap-1">
                <Dices className="w-3.5 h-3.5 shrink-0" />
                <span>LẮC XÚC XẮC</span>
              </div>
              <span className="text-[9px] font-extrabold text-emerald-800 bg-emerald-100 border border-emerald-400 rounded px-1.5 py-0.5">
                6 + 6 = ĐÔI
              </span>
            </div>
          ),
        },
        {
          id: 'pass-go',
          title: 'Đi qua ô Bắt Đầu (GO)',
          description:
            'Mỗi lần di chuyển tiến ngang qua hoặc đáp xuống ô Bắt Đầu (ô 0), ngân hàng thưởng nóng +$200. Đi lùi qua GO hoặc bị giải vào tù không được nhận.',
          tags: ['+$200 mỗi vòng', 'Chỉ tính đi tiến'],
          visual: (
            <div className="flex flex-col items-center gap-1">
              <div className="px-2.5 py-1 rounded-lg bg-[#fffdf7] border-2 border-slate-900 text-slate-900 font-display font-black text-[10px]">
                BẮT ĐẦU (GO)
              </div>
              <span className="px-2 py-0.5 rounded-full bg-emerald-500 border border-slate-900 text-white font-display font-black text-[11px] shadow-[0_1.5px_0_#0f172a]">
                +$200
              </span>
            </div>
          ),
        },
        {
          id: 'buy-build-auction',
          title: 'Mua đất, Đấu giá & Xây dựng',
          description:
            'Đáp vào đất trống có thể mua ngay; nếu bỏ qua, ô đất sẽ đưa ra Đấu giá cho những người không ở tù và đang online (khởi điểm +50% giá gốc). Đất màu xây tối đa 4 Nhà rồi lên 1 Khách sạn.',
          tags: ['Đấu giá +50%', 'Tối đa 4 Nhà → 1 KS'],
          visual: (
            <div className="flex flex-col items-center gap-1.5">
              <div className="flex items-center gap-1">
                <span className="w-6 h-6 rounded-lg bg-emerald-100 border-[1.5px] border-slate-900 flex items-center justify-center text-emerald-700">
                  <Home className="w-3.5 h-3.5" />
                </span>
                <span className="text-[10px] font-black text-slate-500">→</span>
                <span className="w-6 h-6 rounded-lg bg-amber-200 border-[1.5px] border-slate-900 flex items-center justify-center text-amber-900">
                  <Hotel className="w-3.5 h-3.5" />
                </span>
              </div>
              <span className="text-[9px] font-extrabold text-amber-900 bg-amber-100 border border-amber-400 rounded px-1.5 py-0.5">
                4 Bến xe · 2 Công ty
              </span>
            </div>
          ),
        },
        {
          id: 'rent-details',
          title: 'Nộp tiền tô & Xem bảng tô chi tiết',
          description:
            'Đi vào đất đối thủ phải nộp tô theo bậc nhà, số Bến xe ($25–$200) hoặc xúc xắc Công ty (×4 / ×10). Bảng bậc tô được thu gọn sau nút "Xem chi tiết bảng tô" để popup luôn thoáng mắt.',
          tags: ['Công ty ×4 / ×10', 'Bảng tô thu gọn'],
          visual: (
            <div className="flex flex-col items-center gap-1">
              <span className="font-display font-black text-sm text-red-600 leading-none">
                -$120
              </span>
              <div className="px-2 py-1 rounded-lg bg-[#efe7d6] border border-[#cfc3aa] text-slate-700 text-[9px] font-extrabold flex items-center gap-0.5 whitespace-nowrap">
                <ChevronDown className="w-3 h-3 shrink-0" />
                <span>Xem chi tiết bảng tô</span>
              </div>
            </div>
          ),
        },
        {
          id: 'mortgage-tax',
          title: 'Thế chấp, Chuộc đất & Đóng thuế',
          description:
            'Thế chấp đất nhận 50% giá gốc (nếu đang có nhà sẽ tự dỡ toàn bộ nhà) và không thu được tô; cần lắc xúc xắc đủ 2 lần mới được chuộc lại (+10% lãi). Ô Thuế Thu Nhập trừ $200, Thuế Xa Xỉ trừ $100.',
          tags: ['Miễn tô khi thế chấp', 'Chờ 2 lần đổ để chuộc', 'Thuế $200 / $100'],
          visual: (
            <div className="flex flex-col items-center gap-1">
              <div className="px-2 py-1 rounded-lg bg-red-500 border-[1.5px] border-slate-900 text-white text-[9px] font-display font-black flex items-center gap-1 shadow-[0_1.5px_0_#0f172a]">
                <Lock className="w-3 h-3 shrink-0" />
                <span>THẾ CHẤP +50%</span>
              </div>
              <span className="text-[9px] font-bold text-slate-600 flex items-center gap-0.5">
                <Coins className="w-3 h-3 text-amber-600" /> Chuộc +10% lãi
              </span>
            </div>
          ),
        },
        {
          id: 'jail-rules',
          title: 'Thăm Tù (ô 10) & 3 cách Ra Tù',
          description:
            'Đi bình thường vào ô 10 chỉ là Thăm Tù. Khi bị nhốt (đáp ô 30, thẻ Vào Tù hoặc 3 đôi), bạn có thể đóng $50, dùng thẻ Miễn Tù, hoặc đổ đôi để mở khóa thoát tù rồi lắc tiếp để đi (quá 3 lượt tự trừ $50).',
          tags: ['Ô 10: Thăm tù', 'Phạt $50', 'Đổ đôi mở khóa'],
          visual: (
            <div className="flex flex-col items-center gap-1">
              <div className="px-2 py-1 rounded-lg bg-red-600 border-[1.5px] border-slate-900 text-white text-[9px] font-display font-black flex items-center gap-1">
                <ShieldAlert className="w-3 h-3 shrink-0" />
                <span>ĐANG Ở TÙ</span>
              </div>
              <span className="text-[9px] font-extrabold text-slate-700 bg-[#efe7d6] rounded px-1.5 py-0.5">
                $50 · Thẻ · Đổ đôi
              </span>
            </div>
          ),
        },
        {
          id: 'chance-chest',
          title: 'Thẻ Cơ Hội & Khí Vận (40 thẻ)',
          description:
            'Gồm 20 thẻ Cơ Hội và 20 thẻ Khí Vận bay ra lật 3D từ giữa bàn cờ: thưởng/phạt tiền, thu hoặc khao cả bàn, bảo trì nhà cửa, tiến/lùi ô, vào tù hoặc giữ thẻ Miễn Tù.',
          tags: ['20 Cơ Hội', '20 Khí Vận'],
          visual: (
            <div className="flex items-center justify-center gap-1.5">
              <div className="w-9 h-12 rounded-lg bg-amber-400 border-2 border-slate-900 shadow-[0_2px_0_#0f172a] flex flex-col items-center justify-center -rotate-6">
                <span className="font-display font-black text-sm text-slate-950 leading-none">
                  ?
                </span>
                <span className="text-[7px] font-black uppercase text-slate-900 mt-0.5">
                  Cơ Hội
                </span>
              </div>
              <div className="w-9 h-12 rounded-lg bg-sky-500 border-2 border-slate-900 shadow-[0_2px_0_#0f172a] flex flex-col items-center justify-center rotate-6">
                <span className="font-display font-black text-sm text-white leading-none">
                  ★
                </span>
                <span className="text-[7px] font-black uppercase text-white mt-0.5">
                  Khí Vận
                </span>
              </div>
            </div>
          ),
        },
      ],
    },
    {
      key: 'talisman',
      label: '2. Dán bùa yểm ô',
      entries: [
        {
          id: 'talisman-mechanic',
          title: 'Yểm bùa hút xúc xắc đối thủ',
          description:
            'Chỉ dán được trong lượt của đối thủ (mỗi người chờ dán tối đa 1 lá/lượt; hết lượt sang người mới bùa tự tan và hồi lại). Mỗi lá bùa đối thủ cách 2–12 bước tăng +2% tỷ lệ rơi đúng ô đó, cộng dồn tối đa +14%.',
          tags: [
            '1 lá / lượt',
            '+2%/lá (2–12 bước)',
            'Tối đa +14%',
            'Không tự buff',
            'Bỏ qua khi ở tù',
          ],
          visual: (
            <div className="flex flex-col items-center gap-1">
              <div className="relative flex items-center justify-center h-12 w-14">
                {!talismanImgFailed ? (
                  <img
                    src="/images/talisman.png"
                    alt=""
                    onError={() => setTalismanImgFailed(true)}
                    className="w-7 h-11 object-contain -rotate-6 drop-shadow-sm"
                  />
                ) : (
                  <InlineFallbackTalisman />
                )}
              </div>
              <span className="px-1.5 py-0.5 rounded bg-[#7f1d1d] text-[#fef08a] border border-slate-900 text-[9px] font-display font-black leading-none">
                ×3 · +6%
              </span>
            </div>
          ),
        },
        {
          id: 'talisman-stack-view',
          title: 'Xếp xòe 3D & Hủy nhanh khi đang chọn',
          description:
            'Dù nhiều người cùng yểm 1 ô, mặt bàn chỉ xếp xòe tối đa 3 lá đại diện kèm nhãn tổng hợp ×N · +X% để giữ mượt khung hình. Nhấn Esc bất kỳ lúc nào để thoát chế độ chọn ô dán bùa.',
          tags: ['Hiển thị tối đa 3 lá', 'Hết lượt tự xóa'],
          visual: (
            <div className="px-2.5 py-1.5 rounded-xl bg-amber-300 border-2 border-slate-900 shadow-[0_2px_0_#0f172a] text-slate-950 text-[10px] font-display font-black flex items-center gap-1">
              <span>Dán bùa</span>
            </div>
          ),
        },
      ],
    },
    {
      key: 'social',
      label: '3. Ném đồ & Chat Real-Time',
      entries: [
        {
          id: 'throw-items',
          title: 'Ném 5 vật phẩm tương tác vui',
          description:
            'Chọn Gạch, Đá, Dép, Cà chua hoặc Trà sữa rồi click trực tiếp lên quân cờ 3D trên bàn, hoặc bấm thẳng vào tên đối thủ trên khay khi nhiều quân cờ đang đứng chồng chung một ô.',
          tags: ['5 món đồ ném', 'Hồi chiêu 1s', 'Không trừ tiền'],
          visual: (
            <div className="grid grid-cols-3 gap-1 bg-[#f3ede0] p-1.5 rounded-xl border border-[#d6cbb5]">
              {THROWABLE_ITEMS_META.map((m) => (
                <span
                  key={m.id}
                  title={m.label}
                  className="w-6 h-6 rounded-md bg-[#fffdf7] border border-[#d6cbb5] flex items-center justify-center"
                >
                  <ThrowableItemSvg item={m.id} size={18} />
                </span>
              ))}
              <span className="w-6 h-6 rounded-md bg-amber-100 border border-amber-500 flex items-center justify-center text-[9px] font-black text-amber-900">
                1s
              </span>
            </div>
          ),
        },
        {
          id: 'chat-mentions',
          title: 'Chat @mention & Bong bóng thoại 3D',
          description:
            'Gõ @ để mở gợi ý réo tên từng người hoặc @all (phát tiếng "ting" nhẹ ở máy người được gọi). Khi có tin mới khung Chat tự bật ở góc dưới trái mà không cướp con trỏ, đồng thời hiện bong bóng thoại 3D trên đầu nhân vật.',
          tags: ['Tag @username / @all', 'Âm báo ting', 'Bong bóng 3D 4s'],
          visual: (
            <div className="flex flex-col items-center gap-1">
              <div className="px-2 py-1 rounded-xl bg-[#fffdf7] border-2 border-slate-900 text-[9px] font-extrabold text-slate-800 shadow-[0_2px_0_#0f172a] flex items-center gap-1">
                <MessageCircle className="w-3 h-3 text-amber-600 shrink-0" />
                <span className="px-1 rounded bg-amber-300 border border-amber-700 text-slate-950 font-black">
                  @all
                </span>
              </div>
              <span className="text-[9px] font-bold text-slate-500">
                5 câu cà khịa nhanh
              </span>
            </div>
          ),
        },
      ],
    },
    {
      key: 'controls',
      label: '4. Điều khiển & Tiện ích bàn cờ',
      entries: [
        {
          id: 'camera-inspect',
          title: 'Xoay camera 3D & Soi cột sáng tài sản',
          description:
            'Giữ kéo chuột trên nền bàn cờ để xoay 360°, lăn chuột để phóng to/thu nhỏ (65%–180%) hoặc đổi nhanh 3 góc nhìn 3D / ISOMETRIC / TOP-DOWN. Rê chuột vào mục trong "Tài sản của bạn" sẽ chiếu cột sáng 3D lên đúng ô đó, click vào ô bất kỳ để xem bảng giá.',
          tags: ['3D · Isometric · Top-Down', 'Click ô tra cứu'],
          visual: (
            <div className="flex flex-col items-center gap-1">
              <div className="flex items-center gap-1">
                <span className="w-6 h-6 rounded-full bg-[#f3ede0] border border-slate-900 flex items-center justify-center text-slate-800">
                  <RotateCw className="w-3 h-3" />
                </span>
                <span className="px-2 py-0.5 rounded-lg bg-emerald-500 border border-slate-900 text-white font-display font-black text-[9px] flex items-center gap-0.5">
                  <Compass className="w-2.5 h-2.5" /> 3D
                </span>
              </div>
              <span className="text-[9px] font-bold text-slate-600">
                Zoom 65% – 180%
              </span>
            </div>
          ),
        },
        {
          id: 'esc-minimize',
          title: 'Thu gọn Popup & Phím tắt Esc',
          description:
            'Bấm nút thu gọn trên góc phải popup để tạm ẩn xuống nút vàng "MỞ LẠI" ở góc dưới phải khi cần soi lại bàn cờ và số dư. Phím Esc giúp đóng nhanh bảng Hướng dẫn, Cài đặt, bảng tra cứu ô hoặc hủy chọn bùa/ném đồ.',
          tags: ['Thu gọn xem bàn cờ', 'Phím tắt Esc'],
          visual: (
            <div className="flex items-center justify-center gap-1.5">
              <kbd className="px-2 py-1 rounded-lg bg-[#fffdf7] border-2 border-slate-900 shadow-[0_2px_0_#0f172a] font-display font-black text-[10px] text-slate-900">
                Esc
              </kbd>
              <span className="w-7 h-7 rounded-lg bg-[#efe7d6] border border-[#cfc3aa] flex items-center justify-center text-slate-700">
                <Minimize2 className="w-3.5 h-3.5" />
              </span>
            </div>
          ),
        },
      ],
    },
    {
      key: 'audio',
      label: '5. Âm thanh & Cài đặt',
      entries: [
        {
          id: 'audio-settings',
          title: 'Nhạc nền & Hiệu ứng SFX độc lập',
          description:
            'Bấm biểu tượng bánh răng để bật/tắt tổng hoặc kéo riêng âm lượng Nhạc nền ("Backyard" — Dagored) và Hiệu ứng SFX (tiếng xúc xắc, bước nhảy 3D, qua ô GO, chat, bùa, ném đồ) kèm nút Nghe thử.',
          tags: ['Lưu localStorage', 'Tự dừng khi ẩn tab'],
          visual: (
            <div className="flex flex-col items-center gap-1.5">
              <div className="flex items-center gap-1.5">
                <span className="w-7 h-7 rounded-xl bg-[#fffdf7] border-2 border-slate-900 shadow-[0_2px_0_#0f172a] flex items-center justify-center text-slate-800">
                  <Settings className="w-3.5 h-3.5" />
                </span>
                <span className="px-1.5 py-0.5 rounded-md bg-amber-300 border border-slate-900 text-[9px] font-extrabold text-slate-950 flex items-center gap-0.5">
                  <Play className="w-2.5 h-2.5 fill-current" /> Thử
                </span>
              </div>
              <div className="w-16 h-1.5 rounded-full bg-[#e5dcc8] border border-slate-900 relative">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 border border-slate-900 absolute -top-[3px] left-9" />
              </div>
            </div>
          ),
        },
      ],
    },
  ];

  const visibleSections =
    activeCategory === 'all'
      ? sections
      : sections.filter((s) => s.key === activeCategory);

  return (
    <div
      className="fixed inset-0 z-[162] flex items-center justify-center md:justify-end md:items-start md:pt-16 md:pr-6 bg-slate-950/35 p-3 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="false"
      aria-label="Hướng dẫn chơi Cờ Tỷ Phú"
    >
      <div
        className="bg-modal-tactile rounded-2xl w-full max-w-xl max-h-[82vh] flex flex-col overflow-hidden text-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header cố định */}
        <div className="bg-[#f3ede0] border-b-2 border-slate-900 px-4 sm:px-5 py-3 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-8 h-8 rounded-xl bg-amber-300 border-2 border-slate-900 shadow-[0_2px_0_#0f172a] flex items-center justify-center text-slate-950 shrink-0">
              <BookOpen className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h2 className="font-display font-extrabold text-base sm:text-lg uppercase tracking-wide text-slate-900 truncate leading-tight">
                Cẩm nang chơi nhanh
              </h2>
              <p className="text-[11px] font-semibold text-slate-500 truncate">
                Nút thao tác bên trái · Tác dụng & thông số bên phải
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hướng dẫn"
            title="Đóng hướng dẫn (Esc)"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-600 hover:text-slate-950 hover:bg-[#e5dcc8] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Dải tab lọc nhanh theo chủ đề */}
        <div className="bg-[#faf6ec] border-b border-[#d6cbb5] px-3 sm:px-4 py-2 flex items-center gap-1.5 overflow-x-auto shrink-0">
          {CATEGORY_TABS.map((tab) => {
            const isSelected = activeCategory === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveCategory(tab.key)}
                className={`px-2.5 py-1 rounded-xl text-xs font-display font-extrabold whitespace-nowrap border-[1.5px] transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-amber-300 border-slate-900 text-slate-950 shadow-[0_1.5px_0_#0f172a]'
                    : 'bg-[#fffdf7] border-[#d6cbb5] text-slate-600 hover:bg-[#efe7d6] hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Danh sách cuộn mượt các mục 2 cột: Nút bên trái — Tác dụng bên phải */}
        <div className="flex-1 min-h-0 overflow-y-auto p-3.5 sm:p-4 space-y-4">
          {visibleSections.map((section) => (
            <section key={section.key} className="space-y-2">
              <div className="flex items-center gap-1.5 px-1">
                <Sparkles className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                <h3 className="text-xs font-display font-black uppercase tracking-wider text-slate-600">
                  {section.label}
                </h3>
              </div>

              <div className="space-y-2">
                {section.entries.map((entry) => (
                  <div
                    key={entry.id}
                    className="bg-inset-well rounded-xl p-2.5 sm:p-3 flex items-center gap-3"
                  >
                    {/* Cột trái: Mô phỏng trực quan nút / icon / vật phẩm thật (tĩnh, aria-hidden) */}
                    <div
                      aria-hidden="true"
                      className="w-[104px] sm:w-[124px] min-h-[68px] shrink-0 rounded-xl bg-[#fffdf7] border border-[#d6cbb5] px-2 py-2 flex items-center justify-center select-none pointer-events-none"
                    >
                      {entry.visual}
                    </div>

                    {/* Cột phải: Tiêu đề + Mô tả súc tích + Tags thông số chuẩn */}
                    <div className="flex-1 min-w-0 space-y-1">
                      <h4 className="text-sm font-display font-extrabold text-slate-900 leading-snug">
                        {entry.title}
                      </h4>
                      <p className="text-xs font-medium text-slate-700 leading-relaxed">
                        {entry.description}
                      </p>
                      <div className="flex flex-wrap items-center gap-1 pt-0.5">
                        {entry.tags.map((tag) => (
                          <span
                            key={tag}
                            className="inline-block px-2 py-0.5 rounded-md bg-[#efe7d6] border border-[#cfc3aa] text-[10px] font-extrabold text-slate-700 leading-tight"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>

        {/* Footer: Công tắc lưu localStorage bật/tắt tự mở hướng dẫn lần đầu */}
        <div className="bg-[#f3ede0] border-t-2 border-slate-900 px-4 sm:px-5 py-2.5 flex items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={() => onChangeAutoShow(!autoShowFirstTime)}
            aria-pressed={autoShowFirstTime}
            className="flex items-center gap-2 text-left cursor-pointer group"
          >
            <span
              className={`w-9 h-5 rounded-full border-2 border-slate-900 p-0.5 flex items-center transition-colors shrink-0 ${
                autoShowFirstTime
                  ? 'bg-emerald-500 justify-end'
                  : 'bg-[#d8ceba] justify-start'
              }`}
            >
              <span className="w-3 h-3 rounded-full bg-white border border-slate-900 block" />
            </span>
            <span className="text-xs font-bold text-slate-700 group-hover:text-slate-950">
              Tự mở hướng dẫn cho lần đầu vào game
            </span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="btn-3d-base btn-3d-gold px-3.5 py-1.5 text-xs shrink-0"
          >
            Đã hiểu
          </button>
        </div>
      </div>
    </div>
  );
};
