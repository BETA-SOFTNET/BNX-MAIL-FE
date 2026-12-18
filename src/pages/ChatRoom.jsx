import React, { useEffect, useLayoutEffect, useState, useRef, useCallback, useMemo } from "react";
import { useParams, useNavigate, useLocation } from "react-router-dom";
import {
  MdArrowBack,
  MdSend,
  MdMoreVert,
  MdAttachFile,
  MdInfoOutline,
  MdChat,
  MdEmail,
  MdPeople,
  MdPersonAdd,
  MdAssignment,
  MdClose,
  MdCheck,
  MdKeyboardArrowRight,
  MdKeyboardArrowLeft,
  MdImage,
  MdEdit,
  MdPictureAsPdf,
  MdDescription,
  MdInsertDriveFile,
  MdVisibility,
  MdFileDownload,
  MdAccessTime,
  MdDelete,
  MdPrint,
  MdStarBorder,
  MdStar,
  MdInsertEmoticon,
  MdRefresh,
  MdAdminPanelSettings,
  MdPersonOutline,
  MdDeleteOutline
} from "react-icons/md";
import { chatAPI, mailAPI, templateAPI } from "../services/api";
import MessageUndoToast from "../components/MessageUndoToast";
import chatCache from "../services/chatCache";
import {
  parseChatMessageDate,
  isGroupMessageFromUser,
  normalizeGroupComment,
  sortGroupMessagesChronologically,
  mergeGroupMessages,
  isBroadcastSocketEvent,
  parseBroadcastAttachments,
  mergeGroupBroadcasts,
} from "../utils/chatMessageSync";
import { useAuth } from "../context/AuthContext";
import { useSocket } from "../context/SocketContext";
import { useTheme } from "../context/ThemeContext";
import toast from "react-hot-toast";
import { DEFAULT_TEMPLATES } from "./Templates";


const POPULAR_EMOJIS = [
  "😀", "😃", "😄", "😁", "😆", "😅", "😂", "🤣", "😊", "😇", "🙂", "🙃", "😉", "😌", "😍", "🥰", "😘", "😗", "😙", "😚",
  "😋", "😛", "😝", "😜", "🤪", "🤨", "🧐", "🤓", "😎", "🥸", "🥳", "😏", "😒", "😞", "😔", "😟", "😕", "🙁", "☹️", "😣",
  "👍", "👎", "👌", "✌️", "🤞", "🤟", "🤘", "🤙", "👈", "👉", "👆", "🖕", "👇", "☝️", "✊", "👊", "🤛", "🤜", "👏", "🙌",
  "👐", "🤲", "🤝", "🙏", "✍️", "💅", "🤳", "💪", "🦾", "🦿", "🦵", "🦶", "👂", "🦻", "👃", "🧠", "🫀", "🫁", "🦷", "👀",
  "❤️", "🩷", "🧡", "💛", "💚", "💙", "🩵", "💜", "🖤", "🩶", "🤍", "🤎", "💔", "❤️‍🔥", "❤️‍🩹", "❣️", "💕", "💞", "💓", "💗",
  "🎉", "✨", "🔥", "💡", "🌟", "🎈", "🎁", "💬", "✉️", "📅", "💻", "📱", "⌚", "📷", "🎨", "🎵", "✈️", "🚗", "🏠", "💼"
];

const getFileMeta = (fileName = "", fileType = "") => {
  const ext = (fileName || "").split('.').pop().toLowerCase();
  const isImage = (fileType && fileType.startsWith('image/')) || ['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg', 'bmp', 'ico'].includes(ext);
  
  if (isImage) {
    return {
      isImage: true,
      extLabel: ext.toUpperCase() || 'IMG',
      color: 'text-blue-500',
      bg: 'bg-blue-100 dark:bg-blue-900/30'
    };
  }
  if (ext === 'pdf' || fileType === 'application/pdf') {
    return {
      isImage: false,
      icon: MdPictureAsPdf,
      extLabel: 'PDF',
      color: 'text-red-500 dark:text-red-400',
      bg: 'bg-red-100 dark:bg-red-900/30'
    };
  }
  if (['doc', 'docx'].includes(ext) || (fileType && (fileType.includes('word') || fileType.includes('officedocument.wordprocessingml')))) {
    return {
      isImage: false,
      icon: MdDescription,
      extLabel: ext.toUpperCase() || 'DOC',
      color: 'text-blue-600 dark:text-blue-400',
      bg: 'bg-blue-100 dark:bg-blue-900/30'
    };
  }
  if (['xls', 'xlsx', 'csv'].includes(ext) || (fileType && (fileType.includes('excel') || fileType.includes('spreadsheetml') || fileType.includes('csv')))) {
    return {
      isImage: false,
      icon: MdDescription,
      extLabel: ext.toUpperCase() || 'XLS',
      color: 'text-emerald-600 dark:text-emerald-400',
      bg: 'bg-emerald-100 dark:bg-emerald-900/30'
    };
  }
  if (['ppt', 'pptx'].includes(ext) || (fileType && (fileType.includes('presentation') || fileType.includes('powerpoint')))) {
    return {
      isImage: false,
      icon: MdDescription,
      extLabel: ext.toUpperCase() || 'PPT',
      color: 'text-amber-600 dark:text-amber-400',
      bg: 'bg-amber-100 dark:bg-amber-900/30'
    };
  }
  if (['txt', 'rtf', 'md'].includes(ext) || (fileType && fileType.startsWith('text/'))) {
    return {
      isImage: false,
      icon: MdDescription,
      extLabel: ext.toUpperCase() || 'TXT',
      color: 'text-slate-600 dark:text-slate-400',
      bg: 'bg-slate-100 dark:bg-slate-800'
    };
  }
  return {
    isImage: false,
    icon: MdInsertDriveFile,
    extLabel: ext ? ext.toUpperCase() : 'FILE',
    color: 'text-indigo-600 dark:text-indigo-400',
    bg: 'bg-indigo-100 dark:bg-indigo-900/30'
  };
};

const formatFileSize = (bytes) => {
  if (!bytes || bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
};

const readFileAsDataUrl = (file) => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => resolve(e.target.result);
    reader.onerror = (e) => reject(e);
    reader.readAsDataURL(file);
  });
};

const compressImageFile = (file, maxWidth = 1600, maxHeight = 1600, quality = 0.85) => {
  return new Promise((resolve) => {
    if (file.size <= 250 * 1024) {
      const reader = new FileReader();
      reader.onload = (e) => resolve(e.target.result);
      reader.onerror = () => resolve('');
      reader.readAsDataURL(file);
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        let width = img.width;
        let height = img.height;

        if (width > maxWidth || height > maxHeight) {
          if (width > height) {
            height = Math.round((height * maxWidth) / width);
            width = maxWidth;
          } else {
            width = Math.round((width * maxHeight) / height);
            maxHeight = height;
          }
        }

        try {
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, width, height);

          const outputType = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
          const dataUrl = canvas.toDataURL(outputType, quality);
          resolve(dataUrl);
        } catch (canvasErr) {
          resolve(e.target.result);
        }
      };
      img.onerror = () => resolve(e.target.result);
      img.src = e.target.result;
    };
    reader.onerror = () => resolve('');
    reader.readAsDataURL(file);
  });
};

// Module-level cache for fast attachment parsing
const attachmentCache = new Map(); // cacheKey -> parsedAttachments

const getNormalizedAttachments = (msg) => {
  if (!msg) return [];
  if (msg.parsedAttachments && Array.isArray(msg.parsedAttachments)) {
    return msg.parsedAttachments;
  }

  const cacheKey = msg.id 
    ? `msg_${msg.id}` 
    : (typeof msg.attachmentsJson === 'string' && msg.attachmentsJson ? `json_${msg.attachmentsJson}` : null);

  if (cacheKey && attachmentCache.has(cacheKey)) {
    return attachmentCache.get(cacheKey);
  }
  
  let rawList = [];
  
  if (msg.attachmentsJson) {
    if (typeof msg.attachmentsJson === 'string' && msg.attachmentsJson.trim()) {
      try {
        const parsed = JSON.parse(msg.attachmentsJson);
        if (Array.isArray(parsed)) {
          rawList = parsed;
        } else if (parsed && typeof parsed === 'object') {
          rawList = [parsed];
        }
      } catch (e) {
        rawList = [];
      }
    } else if (Array.isArray(msg.attachmentsJson)) {
      rawList = msg.attachmentsJson;
    }
  } else if (Array.isArray(msg.attachments) && msg.attachments.length > 0) {
    rawList = msg.attachments;
  } else if (msg.attachments && typeof msg.attachments === 'string') {
    try {
      const parsed = JSON.parse(msg.attachments);
      if (Array.isArray(parsed)) {
        rawList = parsed;
      } else if (parsed && typeof parsed === 'object') {
        rawList = [parsed];
      }
    } catch (e) {
      // not JSON string
    }
  } else if (msg.attachment) {
    if (Array.isArray(msg.attachment)) rawList = msg.attachment;
    else if (typeof msg.attachment === 'string') {
      try {
        const parsed = JSON.parse(msg.attachment);
        rawList = Array.isArray(parsed) ? parsed : [parsed];
      } catch (e) {
        rawList = [{ url: msg.attachment, fileUrl: msg.attachment }];
      }
    } else if (typeof msg.attachment === 'object') {
      rawList = [msg.attachment];
    }
  } else if (msg.fileUrl || msg.file_url) {
    rawList = [{
      fileUrl: msg.fileUrl || msg.file_url,
      fileName: msg.fileName || msg.file_name || 'attachment',
      fileType: msg.fileType || msg.file_type || '',
      fileSize: msg.fileSize || msg.file_size || 0
    }];
  }

  const result = rawList.map(att => {
    if (!att) return null;
    if (typeof att === 'string') {
      const fileName = att.split('/').pop()?.split('?')[0] || 'attachment';
      return {
        fileName,
        name: fileName,
        fileUrl: att,
        url: att,
        content: att,
        fileType: '',
        type: '',
        fileSize: 0,
        size: 0
      };
    }
    
    const fileName = att.fileName || att.name || att.filename || att.originalName || att.title || 'Attachment';
    const fileUrl = att.fileUrl || att.url || att.content || att.downloadUrl || att.path || '';
    const fileType = att.fileType || att.type || att.contentType || att.mimeType || '';
    const fileSize = att.fileSize || att.size || 0;

    return {
      fileName,
      name: fileName,
      fileUrl,
      url: fileUrl,
      content: fileUrl,
      fileType,
      type: fileType,
      fileSize,
      size: fileSize
    };
  }).filter(Boolean);

  if (cacheKey) {
    attachmentCache.set(cacheKey, result);
  }

  return result;
};

const CommentAttachmentItem = React.memo(({ att, isMe, onOpenImage, handleDownload, handleView }) => {
  const [imageError, setImageError] = useState(false);
  
  const fileName = att.name || att.fileName || 'Attachment';
  const fileUrl = att.url || att.fileUrl || att.content || '';
  const fileType = att.type || att.fileType || '';
  const fileSize = att.size || att.fileSize || 0;
  
  const meta = getFileMeta(fileName, fileType);

  // If URL is missing, or image failed to load, show safe fallback
  if (!fileUrl || (meta.isImage && imageError)) {
    return (
      <div className={`flex items-center gap-2.5 p-2.5 rounded-xl border border-black/10 dark:border-white/10 shadow-sm max-w-xs transition-all ${
        isMe ? 'bg-white/15 text-white' : 'bg-black/5 dark:bg-white/5 text-gray-800 dark:text-gray-200'
      }`}>
        <div className="p-2 rounded-lg bg-black/10 dark:bg-white/10 text-inherit shrink-0">
          <MdAttachFile size={20} className="rotate-45" />
        </div>
        <div className="flex flex-col min-w-0">
          <span className="text-xs font-semibold truncate" title={fileName}>
            {fileName}
          </span>
          <span className="text-[10px] opacity-70">
            Attachment unavailable
          </span>
        </div>
      </div>
    );
  }

  if (meta.isImage) {
    return (
      <div className="flex flex-col rounded-xl overflow-hidden border border-black/10 dark:border-white/10 shadow-sm bg-black/5 dark:bg-white/5 max-w-xs sm:max-w-sm">
        <div 
          className="cursor-pointer overflow-hidden bg-black/5 dark:bg-black/20 max-h-60 flex items-center justify-center group"
          onClick={() => onOpenImage && onOpenImage({ ...att, fileName, name: fileName, fileUrl, content: fileUrl })}
        >
          <img 
            src={fileUrl} 
            alt={fileName} 
            onError={() => setImageError(true)}
            className="max-h-60 w-auto max-w-full object-contain group-hover:scale-[1.02] transition-transform duration-200" 
          />
        </div>
        <div className="px-3 py-1.5 flex items-center justify-between gap-2 bg-black/10 dark:bg-black/30 text-inherit text-xs">
          <span className="truncate font-medium text-[11px]" title={fileName}>{fileName}</span>
          <div className="flex items-center gap-1 shrink-0 printable-conversation-no-print">
            <button 
              type="button" 
              onClick={() => handleView && handleView({ ...att, fileName, name: fileName, fileUrl, content: fileUrl })}
              title="View full image" 
              className="p-1 rounded hover:bg-black/10 dark:hover:bg-white/10 transition-colors"
            >
              <MdVisibility size={14} />
            </button>
            <button 
              type="button" 
              onClick={() => handleDownload && handleDownload({ ...att, fileName, name: fileName, fileUrl, content: fileUrl })}
              title="Download image" 
              className="p-1 rounded hover:bg-black/10 dark:hover:bg-white/10 transition-colors"
            >
              <MdFileDownload size={14} />
            </button>
          </div>
        </div>
      </div>
    );
  }

  const IconComp = meta.icon;
  return (
    <div 
      className={`flex items-center gap-3 p-2.5 rounded-xl border border-black/10 dark:border-white/10 shadow-sm transition-all max-w-xs sm:max-w-sm ${
        isMe ? 'bg-white/15 hover:bg-white/20 text-white' : 'bg-black/5 dark:bg-white/5 hover:bg-black/10 dark:hover:bg-white/10 text-gray-800 dark:text-gray-200'
      }`}
    >
      <div className={`p-2 rounded-lg shrink-0 ${meta.bg} ${meta.color} print:bg-gray-100`}>
        <IconComp size={22} />
      </div>
      <div 
        className="flex flex-col min-w-0 flex-1 cursor-pointer" 
        onClick={() => handleView && handleView({ ...att, fileName, name: fileName, fileUrl, content: fileUrl })}
      >
        <span className="text-xs font-semibold truncate hover:underline" title={fileName}>
          {fileName}
        </span>
        <div className="flex items-center gap-1.5 text-[10px] opacity-70 mt-0.5">
          <span className="font-bold uppercase tracking-wider">{meta.extLabel}</span>
          {fileSize > 0 && (
            <>
              <span>•</span>
              <span>{formatFileSize(fileSize)}</span>
            </>
          )}
        </div>
      </div>
      <div className="flex items-center gap-1 shrink-0 printable-conversation-no-print">
        <button 
          type="button"
          onClick={() => handleView && handleView({ ...att, fileName, name: fileName, fileUrl, content: fileUrl })} 
          title={`View ${fileName}`} 
          className="p-1.5 rounded-full hover:bg-black/10 dark:hover:bg-white/10 transition-colors"
        >
          <MdVisibility size={16} />
        </button>
        <button 
          type="button"
          onClick={() => handleDownload && handleDownload({ ...att, fileName, name: fileName, fileUrl, content: fileUrl })} 
          title={`Download ${fileName}`} 
          className="p-1.5 rounded-full hover:bg-black/10 dark:hover:bg-white/10 transition-colors"
        >
          <MdFileDownload size={16} />
        </button>
      </div>
    </div>
  );
});

const parseMessageDate = parseChatMessageDate;

const formatMessageTime = (timestamp) => {
  const date = parseMessageDate(timestamp);
  if (!date) return '';

  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const month = months[date.getMonth()];
  const day = date.getDate();
  const rawHours = date.getHours();
  const hours12 = rawHours % 12 || 12;
  const minutes = String(date.getMinutes()).padStart(2, '0');
  const period = rawHours >= 12 ? 'PM' : 'AM';

  return `${month} ${day}, ${hours12}:${minutes} ${period}`;
};

