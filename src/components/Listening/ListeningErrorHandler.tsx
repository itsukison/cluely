import React from 'react';
import { AlertCircle, Mic, MicOff, Settings, RefreshCw } from 'lucide-react';

interface ListeningErrorHandlerProps {
  error?: string;
  hasPermission: boolean;
  onRetry?: () => void;
  onRequestPermission?: () => void;
  className?: string;
}

const ListeningErrorHandler: React.FC<ListeningErrorHandlerProps> = ({
  error,
  hasPermission,
  onRetry,
  onRequestPermission,
  className = ''
}) => {
  if (!error && hasPermission) {
    return null;
  }

  const getErrorType = (): 'permission' | 'device' | 'network' | 'unknown' => {
    if (!hasPermission || (error && error.includes('permission'))) {
      return 'permission';
    }
    if (error && (error.includes('device') || error.includes('audio'))) {
      return 'device';
    }
    if (error && (error.includes('network') || error.includes('API'))) {
      return 'network';
    }
    return 'unknown';
  };

  const errorType = getErrorType();

  const getErrorContent = () => {
    switch (errorType) {
      case 'permission':
        return {
          icon: <MicOff className="w-5 h-5 text-red-400" />,
          title: 'マイクアクセスが必要です',
          message: 'リスニング機能を使用するには、マイクへのアクセス許可が必要です。',
          action: onRequestPermission && (
            <button
              onClick={onRequestPermission}
              className="bg-blue-600 hover:bg-blue-700 text-white px-3 py-2 rounded text-xs font-medium transition-colors morphism-button"
            >
              <Mic className="w-3 h-3 mr-1 inline" />
              許可を求める
            </button>
          ),
          instructions: [
            'ブラウザの設定でマイクアクセスを許可してください',
            'ページを再読み込みして再試行してください'
          ]
        };

      case 'device':
        return {
          icon: <AlertCircle className="w-5 h-5 text-orange-400" />,
          title: 'オーディオデバイスエラー',
          message: 'マイクデバイスにアクセスできません。',
          action: onRetry && (
            <button
              onClick={onRetry}
              className="bg-orange-600 hover:bg-orange-700 text-white px-3 py-2 rounded text-xs font-medium transition-colors morphism-button"
            >
              <RefreshCw className="w-3 h-3 mr-1 inline" />
              再試行
            </button>
          ),
          instructions: [
            'マイクが正しく接続されているか確認してください',
            '他のアプリケーションがマイクを使用していないか確認してください',
            'デバイスの音声設定を確認してください'
          ]
        };

      case 'network':
        return {
          icon: <AlertCircle className="w-5 h-5 text-yellow-400" />,
          title: 'ネットワークエラー',
          message: '音声処理サービスに接続できません。',
          action: onRetry && (
            <button
              onClick={onRetry}
              className="bg-yellow-600 hover:bg-yellow-700 text-white px-3 py-2 rounded text-xs font-medium transition-colors morphism-button"
            >
              <RefreshCw className="w-3 h-3 mr-1 inline" />
              再試行
            </button>
          ),
          instructions: [
            'インターネット接続を確認してください',
            'しばらく待ってから再試行してください'
          ]
        };

      default:
        return {
          icon: <AlertCircle className="w-5 h-5 text-red-400" />,
          title: 'リスニングエラー',
          message: error || '不明なエラーが発生しました。',
          action: onRetry && (
            <button
              onClick={onRetry}
              className="bg-red-600 hover:bg-red-700 text-white px-3 py-2 rounded text-xs font-medium transition-colors morphism-button"
            >
              <RefreshCw className="w-3 h-3 mr-1 inline" />
              再試行
            </button>
          ),
          instructions: [
            'ページを再読み込みして再試行してください',
            '問題が続く場合はサポートにお問い合わせください'
          ]
        };
    }
  };

  const content = getErrorContent();

  return (
    <div className={`mt-2 w-full max-w-md liquid-glass chat-container p-4 text-white/90 text-xs relative bg-red-500/10 border border-red-500/20 ${className}`}>
      {/* Error Icon and Title */}
      <div className="mb-2 text-sm font-medium text-red-400 flex items-center gap-2">
        {content.icon}
        <span>{content.title}</span>
      </div>

      {/* Error Message */}
      <div className="mb-3 text-white/80">
        {content.message}
      </div>

      {/* Instructions */}
      {content.instructions && (
        <div className="mb-3">
          <div className="text-white/60 mb-1">解決方法:</div>
          <ul className="text-white/50 text-[10px] space-y-1">
            {content.instructions.map((instruction, index) => (
              <li key={index} className="flex items-start gap-1">
                <span className="text-white/30">•</span>
                <span>{instruction}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Action Button */}
      {content.action && (
        <div className="flex justify-end">
          {content.action}
        </div>
      )}

      {/* Browser Settings Help */}
      {errorType === 'permission' && (
        <div className="mt-3 pt-3 border-t border-white/10">
          <div className="text-[10px] text-white/40 flex items-center gap-1">
            <Settings className="w-3 h-3" />
            <span>ブラウザの設定 → プライバシーとセキュリティ → サイトの設定 → マイク</span>
          </div>
        </div>
      )}
    </div>
  );
};

export default ListeningErrorHandler;