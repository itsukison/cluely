import React from 'react';
import { Ear, Loader2, Mic, AlertCircle, CheckCircle } from 'lucide-react';
import { ListeningState } from '../../types/listening';

interface ListeningStatusIndicatorProps {
  listeningState: ListeningState;
  questionsCount: number;
  className?: string;
}

const ListeningStatusIndicator: React.FC<ListeningStatusIndicatorProps> = ({
  listeningState,
  questionsCount,
  className = ''
}) => {
  if (!listeningState.isActive && !listeningState.isProcessing) {
    return null;
  }

  const getStatusContent = () => {
    if (listeningState.error) {
      return {
        icon: <AlertCircle className="w-3 h-3 text-red-400" />,
        text: 'エラー',
        subtext: listeningState.error,
        bgColor: 'bg-red-500/10 border-red-500/20'
      };
    }

    if (listeningState.isProcessing) {
      return {
        icon: <Loader2 className="w-3 h-3 text-blue-400 animate-spin" />,
        text: '開始中...',
        subtext: 'マイクアクセスを確認中',
        bgColor: 'bg-blue-500/10 border-blue-500/20'
      };
    }

    if (listeningState.isActive) {
      return {
        icon: <Ear className="w-3 h-3 text-emerald-400" />,
        text: 'リスニング中',
        subtext: questionsCount > 0 ? `${questionsCount}個の質問を検出` : '音声を監視中...',
        bgColor: 'bg-emerald-500/10 border-emerald-500/20'
      };
    }

    return null;
  };

  const content = getStatusContent();
  if (!content) return null;

  return (
    <div className={`mt-2 w-full max-w-md liquid-glass chat-container p-3 text-white/90 text-xs relative ${content.bgColor} ${className}`}>
      <div className="flex items-center gap-2">
        {content.icon}
        <div className="flex-1">
          <div className="font-medium text-white/90">{content.text}</div>
          <div className="text-white/60 text-[10px] mt-0.5">{content.subtext}</div>
        </div>
        
        {listeningState.isActive && (
          <div className="flex items-center gap-1">
            <div className="w-2 h-2 bg-emerald-400 rounded-full animate-pulse"></div>
            <div className="w-1.5 h-1.5 bg-emerald-400/60 rounded-full animate-pulse animation-delay-200"></div>
            <div className="w-1 h-1 bg-emerald-400/40 rounded-full animate-pulse animation-delay-400"></div>
          </div>
        )}
      </div>

      {/* Session info */}
      {listeningState.isActive && listeningState.startTime && (
        <div className="mt-2 pt-2 border-t border-white/10">
          <div className="text-[10px] text-white/40">
            開始時刻: {new Date(listeningState.startTime).toLocaleTimeString('ja-JP')}
          </div>
        </div>
      )}
    </div>
  );
};

export default ListeningStatusIndicator;