export const formatBroadcastTimestamp = (timestamp, userTimeZone) => {
  const date = parseMessageDate(timestamp);
  if (!date || isNaN(date.getTime())) return '';

  const timeZone = userTimeZone || 'Asia/Kolkata';

  let formatted = date.toLocaleString('en-GB', {
    timeZone,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  })
    .replace(/[\u202f\u00a0]/g, ' ')
    .replace(/\b(am|pm)\b/i, (m) => m.toUpperCase());

  // Guarantee 2-digit hour with leading zero if single digit (e.g., ", 2:55 PM" -> ", 02:55 PM")
  formatted = formatted.replace(/(,\s*)(\d):(\d{2}\s+[AP]M)/, '$10$2:$3');

  return formatted;
};

const isMessageFromMe = isGroupMessageFromUser;

const getCommentSenderName = (msg, isMe, currentUser) => {
  if (!msg) return "";

  // 1. Explicit display name or sender name from message fields
  const explicitDisplayName =
    msg.senderName ||
    msg.senderDisplayName ||
    msg.displayName ||
    msg.sender_name ||
    msg.fullName ||
    msg.name ||
    msg.user?.displayName ||
    msg.user?.name ||
    msg.user?.fullName ||
    msg.senderInfo?.displayName ||
    msg.senderInfo?.name;

  if (explicitDisplayName && typeof explicitDisplayName === "string" && explicitDisplayName.trim()) {
    return explicitDisplayName.trim();
  }

  // 2. If it's the current logged in user, prefer current user's profile display name
  if (isMe && currentUser) {
    const currentFullName = [currentUser.firstName, currentUser.lastName].filter(Boolean).join(" ").trim();
    const currentUserName =
      currentUser.displayName ||
      currentUser.name ||
      currentUser.fullName ||
      currentFullName ||
      currentUser.username;

    if (currentUserName && typeof currentUserName === "string" && currentUserName.trim()) {
      return currentUserName.trim();
    }
  }

  // 3. Explicit username field from message
  const explicitUsername =
    msg.senderUsername ||
    msg.sender_username ||
    msg.username ||
    msg.userName ||
    msg.user?.username ||
    msg.user?.userName ||
    msg.senderInfo?.username;

  if (explicitUsername && typeof explicitUsername === "string" && explicitUsername.trim()) {
    const trimmed = explicitUsername.trim();
    if (!trimmed.includes(" ") && !/[A-Z]/.test(trimmed)) {
      return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
    }
    return trimmed;
  }

  // 4. Sender / senderEmail / from field
  const rawSender = msg.sender || msg.senderEmail || msg.sender_email || msg.from || "";
  if (rawSender && typeof rawSender === "string" && rawSender.trim()) {
    const trimmed = rawSender.trim();
    if (trimmed.includes("@")) {
      const local = trimmed.split("@")[0];
      if (local) {
        // If local part has dots/underscores (e.g. "dilli.prasath" -> "Dilli Prasath")
        if (/[._]/.test(local)) {
          return local
            .split(/[._]/)
            .filter(Boolean)
            .map(part => part.charAt(0).toUpperCase() + part.slice(1))
            .join(" ");
        }
        // Capitalize first letter if all lowercase (e.g. "rahul" -> "Rahul", "arun" -> "Arun")
        if (!/[A-Z]/.test(local)) {
          return local.charAt(0).toUpperCase() + local.slice(1);
        }
        return local;
      }
      return trimmed;
    }
    // If not email (e.g. "Rahul" or "rahul"), capitalize first letter if all lowercase
    if (!trimmed.includes(" ") && !/[A-Z]/.test(trimmed)) {
      return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
    }
    return trimmed;
  }

  // 5. Fallback to sender email if available
  if (msg.senderEmail && typeof msg.senderEmail === "string" && msg.senderEmail.trim()) {
    return msg.senderEmail.trim();
  }

  return isMe ? "You" : "Unknown";
};

