'use client';

import React, { useEffect, useState } from 'react';
import {
  Building2,
  Check,
  Clock,
  Handshake,
  Home,
  Repeat,
  X,
} from 'lucide-react';
import type {
  ActiveNegotiationPayload,
  BuyoutOfferPayload,
} from '@/game/services/socket.service';

interface BuyoutNegotiationModalProps {
  buyoutOffer: BuyoutOfferPayload | null;
  negotiation: ActiveNegotiationPayload | null;
  currentPlayerId: string;
  isSpectator: boolean;
  onInitiateBuyout: () => void;
  onSkipBuyout: () => void;
  onRespondBuyout: (
    action: 'ACCEPT' | 'REJECT' | 'COUNTER',
    newPrice?: number,
  ) => void;
}

export const BuyoutNegotiationModal: React.FC<BuyoutNegotiationModalProps> = ({
  buyoutOffer,
  negotiation,
  currentPlayerId,
  isSpectator,
  onInitiateBuyout,
  onSkipBuyout,
  onRespondBuyout,
}) => {
  const [counterInput, setCounterInput] = useState<string>('');
  const [counterError, setCounterError] = useState<string | null>(null);
  const [nowTick, setNowTick] = useState<number>(() => Date.now());

  useEffect(() => {
    if (!negotiation) return;
    setCounterInput(String(negotiation.currentOffer));
    setCounterError(null);
    setNowTick(Date.now());
    const interval = setInterval(() => {
      setNowTick(Date.now());
    }, 250);
    return () => clearInterval(interval);
  }, [negotiation]);

  // 1. Trạng thái WAITING_BUYOUT_OFFER — chỉ người mua mới thấy modal quyết định; người khác thấy banner gọn
  if (buyoutOffer && !negotiation) {
    const isBuyer = !isSpectator && buyoutOffer.buyerId === currentPlayerId;
    if (!isBuyer) {
      return (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[140] pointer-events-none max-w-[calc(100vw-24px)]">
          <div className="bg-panel-tactile rounded-xl px-3.5 py-2 flex items-center gap-2 text-xs font-semibold text-slate-800">
            <Handshake className="w-4 h-4 text-emerald-700 shrink-0" />
            <span className="truncate">
              Đang cân nhắc đề nghị mua lại{' '}
              <strong className="text-slate-950">{buyoutOffer.tileName}</strong>{' '}
              (${buyoutOffer.basePrice.toLocaleString()})
            </span>
          </div>
        </div>
      );
    }

    const balanceAfter = buyoutOffer.buyerBalance - buyoutOffer.basePrice;

    return (
      <div className="fixed inset-0 z-[150] bg-slate-950/55 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4">
        <div className="bg-modal-tactile rounded-2xl max-w-sm w-full max-h-[calc(100dvh-16px)] flex flex-col overflow-hidden text-slate-900">
          <div className="px-5 pt-4 pb-3 border-b border-[#e8e3d9] flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <Handshake className="w-5 h-5 text-emerald-700 shrink-0" />
              <h3 className="font-display font-bold text-base sm:text-lg text-slate-900 truncate">
                Mua lại đất đối thủ
              </h3>
            </div>
            <button
              type="button"
              onClick={onSkipBuyout}
              title="Bỏ qua và đóng lượt"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-[#efeae0] transition-colors cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-4 sm:p-5 space-y-3.5 overflow-y-auto custom-scrollbar flex-1 min-h-0">
            <div className="bg-inset-well rounded-xl p-3.5 space-y-1.5">
              <div className="flex items-center gap-1.5 text-slate-900 font-display font-black text-lg">
                <Building2 className="w-4 h-4 text-emerald-700 shrink-0" />
                <span className="truncate">{buyoutOffer.tileName}</span>
              </div>
              <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
                <span>Chủ hiện tại: {buyoutOffer.sellerUsername}</span>
                <span className="inline-flex items-center gap-1 text-slate-700">
                  <Home className="w-3.5 h-3.5 text-emerald-700" />
                  {buyoutOffer.houses > 0
                    ? `${buyoutOffer.houses} nhà`
                    : 'Chưa xây nhà'}
                </span>
              </div>
            </div>

            <div className="bg-[#f4f1ea] rounded-xl p-3.5 flex items-center justify-between gap-2">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Giá mua lại mặc định
                </div>
                <div className="font-display font-black text-2xl text-emerald-700 tabular-nums">
                  ${buyoutOffer.basePrice.toLocaleString()}
                </div>
              </div>
              <div className="text-right text-xs font-semibold text-slate-600">
                <div>Số dư còn lại</div>
                <div className="font-display font-bold text-sm text-slate-900 tabular-nums">
                  ${balanceAfter.toLocaleString()}
                </div>
              </div>
            </div>

            <p className="text-xs font-medium text-slate-500 leading-relaxed">
              Nếu đối thủ chưa đồng ý mức giá này, hai bên có thể trả giá qua lại tối đa 5 vòng.
            </p>

            <div className="flex gap-2.5 pt-1">
              <button
                type="button"
                onClick={onSkipBuyout}
                className="btn-3d-base btn-3d-slate flex-1 py-3 text-xs sm:text-sm"
              >
                Bỏ qua
              </button>
              <button
                type="button"
                onClick={onInitiateBuyout}
                className="btn-3d-base btn-3d-emerald flex-1 py-3 text-xs sm:text-sm gap-1.5"
              >
                <Handshake className="w-4 h-4 shrink-0" />
                <span>Mua lại (${buyoutOffer.basePrice.toLocaleString()})</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 2. Trạng thái NEGOTIATING_BUYOUT
  if (!negotiation) return null;

  const remainingSec = Math.max(
    0,
    Math.ceil((negotiation.expiresAt - nowTick) / 1000),
  );
  const isResponder =
    !isSpectator && negotiation.responderId === currentPlayerId;
  const isProposer =
    !isSpectator && negotiation.proposerId === currentPlayerId;
  const isBuyerCountering = currentPlayerId === negotiation.buyerId;
  const canCounter = negotiation.round < negotiation.maxRounds;

  // Khán giả / người chơi khác trong phòng: banner nhỏ gọn không che bàn cờ
  if (!isResponder && !isProposer) {
    return (
      <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[140] pointer-events-none max-w-[calc(100vw-24px)]">
        <div className="bg-panel-tactile rounded-xl px-3.5 py-2 flex items-center gap-2 text-xs font-semibold text-slate-800">
          <Handshake className="w-4 h-4 text-amber-700 shrink-0" />
          <span className="truncate">
            <strong className="text-slate-950">{negotiation.buyerUsername}</strong>{' '}
            &amp;{' '}
            <strong className="text-slate-950">{negotiation.sellerUsername}</strong>{' '}
            đang thương lượng{' '}
            <strong className="text-emerald-800">{negotiation.tileName}</strong> ·{' '}
            <span className="font-display font-bold">
              ${negotiation.currentOffer.toLocaleString()}
            </span>{' '}
            · Vòng {negotiation.round}/{negotiation.maxRounds} · {remainingSec}s
          </span>
        </div>
      </div>
    );
  }

  const proposerName =
    negotiation.proposerId === negotiation.buyerId
      ? negotiation.buyerUsername
      : negotiation.sellerUsername;
  const responderName =
    negotiation.responderId === negotiation.buyerId
      ? negotiation.buyerUsername
      : negotiation.sellerUsername;

  const handleSubmitCounter = () => {
    const parsed = Number.parseInt(counterInput, 10);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setCounterError('Vui lòng nhập mức giá nguyên dương');
      return;
    }
    if (isBuyerCountering && parsed > negotiation.buyerBalance) {
      setCounterError(
        `Không được vượt quá số dư của bạn ($${negotiation.buyerBalance.toLocaleString()})`,
      );
      return;
    }
    setCounterError(null);
    onRespondBuyout('COUNTER', parsed);
  };

  return (
    <div className="fixed inset-0 z-[150] bg-slate-950/55 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4">
      <div className="bg-modal-tactile rounded-2xl max-w-sm w-full max-h-[calc(100dvh-16px)] flex flex-col overflow-hidden text-slate-900">
        {/* Header phẳng */}
        <div className="px-5 pt-4 pb-3 border-b border-[#e8e3d9] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Handshake className="w-5 h-5 text-amber-700 shrink-0" />
            <h3 className="font-display font-bold text-base sm:text-lg text-slate-900 truncate">
              Thương lượng mua đất
            </h3>
          </div>
          <span
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-display font-bold tabular-nums shrink-0 ${
              remainingSec <= 5
                ? 'bg-red-100 text-red-700'
                : 'bg-[#f4f1ea] text-slate-700'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            {remainingSec}s
          </span>
        </div>

        <div className="p-4 sm:p-5 space-y-3.5 overflow-y-auto custom-scrollbar flex-1 min-h-0">
          {/* Thông tin ô đất */}
          <div className="bg-inset-well rounded-xl p-3 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="font-display font-black text-base text-slate-900 truncate">
                {negotiation.tileName}
              </div>
              <div className="text-xs font-semibold text-slate-600 flex items-center gap-1.5 mt-0.5">
                <Home className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                <span>
                  {negotiation.houses > 0
                    ? `${negotiation.houses} nhà`
                    : 'Chưa xây nhà'}
                </span>
                <span>·</span>
                <span>
                  Vòng {negotiation.round}/{negotiation.maxRounds}
                </span>
              </div>
            </div>
            <div className="text-right shrink-0">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Mức giá hiện tại
              </div>
              <div className="font-display font-black text-2xl text-emerald-700 tabular-nums">
                ${negotiation.currentOffer.toLocaleString()}
              </div>
            </div>
          </div>

          {isProposer ? (
            /* Bên vừa ra giá: chờ đối phương phản hồi */
            <div className="bg-[#f4f1ea] rounded-xl p-4 text-center space-y-1.5">
              <div className="text-sm font-bold text-slate-800">
                Đang chờ <span className="text-amber-800">{responderName}</span>{' '}
                phản hồi...
              </div>
              <p className="text-xs font-medium text-slate-500">
                Bạn đã đề nghị mức giá{' '}
                <strong className="text-slate-800">
                  ${negotiation.currentOffer.toLocaleString()}
                </strong>
                . Thương lượng sẽ tự hủy nếu hết {remainingSec} giây.
              </p>
            </div>
          ) : (
            /* Bên cần phản hồi: Đồng ý / Từ chối / Trả giá */
            <>
              <div className="text-xs font-semibold text-slate-600 text-center">
                <strong className="text-slate-900">{proposerName}</strong> đề
                nghị giao dịch với giá{' '}
                <strong className="text-emerald-700">
                  ${negotiation.currentOffer.toLocaleString()}
                </strong>
                .
              </div>

              {canCounter && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-bold text-slate-500">
                    <span>Đề xuất mức giá khác</span>
                    {isBuyerCountering && (
                      <span>
                        Tối đa: ${negotiation.buyerBalance.toLocaleString()}
                      </span>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 font-display font-bold text-slate-500">
                        $
                      </span>
                      <input
                        type="number"
                        min={1}
                        max={
                          isBuyerCountering
                            ? negotiation.buyerBalance
                            : undefined
                        }
                        value={counterInput}
                        onChange={(e) => {
                          const raw = e.target.value;
                          if (isBuyerCountering && raw !== '') {
                            const num = Number.parseInt(raw, 10);
                            if (
                              Number.isFinite(num) &&
                              num > negotiation.buyerBalance
                            ) {
                              setCounterInput(String(negotiation.buyerBalance));
                              return;
                            }
                          }
                          setCounterInput(raw);
                          setCounterError(null);
                        }}
                        className="bg-input-tactile w-full rounded-xl pl-7 pr-3 py-2 text-sm font-display font-bold text-slate-900 focus:outline-none"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleSubmitCounter}
                      className="btn-3d-base btn-3d-gold px-3.5 py-2 text-xs gap-1 shrink-0"
                    >
                      <Repeat className="w-3.5 h-3.5" />
                      Trả giá
                    </button>
                  </div>
                  {counterError && (
                    <div className="text-[11px] font-bold text-red-600">
                      {counterError}
                    </div>
                  )}
                </div>
              )}

              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => onRespondBuyout('REJECT')}
                  className="btn-3d-base btn-3d-ruby flex-1 py-2.5 text-xs sm:text-sm gap-1"
                >
                  <X className="w-4 h-4" />
                  Từ chối
                </button>
                <button
                  type="button"
                  disabled={
                    currentPlayerId === negotiation.buyerId &&
                    negotiation.buyerBalance < negotiation.currentOffer
                  }
                  onClick={() => onRespondBuyout('ACCEPT')}
                  className="btn-3d-base btn-3d-emerald flex-1 py-2.5 text-xs sm:text-sm gap-1"
                >
                  <Check className="w-4 h-4" />
                  Đồng ý
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