const CommentMessageItem = React.memo(({
  msg,
  isMe,
  canDelete,
  onDelete,
  onRetry,
  senderName,
  theme,
  onOpenImage,
  handleDownload,
  handleView,
  formatTime
}) => {
  const atts = msg.parsedAttachments || getNormalizedAttachments(msg);
  const msgContent = msg.content !== undefined && msg.content !== null
    ? msg.content
    : (msg.message !== undefined && msg.message !== null ? msg.message : (msg.text || msg.body || ""));
  const hasText = Boolean(msgContent && (typeof msgContent === 'string' ? msgContent.trim() : String(msgContent)));
  if (!hasText && atts.length === 0) return null;

  return (
    <div className={`flex ${isMe ? 'justify-end' : 'justify-start'} animate-in fade-in slide-in-from-bottom-2 duration-300 comment-card printable-item print:mb-3`}>
      <div className={`max-w-[85%] sm:max-w-[75%] print:max-w-full flex flex-col ${isMe ? 'items-end' : 'items-start'} min-w-0`}>
        <span className={`text-[10px] font-bold mb-1 opacity-60 print:opacity-100 print:text-gray-700 print:text-[11px] ${isMe ? 'mr-2 text-right' : 'ml-2 text-left'}`} style={{ color: theme.subText }}>
          {senderName}
        </span>
        <div className={`flex flex-col w-fit max-w-full min-w-0 print:w-full ${isMe ? 'items-end' : 'items-start'}`}>
          <div className={`flex items-center gap-1.5 group/comment max-w-full min-w-0 ${isMe ? 'flex-row-reverse' : ''}`}>
            <div 
              className={`px-4 py-2.5 rounded-2xl shadow-sm relative min-w-0 max-w-full overflow-hidden print:rounded-xl print:border print:border-gray-300 print:bg-white print:text-black print:shadow-none ${
                isMe 
                  ? 'bg-primary text-white rounded-tr-sm' 
                  : 'bg-white dark:bg-gray-800 text-gray-800 dark:text-gray-200 border border-gray-100 dark:border-gray-700 rounded-tl-sm'
              }`}
            >
              {hasText ? (
                <p className={`text-[14px] leading-relaxed whitespace-pre-wrap break-words colab-comment-text print:text-black ${atts.length > 0 ? 'mb-2.5' : ''}`}>
                  {msgContent}
                </p>
              ) : null}
              
              {/* Attachments Rendering */}
              {atts.length > 0 && (
                <div className="mt-1 flex flex-col gap-2">
                  {atts.map((att, i) => (
                    <CommentAttachmentItem
                      key={i}
                      att={att}
                      isMe={isMe}
                      onOpenImage={onOpenImage}
                      handleDownload={handleDownload}
                      handleView={handleView}
                    />
                  ))}
                </div>
              )}
            </div>

            {/* Action buttons (Delete) for sender or admin */}
            {canDelete && (
              <div className="opacity-100 md:opacity-0 md:group-hover/comment:opacity-100 md:focus-within:opacity-100 casbox-action-icon transition-opacity flex items-center shrink-0 printable-conversation-no-print">
                <button
                  type="button"
                  onClick={() => onDelete && onDelete(msg)}
                  title="Delete message"
                  aria-label="Delete message"
                  className="p-1.5 min-w-[28px] min-h-[28px] sm:min-w-0 sm:min-h-0 flex items-center justify-center rounded-lg text-gray-400 hover:text-red-500 hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <MdDeleteOutline size={16} />
                </button>
              </div>
            )}
          </div>

          {/* Timestamp outside and below the bubble */}
          <div 
            className={`text-[9px] mt-1 opacity-60 font-medium select-none text-gray-500 dark:text-gray-400 print:opacity-100 print:text-gray-500 flex items-center gap-1 ${isMe ? 'self-end mr-2 text-right' : 'self-start ml-2 text-left'}`}
          >
            <span>{formatTime(msg.timestamp)}</span>
            {msg.isOptimistic && <span>• sending...</span>}
            {msg.sendFailed && (
              <>
                <span className="text-red-500 dark:text-red-400 font-semibold">• Failed to send</span>
                {onRetry && (
                  <button
                    type="button"
                    onClick={() => onRetry(msg)}
                    className="text-blue-600 dark:text-blue-400 hover:underline font-semibold cursor-pointer ml-0.5"
                  >
                    Retry
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}, (prev, next) => {
  return (
    prev.msg.id === next.msg.id &&
    prev.msg.content === next.msg.content &&
    prev.msg.message === next.msg.message &&
    prev.msg.isOptimistic === next.msg.isOptimistic &&
    prev.msg.sendFailed === next.msg.sendFailed &&
    prev.msg.timestamp === next.msg.timestamp &&
    prev.msg.attachmentsJson === next.msg.attachmentsJson &&
    prev.isMe === next.isMe &&
    prev.canDelete === next.canDelete &&
    prev.onDelete === next.onDelete &&
    prev.onRetry === next.onRetry &&
    prev.senderName === next.senderName &&
    prev.theme?.accent === next.theme?.accent &&
    prev.theme?.text === next.theme?.text &&
    prev.theme?.mode === next.theme?.mode
  );
});

const ChatRoom = () => {
  const { chatId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const { theme } = useTheme();
  const { isConnected, subscribeToChat, sendMessage } = useSocket();

  const processedMessageIdsRef = useRef(new Set());

  const [chat, setChat] = useState(() => {
    return location.state?.chat || chatCache.getChat(chatId) || null;
  });
  const [messages, setMessages] = useState(() => {
    const cached = chatCache.getMessages(chatId);
    if (cached && Array.isArray(cached)) {
      cached.forEach(m => {
        if (m && m.id) processedMessageIdsRef.current.add(String(m.id));
      });
      return cached;
    }
    return [];
  });
  const [newMessage, setNewMessage] = useState("");
  const newMessageRef = useRef(newMessage);
  useEffect(() => {
    newMessageRef.current = newMessage;
  }, [newMessage]);
  const [loadingComments, setLoadingComments] = useState(() => {
    const cached = chatCache.getMessages(chatId);
    return !(cached && Array.isArray(cached) && cached.length > 0);
  });
  const [commentsError, setCommentsError] = useState(null);
  const [isSendingComment, setIsSendingComment] = useState(false);
  const messagesEndRef = useRef(null);
  const messagesContainerRef = useRef(null);
  const hasInitialScrolledRef = useRef(false);
  const prevChatIdRef = useRef(chatId);
  const prevMessagesLengthRef = useRef(messages.length);
  const [isChatStarred, setIsChatStarred] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const moreMenuRef = useRef(null);
  const [hasNewMessagesBelow, setHasNewMessagesBelow] = useState(false);
  const [previewMedia, setPreviewMedia] = useState(null);

  useEffect(() => {
    processedMessageIdsRef.current.clear();
  }, [chatId]);

  useEffect(() => {
    if (chat) {
      setIsChatStarred(Boolean(chat.starred || chat.isStarred));
    } else {
      setIsChatStarred(false);
    }
  }, [chat]);

  const handleSnoozeChat = async (wakeUpDate) => {
    const targetId = chatId || chat?.uid || chat?.id;
    if (!targetId) return;
    const wakeUpAt = wakeUpDate || new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

    try {
      if (mailAPI.snooze) {
        await mailAPI.snooze(targetId, wakeUpAt, 'chat');
      }
      toast.success("Chat snoozed");
      if (chat?.type === 'DIRECT') {
        navigate("/chat");
      } else {
        navigate("/colab");
      }
    } catch (err) {
      console.error("Failed to snooze chat", err);
      toast.error("Failed to snooze chat");
    }
  };

  const handleDeleteChat = async () => {
    const targetId = chatId || chat?.uid || chat?.id;
    if (!targetId) return;

    try {
      if (mailAPI.trash) {
        await mailAPI.trash(targetId, 'chat');
      }
      toast.success("Chat deleted");
      if (chat?.type === 'DIRECT') {
        navigate("/chat");
      } else {
        navigate("/colab");
      }
    } catch (err) {
      console.error("Failed to delete chat", err);
      toast.error("Failed to delete chat");
    }
  };

  const handleToggleStarChat = async () => {
    const targetId = chatId || chat?.uid || chat?.id;
    if (!targetId) return;
    const newStarred = !isChatStarred;

    try {
      if (mailAPI.toggleStar) {
        await mailAPI.toggleStar(targetId, 'chat');
      }
      setIsChatStarred(newStarred);
      setChat(prev => prev ? { ...prev, starred: newStarred, isStarred: newStarred } : null);
    } catch (err) {
      console.error("Failed to toggle star chat", err);
      toast.error("Failed to update star");
    }
  };

  // 5-Second Undo Message Deletion state & handlers for Colab Chat
  const [activeColabUndoToast, setActiveColabUndoToast] = useState(null);
  const pendingColabDeletionsRef = useRef({});
  const fetchHistoryRef = useRef(null);

  const isChatAdmin = useMemo(() => {
    if (!chat || !user?.email) return false;
    const myEmail = user.email.toLowerCase().trim();
    const myUsername = (user.username || "").toLowerCase().trim();
    const admins = Array.isArray(chat.adminEmails) ? chat.adminEmails.map(e => (e || '').toLowerCase().trim()) : [];
    const creator = (chat.createdByUserEmail || chat.createdBy || '').toLowerCase().trim();
    return admins.includes(myEmail) || (myUsername && admins.includes(myUsername)) || creator === myEmail || (myUsername && creator === myUsername);
  }, [chat, user?.email, user?.username]);

  const commitColabDelete = useCallback(async (opId) => {
    const op = pendingColabDeletionsRef.current[opId];
    if (!op || op.committed) return;
    op.committed = true;
    if (op.timerId) clearTimeout(op.timerId);
    if (op.intervalId) clearInterval(op.intervalId);

    setActiveColabUndoToast(prev => (prev?.opId === opId ? null : prev));

    const msgId = op.msgId;
    delete pendingColabDeletionsRef.current[opId];

    if (msgId) {
      try {
        await chatAPI.deleteMessage(msgId);
        if (fetchHistoryRef.current) {
          fetchHistoryRef.current();
        }
      } catch (err) {
        console.error("Failed to delete colab message on backend", err);
      }
    }
  }, []);

  const handleUndoColabDelete = useCallback((opId) => {
    const op = pendingColabDeletionsRef.current[opId];
    if (!op || op.committed) return;
    if (op.timerId) clearTimeout(op.timerId);
    if (op.intervalId) clearInterval(op.intervalId);

    delete pendingColabDeletionsRef.current[opId];
    setActiveColabUndoToast(prev => (prev?.opId === opId ? null : prev));

    // Restore message to exact original position in messages
    setMessages(prev => {
      const targetId = String(op.msgId || '');
      if (prev.some(m => String(m.id || m.uid || '') === targetId)) return prev;
      const next = [...prev];
      const insertIdx = (typeof op.origIndex === 'number' && op.origIndex >= 0 && op.origIndex <= next.length)
        ? op.origIndex
        : next.length;
      next.splice(insertIdx, 0, op.msg);
      chatCache.setMessages(chatId, next);
      return next;
    });

    toast.success("Message restored");
  }, [chatId]);

  const handleDismissColabToast = useCallback((opId) => {
    setActiveColabUndoToast(prev => (prev?.opId === opId ? null : prev));
  }, []);

  const handleDeleteColabMessage = useCallback((msg) => {
    if (!msg) return;
    const msgId = msg.id !== undefined && msg.id !== null ? msg.id : msg.uid;
    const opId = `del_colab_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

    const origIndex = messages.findIndex(m => {
      if (msgId && (m.id === msgId || m.uid === msgId)) return true;
      return m.timestamp === msg.timestamp && (m.senderEmail === msg.senderEmail || m.sender === msg.sender);
    });

    // Immediately hide only the selected message from view
    setMessages(prev => {
      const next = prev.filter(m => {
        if (msgId && (m.id === msgId || m.uid === msgId)) return false;
        if (!msgId && m.timestamp === msg.timestamp && (m.senderEmail === msg.senderEmail || m.sender === msg.sender)) return false;
        return true;
      });
      chatCache.setMessages(chatId, next);
      return next;
    });

    let countdown = 5;
    const intervalId = setInterval(() => {
      countdown -= 1;
      if (countdown >= 1) {
        setActiveColabUndoToast(prev => (prev?.opId === opId ? { ...prev, countdown } : prev));
      }
    }, 1000);

    const timerId = setTimeout(() => {
      commitColabDelete(opId);
    }, 5000);

    pendingColabDeletionsRef.current[opId] = {
      opId,
      msg,
      msgId,
      origIndex,
      timerId,
      intervalId,
      countdown: 5,
      committed: false
    };

    setActiveColabUndoToast({
      opId,
      countdown: 5,
      label: "Message deleted"
    });
  }, [messages, chatId, commitColabDelete]);

  // Clean up pending colab deletions on unmount or chat switch
  useEffect(() => {
    return () => {
      const pendingMap = pendingColabDeletionsRef.current;
      Object.keys(pendingMap).forEach(opId => {
        commitColabDelete(opId);
      });
    };
  }, [chatId, commitColabDelete]);

  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const emojiPickerRef = useRef(null);
  const commentInputRef = useRef(null);
  const commentCursorRef = useRef({ start: null, end: null });

  const syncCommentCursorPosition = useCallback(() => {
    const input = commentInputRef.current;
    if (!input || typeof input.selectionStart !== 'number') return;
    commentCursorRef.current = {
      start: input.selectionStart,
      end: typeof input.selectionEnd === 'number' ? input.selectionEnd : input.selectionStart,
    };
  }, []);

  const handleCommentInputChange = useCallback((e) => {
    const val = e.target.value;
    if (typeof e.target.selectionStart === 'number') {
      commentCursorRef.current = {
        start: e.target.selectionStart,
        end: typeof e.target.selectionEnd === 'number' ? e.target.selectionEnd : e.target.selectionStart,
      };
    }
    newMessageRef.current = val;
    setNewMessage(val);
  }, []);

  const handleEmojiSelect = (emoji) => {
    if (!emoji) return;
    const currentText = typeof newMessageRef.current === 'string' ? newMessageRef.current : '';
    const input = commentInputRef.current;
    const trackedStart = commentCursorRef.current?.start;
    const trackedEnd = commentCursorRef.current?.end;
    const rawStart = typeof trackedStart === 'number'
      ? trackedStart
      : (typeof input?.selectionStart === 'number' ? input.selectionStart : currentText.length);
    const rawEnd = typeof trackedEnd === 'number'
      ? trackedEnd
      : (typeof input?.selectionEnd === 'number' ? input.selectionEnd : rawStart);

    const start = Math.max(0, Math.min(rawStart, currentText.length));
    const end = Math.max(start, Math.min(rawEnd, currentText.length));
    const nextText = `${currentText.slice(0, start)}${emoji}${currentText.slice(end)}`;
    const nextCursorPos = start + emoji.length;

    newMessageRef.current = nextText;
    commentCursorRef.current = { start: nextCursorPos, end: nextCursorPos };
    setNewMessage(nextText);

    requestAnimationFrame(() => {
      const el = commentInputRef.current;
      if (el) {
        el.focus({ preventScroll: true });
        try {
          el.setSelectionRange(nextCursorPos, nextCursorPos);
        } catch {
          // Ignore selection errors on unsupported input states
        }
      }
    });
  };

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (emojiPickerRef.current && !emojiPickerRef.current.contains(event.target)) {
        setShowEmojiPicker(false);
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setShowEmojiPicker(false);
      }
    };
    if (showEmojiPicker) {
      document.addEventListener("mousedown", handleClickOutside);
      document.addEventListener("keydown", handleKeyDown);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [showEmojiPicker]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(event.target)) {
        setShowMoreMenu(false);
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setShowMoreMenu(false);
      }
    };
    if (showMoreMenu) {
      document.addEventListener("mousedown", handleClickOutside);
      document.addEventListener("keydown", handleKeyDown);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [showMoreMenu]);

  // Layout States (Info Modal, Compose Modal, Collapsed Chat)
  const [showInfoModal, setShowInfoModal] = useState(false);
  const [showComposeModal, setShowComposeModal] = useState(false);
  const [isChatPaneOpen, setIsChatPaneOpen] = useState(true);
  const [broadcastSubject, setBroadcastSubject] = useState("");
  const [broadcastBody, setBroadcastBody] = useState("");
  const [isEditingName, setIsEditingName] = useState(false);
  const [editingName, setEditingName] = useState("");
  const [selectedAttachments, setSelectedAttachments] = useState([]);
  const fileInputRef = useRef(null);
  const [printTimestamp, setPrintTimestamp] = useState(() => new Date());

  useEffect(() => {
    const handleBeforePrint = () => setPrintTimestamp(new Date());
    window.addEventListener('beforeprint', handleBeforePrint);
    return () => window.removeEventListener('beforeprint', handleBeforePrint);
  }, []);

  // Group Members State
  const [membersList, setMembersList] = useState(() => {
    return chatCache.getMembers(chatId) || location.state?.chat?.memberEmails || [];
  });
  const [emailsInput, setEmailsInput] = useState("");
  const [addingMembers, setAddingMembers] = useState(false);

  // Broadcasts List State
  const [broadcasts, setBroadcasts] = useState(() => {
    return chatCache.getBroadcasts(chatId) || [];
  });
  const [loadingBroadcasts, setLoadingBroadcasts] = useState(() => {
    return !chatCache.hasBroadcasts(chatId);
  });

  // Broadcast Email Form State
  const [emailSubject, setEmailSubject] = useState("");
  const [emailBody, setEmailBody] = useState("");
  const emailBodyRef = useRef(null);
  const [sendingEmail, setSendingEmail] = useState(false);
  const [broadcastAttachments, setBroadcastAttachments] = useState([]);

  const handleAttachmentChange = (e) => {
    const files = Array.from(e.target.files);
    if (!files.length) return;

    files.forEach(file => {
      if (file.size > 5 * 1024 * 1024) {
        toast.error(`${file.name} exceeds 5MB limit`);
        return;
      }
      const reader = new FileReader();
      reader.onload = (event) => {
        setBroadcastAttachments(prev => [
          ...prev,
          {
            name: file.name,
            type: file.type,
            size: file.size,
            content: event.target.result
          }
        ]);
      };
      reader.readAsDataURL(file);
    });
  };

  const handleDownloadAttachment = useCallback((att) => {
    try {
      if (!att) return;
      const content = att.url || att.fileUrl || att.content;
      const name = att.name || att.fileName || "download";
      const type = att.type || att.fileType || 'application/octet-stream';
      if (!content) {
        toast.error("Attachment URL not available");
        return;
      }
      if (content.startsWith('data:')) {
        const base64Data = content.split(',')[1] || content;
        const byteCharacters = atob(base64Data);
        const byteNumbers = new Array(byteCharacters.length);
        for (let i = 0; i < byteCharacters.length; i++) {
          byteNumbers[i] = byteCharacters.charCodeAt(i);
        }
        const byteArray = new Uint8Array(byteNumbers);
        const blob = new Blob([byteArray], { type });
        const blobUrl = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = blobUrl;
        link.download = name;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
      } else {
        const link = document.createElement("a");
        link.href = content;
        link.download = name;
        link.target = "_blank";
        link.rel = "noreferrer";
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      }
    } catch (e) {
      console.error("Error downloading attachment:", e);
      toast.error("Failed to download attachment");
    }
  }, []);

  const handleViewAttachment = useCallback((att) => {
    try {
      if (!att) return;
      const content = att.url || att.fileUrl || att.content;
      const type = att.type || att.fileType || 'application/octet-stream';
      if (!content) {
        toast.error("Attachment URL not available");
        return;
      }
      if (content.startsWith('data:')) {
        const base64Data = content.split(',')[1] || content;
        const byteCharacters = atob(base64Data);
        const byteNumbers = new Array(byteCharacters.length);
        for (let i = 0; i < byteCharacters.length; i++) {
          byteNumbers[i] = byteCharacters.charCodeAt(i);
        }
        const byteArray = new Uint8Array(byteNumbers);
        const blob = new Blob([byteArray], { type });
        const blobUrl = URL.createObjectURL(blob);
        window.open(blobUrl, "_blank");
      } else {
        window.open(content, "_blank");
      }
    } catch (e) {
      console.error("Error viewing attachment:", e);
      if (att.fileUrl || att.url || att.content) {
        window.open(att.fileUrl || att.url || att.content, "_blank");
      }
    }
  }, []);

  const handleLeaveGroup = async () => {
    if (!window.confirm("Are you sure you want to leave this Colab?")) return;
    try {
      await chatAPI.leaveGroup(chatId);
      toast.success("You left the Colab");
      navigate("/colab");
    } catch (error) {
      toast.error("Failed to leave the group");
    }
  };

  const handleDeleteGroup = async () => {
    if (!window.confirm("Are you sure you want to permanently delete this Colab? This action cannot be undone.")) return;
    try {
      await chatAPI.deleteGroup(chatId);
      toast.success("Colab deleted successfully");
      navigate("/colab");
    } catch (error) {
      toast.error("Failed to delete the Colab");
    }
  };

  const [templates, setTemplates] = useState(() => 
    DEFAULT_TEMPLATES.map(t => ({
      ...t,
      name: t.title || t.name,
      isDefault: true
    }))
  );
  const [selectedTemplate, setSelectedTemplate] = useState("");

  const handleRenameGroup = async () => {
    if (!editingName.trim()) return;
    try {
      const res = await chatAPI.renameGroup(chatId, editingName);
      setChat(res.data);
      setIsEditingName(false);
      toast.success("Colab renamed successfully");
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to rename Colab");
    }
  };

  const isUserNearBottom = useCallback(() => {
    const container = messagesContainerRef.current || messagesEndRef.current?.parentElement;
    if (!container) return true;
    const threshold = 150;
    const distanceFromBottom = container.scrollHeight - container.scrollTop - container.clientHeight;
    return distanceFromBottom <= threshold;
  }, []);

  const scrollToBottom = useCallback((force = false) => {
    const container = messagesContainerRef.current;
    if (!container) return;
    if (force || isUserNearBottom()) {
      container.scrollTop = container.scrollHeight;
      setHasNewMessagesBelow(false);
      requestAnimationFrame(() => {
        if (messagesContainerRef.current) {
          messagesContainerRef.current.scrollTop = messagesContainerRef.current.scrollHeight;
        }
      });
    }
  }, [isUserNearBottom]);

  const handleMessagesScroll = useCallback(() => {
    if (isUserNearBottom()) {
      setHasNewMessagesBelow(false);
    }
  }, [isUserNearBottom]);

  // Synchronously position scroll at bottom before browser paint
  useLayoutEffect(() => {
    if (!chatId || messages.length === 0) return;

    const container = messagesContainerRef.current;
    if (!container) return;

    const isFirstScrollForChat = !hasInitialScrolledRef.current || prevChatIdRef.current !== chatId;

    if (isFirstScrollForChat) {
      hasInitialScrolledRef.current = true;
      prevChatIdRef.current = chatId;
      prevMessagesLengthRef.current = messages.length;

      // Scroll immediately before paint so oldest message is never visible
      container.scrollTop = container.scrollHeight;
      setHasNewMessagesBelow(false);

      // Verify on animation frame in case fonts or flex layout expand
      const rafId = requestAnimationFrame(() => {
        if (messagesContainerRef.current) {
          messagesContainerRef.current.scrollTop = messagesContainerRef.current.scrollHeight;
        }
      });
      return () => cancelAnimationFrame(rafId);
    } else {
      const hasNewMessage = messages.length > prevMessagesLengthRef.current;
      prevMessagesLengthRef.current = messages.length;

      if (hasNewMessage) {
        const lastMsg = messages[messages.length - 1];
        const isFromMe = isMessageFromMe(lastMsg, user);

        if (isFromMe || isUserNearBottom()) {
          container.scrollTop = container.scrollHeight;
          setHasNewMessagesBelow(false);
          const rafId = requestAnimationFrame(() => {
            if (messagesContainerRef.current) {
              messagesContainerRef.current.scrollTop = messagesContainerRef.current.scrollHeight;
            }
          });
          return () => cancelAnimationFrame(rafId);
        } else {
          setHasNewMessagesBelow(true);
        }
      }
    }
  }, [chatId, messages, user, isUserNearBottom]);

  // Re-scroll when comments pane expands or becomes visible
  useLayoutEffect(() => {
    if (isChatPaneOpen && messages.length > 0) {
      const container = messagesContainerRef.current;
      if (container) {
        container.scrollTop = container.scrollHeight;
        const rafId = requestAnimationFrame(() => {
          if (messagesContainerRef.current) {
            messagesContainerRef.current.scrollTop = messagesContainerRef.current.scrollHeight;
          }
        });
        return () => cancelAnimationFrame(rafId);
      }
    }
  }, [isChatPaneOpen, messages.length]);


  const handleIncomingMessage = useCallback((response, fromRestTempId = null) => {
    if (!response || (response.id === undefined && response._id === undefined)) return;
    if (
      response.chatId !== undefined &&
      response.chatId !== null &&
      String(response.chatId) !== String(activeCommentsChatIdRef.current)
    ) {
      return;
    }

    const msgId = String(response.id !== undefined && response.id !== null ? response.id : response._id);
    const receivedAt = fromRestTempId ? undefined : Date.now();
    const isAlreadyProcessed = processedMessageIdsRef.current.has(msgId);
    processedMessageIdsRef.current.add(msgId);

    const normalized = normalizeGroupComment(response, getNormalizedAttachments);
    if (!normalized) return;
    const msgSender = normalized.sender || user?.email || "";
    const msgContent = normalized.content;
    const isMe = isMessageFromMe(normalized, user);
    const nearBottom = isUserNearBottom();

    setMessages(prev => {
      const hasConfirmedMsg = prev.some(m => String(m.id) === msgId && !m.isOptimistic && !m.sendFailed);
      if (isAlreadyProcessed && hasConfirmedMsg) {
        if (fromRestTempId) {
          const next = prev.filter(m => m.id !== fromRestTempId);
          chatCache.setMessages(activeCommentsChatIdRef.current, next);
          return next;
        }
        return prev;
      }

      const completeMsg = {
        ...normalized,
        id: response.id !== undefined && response.id !== null ? response.id : response._id,
        sender: msgSender,
        content: msgContent,
        message: msgContent,
        timestamp: normalized.timestamp || new Date().toISOString(),
        isOptimistic: false,
        sendFailed: false,
        ...(receivedAt ? { _receivedViaWsAt: receivedAt } : {}),
      };

      // Replace optimistic/failed copy if matched by explicit tempId or sender+content
      let replaceIdx = -1;
      if (fromRestTempId) {
        replaceIdx = prev.findIndex(m => m.id === fromRestTempId);
      }
      if (replaceIdx === -1) {
        replaceIdx = prev.findIndex(m =>
          (m.isOptimistic || m.sendFailed) &&
          (m.sender === msgSender || m.sender === user?.email || isMessageFromMe(m, user)) &&
          ((m.content || "").trim() === (msgContent || "").trim())
        );
      }

      let nextMsgs;
      if (replaceIdx !== -1) {
        nextMsgs = [...prev];
        if (!completeMsg.parsedAttachments?.length && nextMsgs[replaceIdx].parsedAttachments?.length) {
          completeMsg.parsedAttachments = nextMsgs[replaceIdx].parsedAttachments;
        }
        if (!completeMsg.attachmentsJson && nextMsgs[replaceIdx].attachmentsJson) {
          completeMsg.attachmentsJson = nextMsgs[replaceIdx].attachmentsJson;
        }
        nextMsgs[replaceIdx] = completeMsg;
      } else {
        const existingIdx = prev.findIndex(m => String(m.id) === msgId);
        if (existingIdx !== -1) {
          nextMsgs = [...prev];
          nextMsgs[existingIdx] = completeMsg;
        } else {
          nextMsgs = [...prev, completeMsg];
        }
      }

      const sorted = sortGroupMessagesChronologically(nextMsgs);
      chatCache.setMessages(activeCommentsChatIdRef.current, sorted);
      return sorted;
    });

    if (isMe || nearBottom) {
      scrollToBottom(true);
    } else {
      setHasNewMessagesBelow(true);
    }
  }, [user, isUserNearBottom, scrollToBottom]);

  const removeAttachment = (index) => {
    setSelectedAttachments(prev => prev.filter((_, i) => i !== index));
  };

  const handleFileSelect = async (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    if (fileInputRef.current) fileInputRef.current.value = "";

    const MAX_SIZE = 10 * 1024 * 1024; // 10MB limit per file
    const BLOCKED_EXTENSIONS = ['exe', 'bat', 'cmd', 'sh', 'msi', 'vbs', 'scr', 'dll', 'com', 'app', 'bin', 'jar', 'apk', 'dmg', 'iso'];
    const SUPPORTED_EXTENSIONS = [
      'jpg', 'jpeg', 'png', 'gif', 'webp', 'svg', 'bmp', 'ico',
      'pdf',
      'doc', 'docx', 'txt', 'rtf', 'odt',
      'xls', 'xlsx', 'csv', 'ods',
      'ppt', 'pptx', 'odp'
    ];

    for (const file of files) {
      const ext = (file.name.split('.').pop() || '').toLowerCase();
      if (BLOCKED_EXTENSIONS.includes(ext)) {
        toast.error(`"${file.name}" is not a supported file format.`);
        continue;
      }

      const isAllowed = (file.type && file.type.startsWith('image/')) || SUPPORTED_EXTENSIONS.includes(ext);
      if (!isAllowed) {
        toast.error(`"${file.name}" is not a supported file format. Please attach images, PDFs, or documents.`);
        continue;
      }

      if (file.size > MAX_SIZE) {
        toast.error(`"${file.name}" is too large. Maximum allowed size is 10MB.`);
        continue;
      }

      // Check if file is already attached
      let alreadyExists = false;
      setSelectedAttachments(prev => {
        if (prev.some(a => (a.name || a.fileName) === file.name && (a.size || a.fileSize) === file.size)) {
          alreadyExists = true;
        }
        return prev;
      });

      if (alreadyExists) {
        toast.error(`"${file.name}" is already attached.`);
        continue;
      }

      try {
        // If file already has a usable URL/path, use it directly without Base64 conversion
        let fileUrl = file.url || file.fileUrl || file.path;

        if (!fileUrl) {
          // If it's an image, optimize dimensions/quality to avoid massive payloads
          if (file.type && file.type.startsWith('image/') && !file.type.includes('svg')) {
            fileUrl = await compressImageFile(file);
          } else {
            fileUrl = await readFileAsDataUrl(file);
          }
        }

        if (fileUrl) {
          const attachment = {
            name: file.name,
            url: fileUrl,
            type: file.type || 'application/octet-stream',
            size: file.size
          };

          setSelectedAttachments(current => {
            if (current.some(a => (a.name || a.fileName) === file.name && (a.size || a.fileSize) === file.size)) {
              return current;
            }
            return [...current, attachment];
          });
        }
      } catch (err) {
        console.error("Failed to process attachment file:", err);
        toast.error(`Failed to process "${file.name}".`);
      }
    }
  };

  const commentsAbortControllerRef = useRef(null);
  const activeCommentsChatIdRef = useRef(chatId);
  const activeCommentsAccountRef = useRef((user?.email || user?.username || "").toLowerCase().trim());
  activeCommentsAccountRef.current = (user?.email || user?.username || "").toLowerCase().trim();
  const activeFetchingChatIdRef = useRef(null);
  const isFetchingCommentsRef = useRef(false);

  const fetchHistory = useCallback(async (isUserRetry = false, { background = false } = {}) => {
    if (!chatId) {
      setLoadingComments(false);
      return;
    }

    // Prevent duplicate in-flight requests for the same chatId unless explicit retry or background catch-up
    if (activeFetchingChatIdRef.current === chatId && !isUserRetry && !background) {
      return;
    }

    if (commentsAbortControllerRef.current && !background) {
      commentsAbortControllerRef.current.abort();
    }
    const controller = new AbortController();
    if (!background) {
      commentsAbortControllerRef.current = controller;
    }
    const signal = controller.signal;
    const fetchStartedAt = Date.now();
    const startedAccount = activeCommentsAccountRef.current;
    activeCommentsChatIdRef.current = chatId;
    activeFetchingChatIdRef.current = chatId;

    const cached = chatCache.getMessages(chatId);
    const hasCachedData = Array.isArray(cached) && cached.length > 0;

    if (!background) {
      if (hasCachedData) {
        setMessages(prev =>
          prev.length > 0
            ? prev
            : sortGroupMessagesChronologically(cached)
        );
        setLoadingComments(false);
        cached.forEach(m => {
          if (m && m.id) processedMessageIdsRef.current.add(String(m.id));
        });
      } else {
        setLoadingComments(true);
      }
      setCommentsError(null);
    }
    isFetchingCommentsRef.current = true;

    try {
      const res = await chatAPI.getMessageHistory(chatId, {
        signal,
        forceRefresh: Boolean(isUserRetry || background)
      });

      // Discard stale response if user switched chat or account while fetching
      if (
        activeCommentsChatIdRef.current !== chatId ||
        activeCommentsAccountRef.current !== startedAccount ||
        signal.aborted
      ) {
        return;
      }

      let history = [];
      if (res && res.data) {
        if (Array.isArray(res.data)) {
          history = res.data;
        } else if (Array.isArray(res.data.data)) {
          history = res.data.data;
        } else if (Array.isArray(res.data.comments)) {
          history = res.data.comments;
        } else if (Array.isArray(res.data.messages)) {
          history = res.data.messages;
        } else if (Array.isArray(res.data.content)) {
          history = res.data.content;
        }
      }

      const normalizedHistory = sortGroupMessagesChronologically(
        history
          .map(msg => normalizeGroupComment(msg, getNormalizedAttachments))
          .filter(Boolean)
      );

      const pendingDeleteIds = new Set(
        Object.values(pendingColabDeletionsRef.current || {})
          .filter(op => op && !op.committed && op.msgId !== undefined && op.msgId !== null)
          .map(op => String(op.msgId))
      );

      let addedNewMessages = false;
      setMessages(prev => {
        const merged = mergeGroupMessages(prev, normalizedHistory, {
          fetchStartedAt,
          pendingDeleteIds,
          currentUser: user
        });
        if (merged.length > prev.length) {
          addedNewMessages = true;
        }
        processedMessageIdsRef.current.clear();
        merged.forEach(m => {
          if (m && m.id && !m.isOptimistic && !m.sendFailed) {
            processedMessageIdsRef.current.add(String(m.id));
          }
        });
        chatCache.setMessages(chatId, merged);
        return merged;
      });

      setCommentsError(null);
      if (background && addedNewMessages && !isUserNearBottom()) {
        setHasNewMessagesBelow(true);
      } else if (!background || (addedNewMessages && isUserNearBottom())) {
        scrollToBottom(!background);
      }
    } catch (err) {
      if (
        activeCommentsChatIdRef.current !== chatId ||
        activeCommentsAccountRef.current !== startedAccount ||
        signal.aborted
      ) {
        return;
      }

      const isCanceled = (
        err?.name === 'CanceledError' ||
        err?.name === 'AbortError' ||
        err?.code === 'ERR_CANCELED' ||
        err?.message === 'canceled' ||
        signal.aborted
      );

      if (!isCanceled && !background) {
        const fallback = chatCache.getMessages(chatId);
        if (fallback && fallback.length > 0) {
          setMessages(prev => (prev.length > 0 ? prev : sortGroupMessagesChronologically(fallback)));
          setCommentsError(null);
        } else {
          const isTimeout = err?.code === 'ECONNABORTED' || err?.message?.includes('timeout');
          if (isTimeout && !isUserRetry && !signal.aborted) {
            activeFetchingChatIdRef.current = null;
            isFetchingCommentsRef.current = false;
            setTimeout(() => {
              if (activeCommentsChatIdRef.current === chatId && !signal.aborted) {
                fetchHistory(true);
              }
            }, 500);
            return;
          }
          console.warn("Could not fetch comments history:", err?.message || err);
          setCommentsError(isTimeout
            ? "Request timed out while loading comments. Please try again."
            : (err?.response?.data?.message || "Unable to load comments. Please check your connection.")
          );
        }
      }
    } finally {
      if (activeCommentsChatIdRef.current === chatId && activeCommentsAccountRef.current === startedAccount) {
        activeFetchingChatIdRef.current = null;
        isFetchingCommentsRef.current = false;
        setLoadingComments(false);
        if (!background) {
          scrollToBottom(true);
        }
      }
    }
  }, [chatId, user, isUserNearBottom, scrollToBottom]);
  fetchHistoryRef.current = fetchHistory;

  useEffect(() => {
    if (!chatId) return;

    activeCommentsChatIdRef.current = chatId;
    activeFetchingChatIdRef.current = null;
    isFetchingCommentsRef.current = false;
    hasInitialScrolledRef.current = false;
    prevChatIdRef.current = chatId;
    prevMessagesLengthRef.current = 0;

    // Immediately display account-scoped cached comments if available
    const cached = chatCache.getMessages(chatId);
    if (cached && Array.isArray(cached) && cached.length > 0) {
      const sortedCached = sortGroupMessagesChronologically(cached);
      setMessages(sortedCached);
      setLoadingComments(false);
      processedMessageIdsRef.current.clear();
      sortedCached.forEach(m => {
        if (m && m.id) processedMessageIdsRef.current.add(String(m.id));
      });
    } else {
      processedMessageIdsRef.current.clear();
      setMessages([]);
      setLoadingComments(true);
    }
    setCommentsError(null);

    // Load authoritative group comment history
    fetchHistory();

    return () => {
      if (commentsAbortControllerRef.current) {
        commentsAbortControllerRef.current.abort();
        commentsAbortControllerRef.current = null;
      }
      activeFetchingChatIdRef.current = null;
      isFetchingCommentsRef.current = false;
    };
  }, [chatId, user?.email, user?.id, fetchHistory]);

  const fetchChatDetails = async (signal) => {
    if (chat) return;
    const cachedChat = chatCache.getChat(chatId);
    if (cachedChat) {
      setChat(cachedChat);
      return;
    }
    if (user?.email) {
      const userChats = chatCache.getUserChats(user.email);
      if (Array.isArray(userChats) && userChats.length > 0) {
        const found = userChats.find(c => String(c.id) === String(chatId));
        if (found) {
          setChat(found);
          chatCache.setChat(chatId, found);
          return;
        }
      }
    }
    if (!user?.email) return;
    try {
      const res = await chatAPI.getUserChats(user.email, { signal });
      if (res.data) {
        const chatList = Array.isArray(res.data) ? res.data : (res.data.data || []);
        const currentChat = chatList.find(c => String(c.id) === String(chatId));
        if (currentChat) {
          setChat(currentChat);
          chatCache.setChat(chatId, currentChat);
        }
      }
    } catch (err) {
      if (err.name === 'CanceledError' || err.code === 'ERR_CANCELED') return;
      console.error("Failed to fetch chat details:", err);
    }
  };

  const fetchChatMembers = async (signal) => {
    if (!chatId) return;
    try {
      const res = await chatAPI.getMembers(chatId, { signal });
      if (res && res.data) {
        setMembersList(res.data);
        chatCache.setMembers(chatId, res.data);
      }
    } catch (err) {
      if (err.name === 'CanceledError' || err.code === 'ERR_CANCELED') return;
      console.warn("Error fetching chat members:", err);
      const fallback = chatCache.getMembers(chatId);
      if (fallback) setMembersList(fallback);
    }
  };

  const fetchBroadcastsRef = useRef(null);
  const fetchBroadcasts = useCallback(async (signal, { background = false, force = false } = {}) => {
    if (!chatId) return;
    const startedChatId = chatId;
    const startedAccount = activeCommentsAccountRef.current;
    const hasCached = chatCache.hasBroadcasts(chatId);
    if (!hasCached && !background) {
      setLoadingBroadcasts(true);
    }
    try {
      const res = await chatAPI.getBroadcasts(chatId, { signal, forceRefresh: Boolean(force || background) });
      if (
        activeCommentsChatIdRef.current !== startedChatId ||
        activeCommentsAccountRef.current !== startedAccount ||
        signal?.aborted
      ) {
        return;
      }
      if (res && res.data) {
        const rawList = Array.isArray(res.data)
          ? res.data
          : (Array.isArray(res.data?.data)
              ? res.data.data
              : (Array.isArray(res.data?.broadcasts) ? res.data.broadcasts : []));
        const normalized = mergeGroupBroadcasts([], rawList);
        setBroadcasts(normalized);
        chatCache.setBroadcasts(startedChatId, normalized);
      }
    } catch (err) {
      if (
        activeCommentsChatIdRef.current !== startedChatId ||
        activeCommentsAccountRef.current !== startedAccount ||
        signal?.aborted ||
        err.name === 'CanceledError' ||
        err.code === 'ERR_CANCELED'
      ) {
        return;
      }
      console.warn("Failed to load broadcasts:", err);
      const fallback = chatCache.getBroadcasts(startedChatId);
      if (fallback) setBroadcasts(mergeGroupBroadcasts([], fallback));
    } finally {
      if (activeCommentsChatIdRef.current === startedChatId && activeCommentsAccountRef.current === startedAccount) {
        setLoadingBroadcasts(false);
      }
    }
  }, [chatId]);
  fetchBroadcastsRef.current = fetchBroadcasts;

  const handleIncomingBroadcast = useCallback((payload) => {
    if (!payload) return;
    if (
      payload.chatId !== undefined &&
      payload.chatId !== null &&
      String(payload.chatId) !== String(activeCommentsChatIdRef.current)
    ) {
      return;
    }
    setBroadcasts(prev => {
      const next = mergeGroupBroadcasts(prev, [payload]);
      chatCache.setBroadcasts(activeCommentsChatIdRef.current, next);
      return next;
    });
  }, []);

  const fetchTemplates = async () => {
    const defaultMapped = DEFAULT_TEMPLATES.map(t => ({
      ...t,
      name: t.title || t.name,
      isDefault: true
    }));

    let customMapped = [];
    if (user?.email) {
      try {
        const res = await templateAPI.getTemplates(user.email);
        const dataList = res.data?.data || res.data || [];
        customMapped = dataList.map(t => ({
          ...t,
          name: t.title || t.name,
          isDefault: false
        }));
      } catch (err) {
        console.error("Error loading templates from backend:", err);
        // Fallback to local storage
        const saved = localStorage.getItem("bnx_mail_custom_templates");
        if (saved) {
          try {
            const parsed = JSON.parse(saved);
            customMapped = parsed.map(t => ({
              ...t,
              name: t.title || t.name,
              isDefault: false
            }));
          } catch (e) {
            console.error("Error parsing templates from local storage:", e);
          }
        }
      }
    } else {
      const saved = localStorage.getItem("bnx_mail_custom_templates");
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          customMapped = parsed.map(t => ({
            ...t,
            name: t.title || t.name,
            isDefault: false
          }));
        } catch (e) {
          console.error("Error parsing templates from local storage:", e);
        }
      }
    }

    setTemplates([...defaultMapped, ...customMapped]);
  };


  // 2. Auxiliary Data (Chat details, Broadcasts, Members): Deferred to give Comments API immediate priority
  const auxAbortControllerRef = useRef(null);

  useEffect(() => {
    if (!chatId) return;

    if (auxAbortControllerRef.current) {
      auxAbortControllerRef.current.abort();
    }
    auxAbortControllerRef.current = new AbortController();
    const signal = auxAbortControllerRef.current.signal;

    const cachedChat = chatCache.getChat(chatId);
    if (cachedChat) {
      setChat(cachedChat);
    } else if (!location.state?.chat) {
      setChat(null);
    }

    const cachedBcasts = chatCache.getBroadcasts(chatId);
    if (cachedBcasts) {
      setBroadcasts(mergeGroupBroadcasts([], cachedBcasts));
      setLoadingBroadcasts(false);
    } else {
      setBroadcasts([]);
      setLoadingBroadcasts(true);
    }

    const cachedMbrs = chatCache.getMembers(chatId);
    if (cachedMbrs?.length) {
      setMembersList(cachedMbrs);
    } else {
      setMembersList(location.state?.chat?.memberEmails || []);
    }

    // Defer auxiliary requests slightly so Comments request hits the network first
    const timer = setTimeout(() => {
      fetchChatDetails(signal);
      fetchChatMembers(signal);
      fetchBroadcasts(signal);
    }, 100);

    return () => {
      clearTimeout(timer);
      if (auxAbortControllerRef.current) {
        auxAbortControllerRef.current.abort();
      }
    };
  }, [chatId, user?.email, user?.id, fetchBroadcasts]);

  // Subscribe to live messages over WebSocket, catch up missed messages & broadcasts on reconnect,
  // and keep fallback polling active only if WebSocket is disconnected
  const wasSocketConnectedRef = useRef(false);
  useEffect(() => {
    let subscription = null;
    if (chatId && isConnected) {
      subscription = subscribeToChat(chatId, (response) => {
        if (isBroadcastSocketEvent(response)) {
          handleIncomingBroadcast(response);
        } else {
          handleIncomingMessage(response);
        }
      });

      if (wasSocketConnectedRef.current) {
        // Reconnected after drop -> fetch any missed comments and broadcasts silently
        fetchHistoryRef.current?.(false, { background: true });
        fetchBroadcastsRef.current?.(undefined, { background: true, force: true });
      }
      wasSocketConnectedRef.current = true;
    } else if (!isConnected) {
      wasSocketConnectedRef.current = false;
    }

    let fallbackTimer = null;
    if (chatId && !isConnected) {
      fallbackTimer = setInterval(() => {
        if (document.visibilityState === 'visible') {
          fetchHistoryRef.current?.(false, { background: true });
        }
      }, 8000);
    }

    // Backend POST /api/chat/{chatId}/broadcast does not emit STOMP events over /topic/chat/{chatId},
    // so periodically sync authorized broadcasts for open GROUP chats even while WebSocket is connected
    let broadcastSyncTimer = null;
    if (chatId && chat?.type === 'GROUP') {
      broadcastSyncTimer = setInterval(() => {
        if (document.visibilityState === 'visible') {
          fetchBroadcastsRef.current?.(undefined, { background: true, force: true });
        }
      }, 8000);
    }

    const handleVisibilityOrFocus = () => {
      if (chatId && document.visibilityState === 'visible') {
        fetchHistoryRef.current?.(false, { background: true });
        fetchBroadcastsRef.current?.(undefined, { background: true, force: true });
      }
    };
    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    return () => {
      if (fallbackTimer) clearInterval(fallbackTimer);
      if (broadcastSyncTimer) clearInterval(broadcastSyncTimer);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      try {
        if (subscription && typeof subscription.unsubscribe === 'function') {
          subscription.unsubscribe();
        }
      } catch (e) {}
    };
  }, [chatId, chat?.type, isConnected, subscribeToChat, handleIncomingMessage, handleIncomingBroadcast, user?.email]);

  // Lazy load templates ONLY when user actually opens the Compose Broadcast modal
  useEffect(() => {
    if (showComposeModal) {
      fetchTemplates();
    }
  }, [showComposeModal]);

  const deliverCommentPayload = useCallback(async (payload, tempId) => {
    const sendTimeout = new Promise((_, reject) =>
      setTimeout(() => reject(new Error("Send request timed out")), 15000)
    );

    try {
      const res = await Promise.race([
        chatAPI.sendMessage(payload),
        sendTimeout
      ]);
      const response = res?.data?.data || res?.data;
      if (response && (response.id !== undefined || response._id !== undefined)) {
        handleIncomingMessage(response, tempId);
      } else {
        setMessages(prev => {
          const next = prev.map(m =>
            m.id === tempId ? { ...m, isOptimistic: false, sendFailed: false } : m
          );
          chatCache.setMessages(activeCommentsChatIdRef.current, next);
          return next;
        });
      }
    } catch (err) {
      console.error("Failed to send comment:", err);
      toast.error(err?.response?.data?.message || "Failed to send comment. Click Retry to resend.");
      setMessages(prev =>
        prev.map(m =>
          m.id === tempId
            ? { ...m, isOptimistic: false, sendFailed: true, _retryPayload: payload }
            : m
        )
      );
    }
  }, [handleIncomingMessage]);

  const handleRetryComment = useCallback(async (failedMsg) => {
    if (!failedMsg || !failedMsg.id) return;
    const retryPayload = failedMsg._retryPayload || {
      chatId: parseInt(chatId),
      sender: failedMsg.senderEmail || failedMsg.sender || user?.email || user?.username || "",
      message: failedMsg.content || failedMsg.message || "",
      attachmentsJson: failedMsg.attachmentsJson || null
    };
    const tempId = failedMsg.id;

    setMessages(prev =>
      prev.map(m =>
        m.id === tempId
          ? { ...m, isOptimistic: true, sendFailed: false, timestamp: new Date().toISOString() }
          : m
      )
    );
    await deliverCommentPayload(retryPayload, tempId);
  }, [chatId, user?.email, user?.username, deliverCommentPayload]);

  const handleSend = async (e) => {
    e.preventDefault();
    if (!newMessage.trim() && selectedAttachments.length === 0) return;

    const attachments = selectedAttachments.map(a => ({
      name: a.name || a.fileName || "attachment",
      url: a.url || a.fileUrl || a.content || "",
      type: a.type || a.fileType || "application/octet-stream",
      size: a.size || a.fileSize || 0
    }));

    const attachmentsJson = attachments.length > 0 ? JSON.stringify(attachments) : null;
    const contentText = newMessage.trim();
    const senderEmail = user?.email || user?.username || "";
    const senderDisplayName = [user?.firstName, user?.lastName].filter(Boolean).join(" ").trim() || user?.displayName || user?.name || user?.username || "";

    const tempId = `temp-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    const payload = {
      chatId: parseInt(chatId),
      sender: senderEmail,
      message: contentText,
      attachmentsJson: attachmentsJson
    };

    const tempMsg = {
      id: tempId,
      chatId: parseInt(chatId),
      sender: senderEmail,
      senderEmail: user?.email || "",
      senderId: user?.id ?? user?.userId,
      senderUsername: user?.username || "",
      senderName: senderDisplayName,
      content: contentText,
      message: contentText,
      attachmentsJson: attachmentsJson,
      parsedAttachments: attachments,
      timestamp: new Date().toISOString(),
      isOptimistic: true,
      sendFailed: false,
      _retryPayload: payload
    };

    setMessages(prev => [...prev, tempMsg]);
    setNewMessage("");
    newMessageRef.current = "";
    commentCursorRef.current = { start: 0, end: 0 };
    setSelectedAttachments([]);
    if (fileInputRef.current) fileInputRef.current.value = "";
    scrollToBottom(true);

    await deliverCommentPayload(payload, tempId);
  };

  // Admin & Member role detection
  const isUserAdmin = useCallback((email) => {
    if (!email) return false;
    const target = email.trim().toLowerCase();
    if (chat?.creatorEmail && chat.creatorEmail.trim().toLowerCase() === target) {
      return true;
    }
    if (Array.isArray(chat?.adminEmails)) {
      return chat.adminEmails.some(a => a && a.trim().toLowerCase() === target);
    }
    return false;
  }, [chat?.creatorEmail, chat?.adminEmails]);

  const isCurrentUserAdmin = Boolean(
    (user?.email && isUserAdmin(user.email)) ||
    (user?.username && isUserAdmin(user.username)) ||
    (chat?.creatorEmail && user?.email && chat.creatorEmail.trim().toLowerCase() === user.email.trim().toLowerCase()) ||
    (chat?.creator && user?.username && String(chat.creator).trim().toLowerCase() === user.username.trim().toLowerCase())
  );

  const [activeMemberMenu, setActiveMemberMenu] = useState(null);
  const [updatingRoleFor, setUpdatingRoleFor] = useState(null);
  const memberMenuRef = useRef(null);

  // Custom Promotion Confirmation Modal state
  const [promotionModalUser, setPromotionModalUser] = useState(null);
  const [isPromoting, setIsPromoting] = useState(false);
  const [promotionError, setPromotionError] = useState(null);

  // Demotion Confirmation Modal state
  const [demoteModalUser, setDemoteModalUser] = useState(null);
  const [isDemoting, setIsDemoting] = useState(false);

  // Remove Member Confirmation Modal state
  const [removeMemberModalUser, setRemoveMemberModalUser] = useState(null);
  const [isRemovingMember, setIsRemovingMember] = useState(false);
  const [removeMemberError, setRemoveMemberError] = useState(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (memberMenuRef.current && !memberMenuRef.current.contains(e.target)) {
        setActiveMemberMenu(null);
      }
    };
    if (activeMemberMenu) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [activeMemberMenu]);

  // Execute promotion after user confirms in the custom modal
  const handleConfirmPromotion = async () => {
    if (!promotionModalUser || isPromoting) return;
    const targetEmail = promotionModalUser;

    try {
      setIsPromoting(true);
      setPromotionError(null);

      const res = await chatAPI.updateMemberRole(chatId, { email: targetEmail, role: 'ADMIN' });
      if (res?.data) {
        setChat(res.data);
        chatCache.setChat(chatId, res.data);
      } else {
        setChat(prev => {
          if (!prev) return prev;
          let newAdmins = Array.isArray(prev.adminEmails) ? [...prev.adminEmails] : [];
          if (!newAdmins.some(a => a.toLowerCase() === targetEmail.toLowerCase())) {
            newAdmins.push(targetEmail);
          }
          return { ...prev, adminEmails: newAdmins };
        });
      }

      toast.success(`${targetEmail} is now an Admin`);
      chatCache.invalidateBroadcasts(chatId);
      fetchBroadcasts();
      fetchChatMembers();
      fetchChatDetails();
      setPromotionModalUser(null);
    } catch (err) {
      console.error("Failed to promote member to Admin:", err);
      const errMsg = err.response?.data?.message || "Failed to promote member to Admin. Please try again.";
      setPromotionError(errMsg);
      toast.error(errMsg);
    } finally {
      setIsPromoting(false);
    }
  };

  // Execute demotion after user confirms in the custom demote modal
  const handleConfirmDemote = async () => {
    if (!demoteModalUser || isDemoting) return;
    const targetEmail = demoteModalUser;

    try {
      setIsDemoting(true);

      const res = await chatAPI.updateMemberRole(chatId, { email: targetEmail, role: 'MEMBER' });
      if (res?.data) {
        setChat(res.data);
        chatCache.setChat(chatId, res.data);
      } else {
        setChat(prev => {
          if (!prev) return prev;
          let newAdmins = Array.isArray(prev.adminEmails) ? [...prev.adminEmails] : [];
          newAdmins = newAdmins.filter(a => a.toLowerCase() !== targetEmail.toLowerCase());
          return { ...prev, adminEmails: newAdmins };
        });
      }

      toast.success(`${targetEmail} is now a Member`);
      chatCache.invalidateBroadcasts(chatId);
      fetchBroadcasts();
      fetchChatMembers();
      fetchChatDetails();
      setDemoteModalUser(null);
    } catch (err) {
      console.error("Failed to change Admin to Member:", err);
      toast.error(err.response?.data?.message || "Failed to change Admin to Member. Please try again.");
    } finally {
      setIsDemoting(false);
    }
  };

  // Execute remove member after user confirms in the custom modal
  const handleConfirmRemoveMember = async () => {
    if (!removeMemberModalUser || isRemovingMember) return;
    const targetEmail = removeMemberModalUser;

    try {
      setIsRemovingMember(true);
      setRemoveMemberError(null);

      const res = await chatAPI.removeMember(chatId, targetEmail);
      if (res?.data) {
        setChat(res.data);
        chatCache.setChat(chatId, res.data);
      } else {
        setChat(prev => {
          if (!prev) return prev;
          let newAdmins = Array.isArray(prev.adminEmails) ? [...prev.adminEmails] : [];
          newAdmins = newAdmins.filter(a => a.toLowerCase() !== targetEmail.toLowerCase());
          let newMembers = Array.isArray(prev.memberEmails) ? [...prev.memberEmails] : [];
          newMembers = newMembers.filter(m => m.toLowerCase() !== targetEmail.toLowerCase());
          return { ...prev, adminEmails: newAdmins, memberEmails: newMembers };
        });
      }

      toast.success(`${targetEmail} was removed from the Colab group`);
      chatCache.invalidateMembers(chatId);
      chatCache.invalidateBroadcasts(chatId);
      fetchChatMembers();
      fetchChatDetails();
      fetchBroadcasts();
      setRemoveMemberModalUser(null);
    } catch (err) {
      console.error("Failed to remove member:", err);
      const errMsg = err.response?.data?.message || "Failed to remove member from Colab group. Please try again.";
      setRemoveMemberError(errMsg);
      toast.error(errMsg);
    } finally {
      setIsRemovingMember(false);
    }
  };

  // Add Member Action
  const handleAddMembers = async (e) => {
    e.preventDefault();
    if (!isCurrentUserAdmin) {
      toast.error("Only group Admins can add new members");
      return;
    }
    if (!emailsInput.trim()) return;

    const emailsList = emailsInput.split(/[\s,]+/).filter(e => e.includes('@'));
    if (emailsList.length === 0) {
      toast.error("Please enter valid email addresses");
      return;
    }

    try {
      setAddingMembers(true);
      const res = await chatAPI.addMembers(chatId, { emails: emailsList });
      if (res.data) {
        toast.success("Invitations sent!");
        setEmailsInput("");
        fetchChatMembers();
      }
    } catch (err) {
      toast.error("Failed to add members");
    } finally {
      setAddingMembers(false);
    }
  };

  // Broadcast Email Action
  const handleSendBroadcast = async (e) => {
    e.preventDefault();
    const bodyContent = emailBodyRef.current ? emailBodyRef.current.innerHTML : emailBody;
    const cleanContent = bodyContent.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, '').trim();
    if (!emailSubject.trim() || !cleanContent) {
      toast.error("Subject and body are required");
      return;
    }

    try {
      setSendingEmail(true);
      toast.loading("Sending broadcast...", { id: "send-broadcast" });
      
      const res = await chatAPI.sendBroadcast(chatId, {
        subject: emailSubject,
        body: bodyContent,
        attachmentsJson: broadcastAttachments.length > 0 ? JSON.stringify(broadcastAttachments) : null
      });

      const createdBroadcast = res?.data?.data || res?.data;
      if (createdBroadcast && typeof createdBroadcast === 'object') {
        setBroadcasts(prev => {
          const next = mergeGroupBroadcasts(prev, [createdBroadcast]);
          chatCache.setBroadcasts(chatId, next);
          return next;
        });
      }
      chatCache.invalidateBroadcasts(chatId);
      
      toast.success("Broadcast sent successfully", { id: "send-broadcast" });
      setEmailSubject("");
      setEmailBody("");
      if (emailBodyRef.current) emailBodyRef.current.innerHTML = "";
      setSelectedTemplate("");
      setBroadcastAttachments([]);
      setShowComposeModal(false);
      fetchBroadcasts(undefined, { force: true });
    } catch (err) {
      toast.error("Failed to send broadcast", { id: "send-broadcast" });
    } finally {
      setSendingEmail(false);
    }
  };

  const handleSelectTemplate = (templateId) => {
    setSelectedTemplate(templateId);
    if (!templateId) {
      setEmailSubject("");
      setEmailBody("");
      if (emailBodyRef.current) emailBodyRef.current.innerHTML = "";
      return;
    }
    const selected = templates.find(t => String(t.id) === String(templateId));
    if (selected) {
      setEmailSubject(selected.subject || selected.title || selected.name || "");
      const bodyContent = selected.body || "";
      setEmailBody(bodyContent);
      if (emailBodyRef.current) {
        emailBodyRef.current.innerHTML = bodyContent;
      }
    }
  };

  const chatPartner = chat?.memberEmails?.find(e => e !== user.email);
  const chatName = chat?.type === 'DIRECT' ? chatPartner?.split('@')[0] : (chat?.name || `Chat #${chatId}`);

  return (
    <div className="flex flex-col h-full bg-transparent overflow-hidden chat-room-root">
      {/* Action Toolbar */}
      <div
        className="flex items-center justify-between px-4 sm:px-6 py-2 border-b shrink-0 relative z-20 bg-white/40 dark:bg-gray-900/40 backdrop-blur-md printable-conversation-no-print"
        style={{ borderColor: theme.border || 'rgba(229,231,235,0.5)' }}
      >
        <div className="flex items-center gap-1 sm:gap-2">
          <button
            onClick={() => {
              if (chat?.type === 'DIRECT') {
                navigate("/chat");
              } else {
                navigate("/colab");
              }
            }}
            className="p-2 rounded-full hover:bg-black/5 dark:hover:bg-white/10 transition-colors flex items-center justify-center text-gray-500 hover:text-gray-900 dark:hover:text-gray-100 cursor-pointer"
            title="Back"
          >
            <MdArrowBack size={20} />
          </button>
        </div>

        <div className="flex items-center gap-1 sm:gap-2">
          <button
            onClick={() => {
              setPrintTimestamp(new Date());
              window.print();
            }}
            className="p-2 rounded-full hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100"
            title="Print"
          >
            <MdPrint size={20} />
          </button>
          <div className="relative" ref={moreMenuRef}>
            <button
              onClick={() => setShowMoreMenu(prev => !prev)}
              className="p-2 rounded-full hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100"
              title="More"
            >
              <MdMoreVert size={20} />
            </button>
            {showMoreMenu && (
              <div className="absolute right-0 mt-2 w-48 bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700 rounded-xl shadow-xl z-50 py-1.5 animate-in fade-in slide-in-from-top-1 duration-200">
                <button
                  onClick={() => {
                    handleToggleStarChat();
                    setShowMoreMenu(false);
                  }}
                  className="w-full text-left px-4 py-2 text-xs font-semibold text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700/50 flex items-center gap-2"
                >
                  {isChatStarred ? "Unstar Conversation" : "Star Conversation"}
                </button>
                <button
                  onClick={() => {
                    setIsChatPaneOpen(prev => !prev);
                    setShowMoreMenu(false);
                  }}
                  className="w-full text-left px-4 py-2 text-xs font-semibold text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700/50 flex items-center gap-2"
                >
                  {isChatPaneOpen ? "Hide Comments Pane" : "Show Comments Pane"}
                </button>
                {chat?.type === 'GROUP' && (
                  <button
                    onClick={() => {
                      setShowInfoModal(true);
                      setShowMoreMenu(false);
                    }}
                    className="w-full text-left px-4 py-2 text-xs font-semibold text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700/50 flex items-center gap-2"
                  >
                    View Group Info
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* HEADER */}
      <div className="p-4 border-b border-gray-200/50 dark:border-gray-800/50 flex items-center justify-between bg-white/40 dark:bg-gray-900/40 backdrop-blur-md shrink-0 relative z-10 printable-conversation-no-print">
        <div className="flex items-center gap-3">
          {/* Clickable Group Name to open Colab Info Modal */}
          <div 
            onClick={() => {
              if (chat?.type === 'GROUP') {
                setShowInfoModal(true);
              }
            }}
            className={`flex items-center gap-3 ${chat?.type === 'GROUP' ? 'cursor-pointer hover:opacity-80 transition-all' : ''}`}
            title={chat?.type === 'GROUP' ? "View group details & members" : ""}
          >
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center text-white font-bold shadow-sm ${chat?.type === 'GROUP' ? 'bg-gradient-to-br from-primary to-purple-600' : 'bg-gradient-to-br from-teal-500 to-blue-600'}`}>
              {chatName?.charAt(0)}
            </div>
            <div>
              <div className="flex items-center gap-1">
                <h2 className="font-bold leading-tight text-sm sm:text-base" style={{ color: theme.text }}>{chatName}</h2>
                {chat?.type === 'GROUP' && <MdInfoOutline size={14} className="opacity-60 text-gray-500 dark:text-gray-400" />}
              </div>
              <p className="text-[10px] uppercase tracking-widest font-bold text-primary opacity-80">
                {chat?.type || 'CONVERSATION'} • {isConnected ? 'Online' : 'Reconnecting...'}
              </p>
            </div>
          </div>
        </div>

        {chat?.type === 'GROUP' && (
          <div className="flex items-center gap-2">
            <button 
              onClick={() => setShowComposeModal(true)}
              className="md:hidden p-2 rounded-full hover:bg-black/5 dark:hover:bg-white/5 transition-colors" 
              style={{ color: theme.subText }}
              title="Compose Broadcast"
            >
              <MdEmail size={22} />
            </button>
          </div>
        )}
      </div>

      {/* Main Split Container */}
      <div className={`flex-1 min-h-0 flex flex-col md:flex-row items-stretch overflow-hidden relative p-4 transition-all duration-300 colab-print-container printable-conversation ${isChatPaneOpen ? 'gap-4' : 'gap-0'}`}>
        
        {/* Print-Only Top Header */}
        <div className="hidden print:block w-full mb-6 shrink-0 print-top-header">
          <div className="flex justify-between items-center text-xs text-gray-700 pb-2 mb-4 border-b border-gray-300">
            <span className="font-medium text-gray-800">{formatBroadcastTimestamp(printTimestamp, user?.timeZone || user?.timezone)}</span>
            <span className="font-bold text-gray-900 tracking-wide">BNXmail</span>
          </div>
          <div className="text-center pb-3 border-b border-gray-300">
            <h1 className="text-2xl font-bold tracking-wider text-black">BNXmail</h1>
            {chatName && <p className="text-xs font-semibold text-gray-600 uppercase tracking-widest mt-1">{chatName}</p>}
            {chatPartner && chat?.type === 'DIRECT' && <p className="text-xs text-gray-500 mt-0.5">{chatPartner}</p>}
          </div>
        </div>

        {/* Left Side: Professional Broadcast list (60% width) */}
        {chat?.type === 'GROUP' && (
          <div className={`flex flex-col h-full min-h-0 rounded-2xl border border-gray-200/50 dark:border-gray-800/50 bg-white/60 dark:bg-gray-900/60 shadow-sm overflow-hidden transition-all duration-300 ease-in-out printable-section ${isChatPaneOpen ? 'w-full h-1/2 md:h-full flex-1 md:flex-[3] md:w-0 min-w-0' : 'w-full h-full flex-1 min-w-0'}`}>
            
            {/* Header: Professional Broadcast Title */}
            <div className="h-14 min-h-[56px] px-4 border-b border-gray-200/50 dark:border-gray-800/50 flex items-center justify-between bg-black/[0.02] dark:bg-white/[0.02] shrink-0 print:border-none print:bg-transparent print:p-0 print:mb-3">
              <h3 className="text-sm font-bold flex items-center gap-1.5 print:text-sm print:font-bold print:uppercase print:tracking-wider print:text-black" style={{ color: theme.text }}>
                <MdEmail size={18} className="text-primary print:hidden" style={{ color: theme.accent }} /> 
                <span className="print:hidden">Professional Broadcasts</span>
                <span className="hidden print:inline font-bold">PROFESSIONAL BROADCASTS</span>
              </h3>
              {!isChatPaneOpen && (
                <button 
                  onClick={() => setIsChatPaneOpen(true)}
                  className="p-1 px-2.5 rounded-xl border border-primary/20 hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer flex items-center gap-1 text-xs font-bold printable-conversation-no-print"
                  title="Open Comments"
                  style={{ color: theme.accent, borderColor: theme.accent + "33", backgroundColor: theme.accent + "0d" }}
                >
                  <MdKeyboardArrowLeft size={18} /> Open Comments
                </button>
              )}
            </div>

            {/* Broadcasts List View */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3 hidden-scrollbar bg-black/[0.01] dark:bg-white/[0.01] print:overflow-visible print:h-auto print:p-0 print:space-y-3 print:bg-transparent">
              {loadingBroadcasts && broadcasts.length === 0 ? (
                <div className="flex justify-center p-10 printable-conversation-no-print">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
                </div>
              ) : broadcasts.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full opacity-40 text-center p-6 mt-10 print:opacity-70 print:p-4 print:mt-2">
                  <MdEmail size={48} className="mb-3 text-gray-400 print:hidden" />
                  <p className="text-sm font-semibold print:text-gray-600">No TDocs Sent</p>
                  <p className="text-xs max-w-xs mt-1 print:hidden text-gray-500 dark:text-gray-400">
                    {isCurrentUserAdmin 
                      ? "Admins can view all group TDocs. Send updates to members using Compose." 
                      : "Regular Members can view only their own TDocs."}
                  </p>
                </div>
              ) : (
                broadcasts.map((b, idx) => {
                  const cleanSub = b.subject ? b.subject.replace(/^\[Colab#\d+\]\s*/i, "") : "(No Subject)";
                  return (
                    <div 
                      key={b.id || idx}
                      className="p-4 rounded-2xl border border-gray-200/40 dark:border-gray-800/40 bg-white/50 dark:bg-gray-900/50 hover:bg-white/80 dark:hover:bg-gray-900/80 transition-all shadow-sm flex flex-col gap-1.5 broadcast-card printable-item print:border print:border-gray-300 print:bg-white print:text-black print:shadow-none"
                    >
                      <div className="flex justify-between items-start">
                        <div className="flex items-center gap-1.5 text-[10px] opacity-75 text-gray-500 font-semibold tracking-wider print:text-xs print:opacity-100 print:text-gray-700">
                          <span>From: {b.from?.split("<")[0]?.trim() || b.from}</span>
                        </div>

                        <span className="text-[10px] opacity-60 shrink-0 font-medium ml-2 print:text-xs print:opacity-100 print:text-gray-500">
                          {formatBroadcastTimestamp(b.sentDate || b.date || b.createdAt || b.timestamp, user?.timeZone || user?.timezone)}
                        </span>
                      </div>
                      <h4 className="font-bold text-sm text-gray-800 dark:text-gray-200 leading-tight print:text-black print:text-sm">
                        {cleanSub}
                      </h4>
                      <div className="mt-1 text-xs leading-relaxed text-gray-600 dark:text-gray-300 break-words whitespace-pre-line border-t border-gray-100 dark:border-gray-800/60 pt-2 print:border-gray-200 print:text-gray-900">
                        {b.body || b.textPlain || "(Empty Content)"}
                      </div>
                      
                      {/* Attachments Section */}
                      {(() => {
                        const atts = parseBroadcastAttachments(b);
                        if (!atts || atts.length === 0) return null;
                        return (
                          <div className="mt-2 pt-2 border-t border-gray-100 dark:border-gray-800/60 flex flex-wrap gap-2">
                            {atts.map((att, index) => (
                              <button
                                key={index}
                                onClick={() => handleDownloadAttachment(att)}
                                className="flex items-center justify-center w-7 h-7 bg-black/[0.03] dark:bg-white/[0.03] hover:bg-black/[0.06] dark:hover:bg-white/[0.06] border border-gray-200/50 dark:border-gray-800/50 rounded-lg text-gray-500 hover:text-gray-800 dark:hover:text-gray-200 transition-all cursor-pointer shrink-0 print:border-gray-300"
                                title={`${att.name || att.fileName || 'Attachment'} (${(((att.size || att.fileSize || 0) / 1024)).toFixed(1)} KB)`}
                              >
                                <MdAttachFile size={14} className="text-gray-400 dark:text-gray-500" />
                              </button>
                            ))}
                          </div>
                        );
                      })()}
                    </div>
                  );
                })
              )}
            </div>

            {/* Bottom Button Bar */}
            <div className="p-4 bg-white/40 dark:bg-gray-900/40 backdrop-blur-md border-t border-gray-200/50 dark:border-gray-800/50 shrink-0 printable-conversation-no-print">
              <button
                onClick={() => setShowComposeModal(true)}
                className="w-full py-3 rounded-2xl font-bold text-sm text-white shadow-md hover:scale-[1.01] active:scale-[0.99] transition-all flex items-center justify-center gap-2 cursor-pointer"
                style={{ background: theme.accent || "#135bec" }}
              >
                <MdEmail size={18} /> Compose New Broadcast
              </button>
            </div>
          </div>
        )}

        {/* Right Side: Chat Room / Comments (40% width for GROUP, full width for DIRECT) */}
        <div 
          className={`flex flex-col h-full min-h-0 overflow-hidden transition-all duration-300 ease-in-out bg-white/60 dark:bg-gray-900/60 rounded-2xl shadow-sm border border-gray-200/50 dark:border-gray-800/50 printable-section ${
            chat?.type === 'GROUP' 
              ? (isChatPaneOpen ? 'w-full h-1/2 md:h-full flex-1 md:flex-[2] md:w-0 min-w-0' : 'w-0 h-0 md:w-0 md:h-full overflow-hidden border-0 p-0 pointer-events-none opacity-0') 
              : 'w-full h-full flex-1 min-w-0'
          }`}
          style={{ 
            opacity: chat?.type === 'GROUP' ? (isChatPaneOpen ? 1 : 0) : 1,
            pointerEvents: chat?.type === 'GROUP' ? (isChatPaneOpen ? 'auto' : 'none') : 'auto',
            borderWidth: chat?.type === 'GROUP' && !isChatPaneOpen ? '0px' : '1px'
          }}
        >
          {/* Header: Instant Chat Messages Title (Only when split) */}
          {chat?.type === 'GROUP' && (
            <div className="h-14 min-h-[56px] px-4 border-b border-gray-200/50 dark:border-gray-800/50 flex items-center justify-between bg-black/[0.02] dark:bg-white/[0.02] shrink-0 print:border-none print:bg-transparent print:p-0 print:mb-3">
              <h3 className="text-sm font-bold flex items-center gap-1.5 print:text-sm print:font-bold print:uppercase print:tracking-wider print:text-black" style={{ color: theme.text }}>
                <MdChat size={18} className="text-primary print:hidden" style={{ color: theme.accent }} /> 
                <span className="print:hidden">Comments</span>
                <span className="hidden print:inline font-bold">COMMENTS</span>
              </h3>
              <button 
                onClick={() => setIsChatPaneOpen(false)}
                className="p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 text-gray-500 hover:text-gray-700 dark:hover:text-gray-300 cursor-pointer flex items-center justify-center printable-conversation-no-print"
                title="Hide Comments"
              >
                <MdKeyboardArrowRight size={22} />
              </button>
            </div>
          )}

          {/* MESSAGES AREA */}
          <div className="relative flex-1 min-h-0 print:overflow-visible print:h-auto">
            <div 
              ref={messagesContainerRef} 
              onScroll={handleMessagesScroll}
              className="h-full overflow-y-auto p-6 space-y-4 hidden-scrollbar bg-white/10 dark:bg-black/10 print:overflow-visible print:h-auto print:p-0 print:space-y-3 print:bg-transparent"
            >
              {loadingComments && messages.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full p-10 printable-conversation-no-print">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mb-3"></div>
                  <p className="text-xs font-medium text-gray-500 dark:text-gray-400">Loading comments...</p>
                </div>
              ) : commentsError && messages.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full p-8 text-center printable-conversation-no-print">
                  <div className="w-12 h-12 rounded-full bg-red-100 dark:bg-red-900/30 flex items-center justify-center text-red-500 mb-3">
                    <MdInfoOutline size={24} />
                  </div>
                  <p className="text-sm font-medium text-gray-800 dark:text-gray-200 mb-1">
                    {commentsError}
                  </p>
                  <button
                    onClick={() => fetchHistory(true)}
                    className="mt-3 px-4 py-2 rounded-xl text-white text-xs font-semibold shadow-sm hover:opacity-90 active:scale-95 transition-all flex items-center gap-1.5 cursor-pointer"
                    style={{ background: theme.accent || "#135bec" }}
                  >
                    <MdRefresh size={16} /> Retry
                  </button>
                </div>
              ) : messages.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full opacity-30 text-center print:opacity-70 print:p-4">
                  <MdChat size={64} className="mb-4 print:hidden" />
                  <p className="text-lg font-medium print:text-base print:text-gray-600">No comments yet</p>
                  <p className="text-sm print:hidden">Be the first to say hello!</p>
                </div>
              ) : (
                messages.map((msg, idx) => {
                  const isMe = isMessageFromMe(msg, user);
                  const senderName = getCommentSenderName(msg, isMe, user);
                  const canDelete = isMe || isChatAdmin;
                  return (
                    <CommentMessageItem
                      key={msg.id || idx}
                      msg={msg}
                      isMe={isMe}
                      canDelete={canDelete}
                      onDelete={handleDeleteColabMessage}
                      onRetry={handleRetryComment}
                      senderName={senderName}
                      theme={theme}
                      onOpenImage={setPreviewMedia}
                      handleDownload={handleDownloadAttachment}
                      handleView={handleViewAttachment}
                      formatTime={formatMessageTime}
                    />
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* 5-Second Undo Toast Notification for Colab Chat */}
            <MessageUndoToast
              pending={activeColabUndoToast}
              onUndo={handleUndoColabDelete}
              onDismiss={handleDismissColabToast}
              positionClass="bottom-4 left-1/2 -translate-x-1/2"
            />

            {hasNewMessagesBelow && (
              <button
                onClick={() => scrollToBottom(true)}
                className="absolute bottom-4 right-6 z-30 px-3.5 py-1.5 rounded-full text-white text-xs font-bold shadow-lg hover:scale-105 active:scale-95 transition-all flex items-center gap-1.5 cursor-pointer border border-white/20 printable-conversation-no-print"
                style={{ backgroundColor: theme?.accent || "#135bec" }}
              >
                <MdKeyboardArrowRight className="rotate-90" size={16} /> New Messages
              </button>
            )}
          </div>

          {/* INPUT AREA */}
          <div className="p-4 bg-white/40 dark:bg-gray-900/40 backdrop-blur-md border-t border-gray-200/50 dark:border-gray-800/50 shrink-0 printable-conversation-no-print">
            {/* Attachments Preview Area */}
            {selectedAttachments.length > 0 && (
              <div className="flex flex-wrap gap-2.5 mb-3 max-w-5xl mx-auto px-2 sm:px-4">
                {selectedAttachments.map((att, idx) => {
                  const meta = getFileMeta(att.name, att.type);
                  if (meta.isImage) {
                    return (
                      <div 
                        key={idx} 
                        className="relative flex flex-col rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 shadow-sm overflow-hidden w-28 sm:w-32 shrink-0 group transition-all"
                      >
                        <div className="w-full h-20 bg-gray-100 dark:bg-gray-900 flex items-center justify-center overflow-hidden">
                          <img 
                            src={att.url || att.content} 
                            alt={att.name} 
                            className="w-full h-full object-cover" 
                          />
                        </div>
                        <div className="flex items-center justify-between px-2 py-1.5 gap-1 bg-white/95 dark:bg-gray-800/95 border-t border-gray-100 dark:border-gray-700">
                          <span className="text-[11px] font-medium text-gray-700 dark:text-gray-300 truncate" title={att.name}>
                            {att.name}
                          </span>
                          <button 
                            type="button"
                            onClick={() => removeAttachment(idx)}
                            className="p-1 rounded-full text-gray-400 hover:text-red-500 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors shrink-0"
                            title="Remove attachment"
                            aria-label="Remove attachment"
                          >
                            <MdClose size={14} />
                          </button>
                        </div>
                      </div>
                    );
                  }

                  const IconComp = meta.icon;
                  return (
                    <div 
                      key={idx} 
                      className="relative flex items-center gap-2.5 px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 shadow-sm max-w-[240px] sm:max-w-[280px] shrink-0 transition-all"
                    >
                      <div className={`p-2 rounded-lg shrink-0 ${meta.bg} ${meta.color}`}>
                        <IconComp size={22} />
                      </div>
                      <div className="flex flex-col min-w-0 flex-1">
                        <span className="text-xs font-semibold text-gray-800 dark:text-gray-200 truncate" title={att.name}>
                          {att.name}
                        </span>
                        <div className="flex items-center gap-1.5 text-[10px] text-gray-400 dark:text-gray-500">
                          <span className="font-semibold uppercase tracking-wider">{meta.extLabel}</span>
                          <span>•</span>
                          <span>{formatFileSize(att.size)}</span>
                        </div>
                      </div>
                      <button 
                        type="button"
                        onClick={() => removeAttachment(idx)}
                        className="p-1 rounded-full text-gray-400 hover:text-red-500 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors shrink-0"
                        title="Remove attachment"
                        aria-label="Remove attachment"
                      >
                        <MdClose size={16} />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
            
            <form onSubmit={handleSend} className="flex items-center gap-3 max-w-5xl mx-auto">
              <input 
                type="file"
                multiple
                accept="image/*,.pdf,.doc,.docx,.txt,.xls,.xlsx,.ppt,.pptx,.csv"
                className="hidden"
                ref={fileInputRef}
                onChange={handleFileSelect}
              />
              <button 
                type="button" 
                onClick={() => fileInputRef.current?.click()}
                className="p-2.5 rounded-xl text-gray-500 hover:bg-black/5 dark:hover:bg-white/5 transition-all focus:outline-none"
                title="Attach file"
              >
                <MdAttachFile size={22} className="rotate-45" />
              </button>
              <div className="relative shrink-0 flex items-center" ref={emojiPickerRef}>
                <button
                  type="button"
                  onClick={() => setShowEmojiPicker(!showEmojiPicker)}
                  className="p-2.5 rounded-xl text-gray-500 hover:bg-black/5 dark:hover:bg-white/5 transition-all focus:outline-none"
                  title="Insert Emoji"
                >
                  <MdInsertEmoticon size={22} />
                </button>
                {showEmojiPicker && (
                  <div
                    className="absolute bottom-14 -left-10 sm:left-0 z-50 bg-white dark:bg-gray-800 border shadow-2xl rounded-2xl p-3 w-[min(18rem,calc(100vw-3rem))] sm:w-72 max-w-sm"
                    style={{ borderColor: theme?.border || 'rgba(0,0,0,0.1)' }}
                  >
                    <div className="text-[10px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-wider mb-2 px-1 select-none">
                      Popular Emojis
                    </div>
                    <div className="grid grid-cols-8 gap-1 justify-items-center max-h-[min(12rem,30vh)] sm:max-h-48 overflow-y-auto overflow-x-hidden hidden-scrollbar">
                      {POPULAR_EMOJIS.map((emoji, index) => (
                        <button
                          key={index}
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => handleEmojiSelect(emoji)}
                          aria-label={`Insert ${emoji}`}
                          className="w-full h-7 min-w-0 flex items-center justify-center text-lg leading-none casbox-emoji-font rounded-lg hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer select-none border-0 bg-transparent p-0 overflow-hidden"
                        >
                          {emoji}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
              <div className="flex-1 relative">
                <input
                  ref={commentInputRef}
                  id="colab-comment-input"
                  value={newMessage}
                  onChange={handleCommentInputChange}
                  onClick={syncCommentCursorPosition}
                  onKeyUp={syncCommentCursorPosition}
                  onSelect={syncCommentCursorPosition}
                  placeholder={isSendingComment ? "Sending..." : "Type a message..."}
                  disabled={isSendingComment}
                  className="w-full pl-4 pr-12 py-3 rounded-2xl border border-gray-200/50 dark:border-gray-800/50 bg-white/80 dark:bg-gray-800/80 outline-none focus:ring-2 focus:ring-primary/30 transition-all shadow-inner text-sm disabled:opacity-60"
                  style={{ color: theme.text }}
                  spellCheck={localStorage.getItem("bnx_setting_spellingCheck") !== "false"}
                />
                <button 
                  type="submit"
                  disabled={isSendingComment || (!newMessage.trim() && selectedAttachments.length === 0)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-2 rounded-lg bg-primary text-white shadow-md disabled:opacity-30 transition-all hover:scale-105 active:scale-95 focus:outline-none flex items-center justify-center"
                  style={{ background: theme.accent }}
                  title={isSendingComment ? "Sending..." : "Send"}
                >
                  {isSendingComment ? (
                    <div className="animate-spin rounded-full h-4 w-4 border-2 border-white border-t-transparent"></div>
                  ) : (
                    <MdSend size={18} />
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>

      {/* Compose Broadcast Modal Overlay */}
      {showComposeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm animate-in fade-in duration-200 p-4">
          <div 
            className="w-full max-w-lg p-6 rounded-2xl border shadow-xl flex flex-col max-h-[85vh] overflow-hidden animate-in zoom-in-95 duration-200"
            style={{ backgroundColor: theme.cardBg, borderColor: theme.border, color: theme.text }}
          >
            {/* Modal Header */}
            <div className="flex justify-between items-center pb-3 border-b mb-4" style={{ borderColor: theme.border }}>
              <h3 className="text-lg font-bold flex items-center gap-1.5">
                <MdEmail size={20} className="text-primary" style={{ color: theme.accent }} /> New Colab Broadcast
              </h3>
              <button 
                onClick={() => setShowComposeModal(false)}
                className="p-1 rounded-full hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
              >
                <MdClose size={22} style={{ color: theme.text }} />
              </button>
            </div>

            {/* Modal Scrollable Body Form */}
            <form onSubmit={handleSendBroadcast} className="flex-1 overflow-y-auto space-y-4 pr-1 hidden-scrollbar">
              <p className="text-xs opacity-75 leading-relaxed" style={{ color: theme.subText }}>
                This broadcast will be sent directly to all {membersList.length} members of the group, and will show up in their broadcasts list.
              </p>

              {/* Template Selection Dropdown */}
              {templates.length > 0 && (
                <div className="p-3.5 bg-black/[0.02] dark:bg-white/[0.02] border border-gray-200/50 dark:border-gray-800/50 rounded-xl">
                  <label className="block text-[11px] font-bold uppercase tracking-wider mb-1.5 opacity-65 flex items-center gap-1">
                    <MdAssignment size={14} /> Quick Templates
                  </label>
                  <select
                    value={selectedTemplate}
                    onChange={(e) => handleSelectTemplate(e.target.value)}
                    className="w-full p-2 border border-gray-200 dark:border-gray-800 rounded-lg text-xs bg-white dark:bg-gray-900 text-gray-900 dark:text-white outline-none font-medium"
                  >
                    <option value="">-- Choose a template to load --</option>
                    {templates.map(t => (
                      <option key={t.id} value={t.id}>{t.name}</option>
                    ))}
                  </select>
                </div>
              )}

              {/* Subject Input */}
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider mb-1 opacity-65">
                  Subject
                </label>
                <input
                  type="text"
                  placeholder="Email subject"
                  value={emailSubject}
                  onChange={(e) => setEmailSubject(e.target.value)}
                  className="w-full p-3 border border-gray-200 dark:border-gray-800 rounded-xl text-sm bg-white dark:bg-gray-900 text-gray-900 dark:text-white placeholder-gray-400 outline-none focus:ring-1 focus:ring-primary/45 focus:border-transparent transition-all"
                  required
                />
              </div>

              {/* Body Textarea */}
              {/* Unified Message Body Input Container */}
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider mb-1 opacity-65">
                  Message Body
                </label>
                
                <div 
                  className="flex flex-col border rounded-xl overflow-hidden transition-all bg-white dark:bg-gray-900"
                  style={{ borderColor: theme.border }}
                >
                  {/* ContentEditable Div for HTML support without raw tags */}
                  <div
                    ref={emailBodyRef}
                    contentEditable
                    onInput={(e) => setEmailBody(e.currentTarget.innerHTML)}
                    placeholder="Write email content here..."
                    className="w-full p-3 bg-transparent text-gray-900 dark:text-white outline-none text-sm overflow-y-auto min-h-[160px] max-h-[240px] custom-broadcast-editable"
                    style={{ whiteSpace: "pre-wrap" }}
                  />

                  {/* Selected Attachments Chips */}
                  {broadcastAttachments.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 p-2 border-t bg-black/[0.01] dark:bg-white/[0.01]" style={{ borderColor: theme.border }}>
                      {broadcastAttachments.map((att, idx) => (
                        <div 
                          key={idx} 
                          className="flex items-center gap-1.5 px-2 py-1 bg-black/[0.03] dark:bg-white/[0.03] border rounded-lg text-[11px] font-medium"
                          style={{ borderColor: theme.border }}
                        >
                          <span className="truncate max-w-[150px]">{att.name}</span>
                          <span className="text-[9px] opacity-60">({(att.size / 1024).toFixed(0)} KB)</span>
                          <button
                            type="button"
                            onClick={() => setBroadcastAttachments(prev => prev.filter((_, i) => i !== idx))}
                            className="p-0.5 text-red-500 hover:bg-red-500/10 rounded cursor-pointer flex items-center justify-center"
                          >
                            <MdClose size={12} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Toolbar with Attach Icon */}
                  <div className="flex items-center justify-between px-3 py-2 border-t bg-black/[0.02] dark:bg-white/[0.02]" style={{ borderColor: theme.border }}>
                    <label className="flex items-center justify-center w-8 h-8 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 text-gray-500 hover:text-gray-700 dark:hover:text-gray-300 cursor-pointer transition-all" title="Attach file">
                      <MdAttachFile size={18} />
                      <input 
                        type="file" 
                        multiple 
                        onChange={handleAttachmentChange} 
                        className="hidden" 
                    />
                    </label>
                    <span className="text-[10px] text-gray-450 dark:text-gray-500 font-normal">Max 5MB per file</span>
                  </div>
                </div>
              </div>

              {/* Actions */}
              <button
                disabled={sendingEmail || membersList.length === 0}
                type="submit"
                className="w-full py-3 rounded-xl font-bold text-sm text-white shadow-md transition-all hover:scale-[1.01] active:scale-[0.99] disabled:opacity-50 flex items-center justify-center gap-1.5 cursor-pointer mt-4"
                style={{ background: theme.accent || "#135bec" }}
              >
                {sendingEmail ? "Sending Broadcast..." : "Send Broadcast"}
                <MdSend size={15} />
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Colab Info Overlay Modal (Displays group metadata, members, and adding controls) */}
      {showInfoModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div 
            className="w-full max-w-[520px] bg-white dark:bg-gray-900 rounded-2xl border border-gray-100 dark:border-gray-800 shadow-2xl flex flex-col max-h-[90vh] overflow-hidden text-left"
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between px-6 pt-6 pb-4">
              <div className="flex items-center gap-2.5">
                <MdPeople size={22} className="text-[#1a56db] dark:text-blue-500 shrink-0" />
                <h3 className="text-xl font-bold text-gray-900 dark:text-white leading-tight">
                  Colab Channel Info
                </h3>
              </div>
              <button 
                onClick={() => setShowInfoModal(false)}
                className="p-1 rounded-lg text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors cursor-pointer"
                title="Close"
              >
                <MdClose size={22} />
              </button>
            </div>

            {/* Modal Scrollable Body */}
            <div className="flex-1 overflow-y-auto px-6 pb-6 space-y-4 hidden-scrollbar">
              {/* Channel Profile Row */}
              <div className="flex items-center gap-4 py-1">
                <div className="w-14 h-14 rounded-full bg-[#1a56db] flex items-center justify-center text-white font-bold text-2xl shrink-0 shadow-sm">
                  {(chat?.name || "C").charAt(0).toUpperCase()}
                </div>
                <div className="flex-1 min-w-0">
                  {isEditingName ? (
                    <div className="flex items-center gap-1.5 mb-1">
                      <input
                        type="text"
                        value={editingName}
                        onChange={(e) => setEditingName(e.target.value)}
                        className="flex-1 px-3 py-1.5 border border-gray-300 dark:border-gray-700 rounded-lg text-sm bg-white dark:bg-gray-800 text-gray-900 dark:text-white outline-none focus:border-[#1a56db]"
                        autoFocus
                      />
                      <button 
                        type="button" 
                        onClick={handleRenameGroup} 
                        className="p-1.5 bg-[#1a56db] hover:bg-blue-700 text-white rounded-lg transition-colors cursor-pointer"
                        title="Save"
                      >
                        <MdCheck size={16} />
                      </button>
                      <button 
                        type="button" 
                        onClick={() => setIsEditingName(false)} 
                        className="p-1.5 bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700 rounded-lg transition-colors cursor-pointer"
                        title="Cancel"
                      >
                        <MdClose size={16} />
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2">
                      <h4 className="text-xl font-bold text-gray-900 dark:text-white truncate">
                        {chat?.name || "Colab Group"}
                      </h4>
                      {isCurrentUserAdmin && (
                        <button 
                          type="button"
                          onClick={() => {
                            setEditingName(chat?.name || "");
                            setIsEditingName(true);
                          }}
                          className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 transition-colors p-0.5 cursor-pointer"
                          title="Rename Colab"
                        >
                          <MdEdit size={16} />
                        </button>
                      )}
                    </div>
                  )}
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 leading-normal">
                    {chat?.description || "A collaboration channel for team messaging and email broadcasting."}
                  </p>
                </div>
              </div>

              {/* Add New Members Form Card - Restricted to Admins */}
              {isCurrentUserAdmin && (
                <form 
                  onSubmit={handleAddMembers} 
                  className="p-4 bg-[#f8fafd] dark:bg-gray-800/40 border border-gray-100 dark:border-gray-700/60 rounded-xl"
                >
                  <div className="flex items-center gap-2 mb-1">
                    <MdPersonAdd size={18} className="text-[#1a56db] dark:text-blue-400 shrink-0" />
                    <h5 className="text-sm font-bold text-gray-900 dark:text-white">
                      Add New Members
                    </h5>
                  </div>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mb-3">
                    Enter email addresses separated by commas or spaces.
                  </p>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      placeholder="alice@bnxmail.com, bob@bnxmail.com"
                      value={emailsInput}
                      onChange={(e) => setEmailsInput(e.target.value)}
                      className="flex-1 px-3.5 py-2.5 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg text-sm text-gray-800 dark:text-gray-100 placeholder-gray-400 outline-none focus:border-[#1a56db] focus:ring-1 focus:ring-[#1a56db] transition-all"
                    />
                    <button
                      type="submit"
                      disabled={addingMembers || !emailsInput.trim()}
                      className="px-6 py-2.5 bg-[#1a56db] hover:bg-blue-700 text-white text-sm font-semibold rounded-lg disabled:opacity-50 cursor-pointer shadow-xs transition-colors shrink-0"
                    >
                      {addingMembers ? "Adding..." : "Add"}
                    </button>
                  </div>
                </form>
              )}

              {/* Group Members Section Card */}
              <div className="p-4 bg-[#f8fafd] dark:bg-gray-800/40 border border-gray-100 dark:border-gray-700/60 rounded-xl">
                <div className="flex items-center gap-2 mb-3">
                  <MdPeople size={18} className="text-[#1a56db] dark:text-blue-400 shrink-0" />
                  <h5 className="text-sm font-bold text-gray-900 dark:text-white">
                    Group Members ({membersList.length})
                  </h5>
                </div>

                <div className="divide-y divide-gray-100 dark:divide-gray-700/60 max-h-56 overflow-y-auto pr-0.5">
                  {membersList.map((email, idx) => {
                    const isMe = email?.trim().toLowerCase() === user?.email?.trim().toLowerCase();
                    const memberIsAdmin = isUserAdmin(email);
                    const isTargetCreator = Boolean(chat?.creatorEmail && chat.creatorEmail.trim().toLowerCase() === email?.trim().toLowerCase());
                    const isMenuOpen = activeMemberMenu === email;

                    // Generate clean avatar color consistent with the UI
                    const avatarColor = idx === 0 
                      ? "bg-[#1a56db]" 
                      : (idx % 2 === 1 ? "bg-[#8b5cf6]" : "bg-[#0ea5e9]");

                    return (
                      <div key={idx} className="py-2.5 flex items-center justify-between text-sm relative">
                        <div className="flex items-center gap-3 min-w-0 mr-2">
                          <div className={`w-8 h-8 rounded-full ${avatarColor} flex items-center justify-center font-bold text-white text-sm shrink-0 shadow-2xs`}>
                            {email.charAt(0).toUpperCase()}
                          </div>
                          <span className="text-sm font-medium text-gray-800 dark:text-gray-200 truncate">
                            {email}
                          </span>
                        </div>

                        <div className="flex items-center gap-2 shrink-0 relative">
                          {isMe && (
                            <span className="px-2.5 py-1 rounded-md text-xs font-medium bg-[#eff6ff] dark:bg-blue-900/30 text-[#2563eb] dark:text-blue-400 border border-[#dbeafe] dark:border-blue-800/50">
                              Me
                            </span>
                          )}
                          {memberIsAdmin ? (
                            <span className="px-2.5 py-1 rounded-md text-xs font-medium bg-[#fff7ed] dark:bg-amber-900/30 text-[#ea580c] dark:text-amber-400 border border-[#ffedd5] dark:border-amber-800/50">
                              Admin
                            </span>
                          ) : (
                            <span className="px-2.5 py-1 rounded-md text-xs font-medium bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400 border border-gray-200 dark:border-gray-700">
                              Member
                            </span>
                          )}

                          {/* Role Management Dropdown - Only available to Admins, hidden for self and creator */}
                          {isCurrentUserAdmin && !isMe && !isTargetCreator && (
                            <div className="relative">
                              <button
                                type="button"
                                onClick={() => setActiveMemberMenu(isMenuOpen ? null : email)}
                                disabled={updatingRoleFor === email}
                                className="text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 p-1 rounded-md hover:bg-gray-100 dark:hover:bg-gray-700/50 transition-colors cursor-pointer"
                                title="Manage Member"
                              >
                                <MdMoreVert size={18} />
                              </button>

                              {isMenuOpen && (
                                <div 
                                  ref={memberMenuRef}
                                  className="absolute right-0 top-full mt-1 w-40 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-xl z-50 py-1 text-xs animate-in fade-in duration-150"
                                >
                                  {/* 1. Make Admin / Make Member first */}
                                  {memberIsAdmin ? (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setActiveMemberMenu(null);
                                        setDemoteModalUser(email);
                                      }}
                                      className="w-full text-left px-3 py-2 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700/60 flex items-center gap-2 cursor-pointer transition-colors"
                                    >
                                      <MdPersonOutline size={15} className="text-gray-500" />
                                      Make Member
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setActiveMemberMenu(null);
                                        setPromotionError(null);
                                        setPromotionModalUser(email);
                                      }}
                                      className="w-full text-left px-3 py-2 text-[#1a56db] dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 flex items-center gap-2 cursor-pointer font-medium transition-colors"
                                    >
                                      <MdAdminPanelSettings size={15} className="text-[#1a56db] dark:text-blue-400" />
                                      Make Admin
                                    </button>
                                  )}

                                  {/* Divider */}
                                  <div className="my-1 border-t border-gray-100 dark:border-gray-700/60" />

                                  {/* 2. Remove Member option directly below Make Admin */}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setActiveMemberMenu(null);
                                      setRemoveMemberError(null);
                                      setRemoveMemberModalUser(email);
                                    }}
                                    className="w-full text-left px-3 py-2 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 flex items-center gap-2 cursor-pointer font-medium transition-colors"
                                  >
                                    <MdDeleteOutline size={15} className="text-red-500 dark:text-red-400" />
                                    Remove Member
                                  </button>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Bottom Actions */}
              {chat?.type === 'GROUP' && (
                <div className="pt-2 flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={handleLeaveGroup}
                    className="px-5 py-2.5 border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-200 text-sm font-medium rounded-lg transition-colors cursor-pointer"
                  >
                    Leave Colab
                  </button>
                  {isCurrentUserAdmin && (
                    <button
                      type="button"
                      onClick={handleDeleteGroup}
                      className="px-5 py-2.5 bg-[#dc2626] hover:bg-red-700 text-white text-sm font-semibold rounded-lg shadow-xs transition-colors cursor-pointer"
                    >
                      Delete Colab
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Promote Member to Admin Custom Confirmation Modal */}
      {promotionModalUser && (
        <div 
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-200"
          onClick={() => !isPromoting && setPromotionModalUser(null)}
        >
          <div 
            className="bg-white dark:bg-gray-800 rounded-2xl shadow-2xl border border-gray-100 dark:border-gray-700 max-w-md w-full overflow-hidden p-6 relative animate-in zoom-in-95 duration-200 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Top Close Button */}
            <button
              type="button"
              onClick={() => !isPromoting && setPromotionModalUser(null)}
              disabled={isPromoting}
              className="absolute top-4 right-4 p-1.5 rounded-lg text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors cursor-pointer disabled:opacity-50"
              title="Close"
            >
              <MdClose size={20} />
            </button>

            {/* Blue Shield Icon */}
            <div className="w-14 h-14 rounded-full bg-[#eff6ff] dark:bg-blue-900/30 text-[#1a56db] dark:text-blue-400 flex items-center justify-center mx-auto mb-4 shadow-2xs">
              <MdAdminPanelSettings size={32} />
            </div>

            {/* Heading */}
            <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-2">
              Promote Member to Admin?
            </h3>

            {/* Selected Member Email */}
            <div className="inline-block max-w-full px-3.5 py-1.5 rounded-lg bg-gray-50 dark:bg-gray-700/50 border border-gray-200 dark:border-gray-600 text-xs font-semibold text-gray-800 dark:text-gray-200 truncate mb-3">
              {promotionModalUser}
            </div>

            {/* Supporting Text */}
            <p className="text-sm text-gray-600 dark:text-gray-300 mb-4 leading-relaxed">
              This member will receive admin permissions for this Colab group.
            </p>

            {/* Admin Permissions Information Section */}
            <div className="p-3.5 rounded-xl bg-[#f8fafd] dark:bg-gray-900/40 border border-blue-100 dark:border-blue-900/40 text-left mb-6">
              <div className="flex items-start gap-2.5">
                <MdInfoOutline size={18} className="text-[#1a56db] dark:text-blue-400 shrink-0 mt-0.5" />
                <div className="text-xs text-gray-600 dark:text-gray-300 leading-normal space-y-1">
                  <p className="font-semibold text-gray-800 dark:text-gray-100">
                    Admin Permissions:
                  </p>
                  <ul className="list-disc list-inside space-y-0.5 text-gray-500 dark:text-gray-400">
                    <li>Can add new members to this group and manage member roles</li>
                    <li>Can view all group TDocs and send professional broadcasts</li>
                  </ul>
                </div>
              </div>
            </div>

            {/* Inline Error Message on Failure */}
            {promotionError && (
              <div className="mb-4 p-2.5 rounded-lg bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-800 text-xs text-red-600 dark:text-red-400 font-medium text-left">
                {promotionError}
              </div>
            )}

            {/* Bottom Actions */}
            <div className="flex items-center justify-end gap-3 pt-1">
              <button
                type="button"
                onClick={() => setPromotionModalUser(null)}
                disabled={isPromoting}
                className="w-1/2 py-2.5 px-4 rounded-xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-200 text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmPromotion}
                disabled={isPromoting}
                className="w-1/2 py-2.5 px-4 rounded-xl bg-[#1a56db] hover:bg-blue-700 text-white text-sm font-semibold shadow-xs transition-colors cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {isPromoting ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>Promoting...</span>
                  </>
                ) : (
                  "Confirm Promotion"
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Demote Admin to Member Custom Confirmation Modal */}
      {demoteModalUser && (
        <div 
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-200"
          onClick={() => !isDemoting && setDemoteModalUser(null)}
        >
          <div 
            className="bg-white dark:bg-gray-800 rounded-2xl shadow-2xl border border-gray-100 dark:border-gray-700 max-w-md w-full overflow-hidden p-6 relative animate-in zoom-in-95 duration-200 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Top Close Button */}
            <button
              type="button"
              onClick={() => !isDemoting && setDemoteModalUser(null)}
              disabled={isDemoting}
              className="absolute top-4 right-4 p-1.5 rounded-lg text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors cursor-pointer disabled:opacity-50"
              title="Close"
            >
              <MdClose size={20} />
            </button>

            {/* Neutral Member Icon */}
            <div className="w-14 h-14 rounded-full bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 flex items-center justify-center mx-auto mb-4 shadow-2xs">
              <MdPersonOutline size={30} />
            </div>

            {/* Heading */}
            <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-2">
              Change Admin to Member?
            </h3>

            {/* Selected Member Email */}
            <div className="inline-block max-w-full px-3.5 py-1.5 rounded-lg bg-gray-50 dark:bg-gray-700/50 border border-gray-200 dark:border-gray-600 text-xs font-semibold text-gray-800 dark:text-gray-200 truncate mb-3">
              {demoteModalUser}
            </div>

            {/* Supporting Text */}
            <p className="text-sm text-gray-600 dark:text-gray-300 mb-6 leading-relaxed">
              This user will be changed to a regular Member. Their TDocs access will be restricted to their own documents.
            </p>

            {/* Bottom Actions */}
            <div className="flex items-center justify-end gap-3 pt-1">
              <button
                type="button"
                onClick={() => setDemoteModalUser(null)}
                disabled={isDemoting}
                className="w-1/2 py-2.5 px-4 rounded-xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-200 text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDemote}
                disabled={isDemoting}
                className="w-1/2 py-2.5 px-4 rounded-xl bg-gray-700 hover:bg-gray-800 text-white text-sm font-semibold shadow-xs transition-colors cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {isDemoting ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>Updating...</span>
                  </>
                ) : (
                  "Change to Member"
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Remove Member Custom Confirmation Modal */}
      {removeMemberModalUser && (
        <div 
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-200"
          onClick={() => !isRemovingMember && setRemoveMemberModalUser(null)}
        >
          <div 
            className="bg-white dark:bg-gray-800 rounded-2xl shadow-2xl border border-gray-100 dark:border-gray-700 max-w-md w-full overflow-hidden p-6 relative animate-in zoom-in-95 duration-200 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Top Close Button */}
            <button
              type="button"
              onClick={() => !isRemovingMember && setRemoveMemberModalUser(null)}
              disabled={isRemovingMember}
              className="absolute top-4 right-4 p-1.5 rounded-lg text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors cursor-pointer disabled:opacity-50"
              title="Close"
            >
              <MdClose size={20} />
            </button>

            {/* Red Trash Icon */}
            <div className="w-14 h-14 rounded-full bg-red-50 dark:bg-red-900/30 text-red-600 dark:text-red-400 flex items-center justify-center mx-auto mb-4 shadow-2xs">
              <MdDeleteOutline size={30} />
            </div>

            {/* Heading */}
            <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-2">
              Remove Member?
            </h3>

            {/* Selected Member Email */}
            <div className="inline-block max-w-full px-3.5 py-1.5 rounded-lg bg-gray-50 dark:bg-gray-700/50 border border-gray-200 dark:border-gray-600 text-xs font-semibold text-gray-800 dark:text-gray-200 truncate mb-3">
              {removeMemberModalUser}
            </div>

            {/* Message */}
            <p className="text-sm text-gray-600 dark:text-gray-300 mb-6 leading-relaxed">
              Are you sure you want to remove this member from the Colab group?
            </p>

            {/* Inline Error Message on Failure */}
            {removeMemberError && (
              <div className="mb-4 p-2.5 rounded-lg bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-800 text-xs text-red-600 dark:text-red-400 font-medium text-left">
                {removeMemberError}
              </div>
            )}

            {/* Bottom Actions */}
            <div className="flex items-center justify-end gap-3 pt-1">
              <button
                type="button"
                onClick={() => setRemoveMemberModalUser(null)}
                disabled={isRemovingMember}
                className="w-1/2 py-2.5 px-4 rounded-xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-200 text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmRemoveMember}
                disabled={isRemovingMember}
                className="w-1/2 py-2.5 px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-semibold shadow-xs transition-colors cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {isRemovingMember ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>Removing...</span>
                  </>
                ) : (
                  "Remove Member"
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Lightbox Image Preview Modal */}
      {previewMedia && (
        <div 
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setPreviewMedia(null)}
        >
          <div 
            className="relative max-w-4xl max-h-[90vh] bg-white dark:bg-gray-900 rounded-2xl shadow-2xl overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-gray-200 dark:border-gray-800">
              <span className="text-sm font-semibold truncate text-gray-800 dark:text-gray-200">
                {previewMedia.fileName || previewMedia.name}
              </span>
              <div className="flex items-center gap-2">
                <button 
                  type="button"
                  onClick={() => handleDownloadAttachment(previewMedia)} 
                  className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-600 dark:text-gray-300 transition-colors"
                  title="Download"
                >
                  <MdFileDownload size={18} />
                </button>
                <button 
                  type="button"
                  onClick={() => setPreviewMedia(null)} 
                  className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-600 dark:text-gray-300 transition-colors"
                  title="Close"
                >
                  <MdClose size={18} />
                </button>
              </div>
            </div>
            <div className="flex-1 flex items-center justify-center p-2 bg-black/5 dark:bg-black/40 overflow-hidden">
              <img 
                src={previewMedia.fileUrl || previewMedia.url || previewMedia.content} 
                alt={previewMedia.fileName || previewMedia.name} 
                className="max-h-[75vh] max-w-full object-contain rounded-lg" 
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ChatRoom;
