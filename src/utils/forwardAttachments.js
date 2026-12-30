import { mailAPI } from "../services/api";
import { getInMemoryFile, storeInMemoryFile } from "./draftAttachmentStorage";

export const getAttachmentFileName = (att) => {
  if (!att) return "";
  if (typeof att === "string") return att.trim();
  return String(att.fileName || att.name || "").trim();
};

export const getMimeType = (fileName) => {
  if (!fileName || typeof fileName !== "string") return "application/octet-stream";
  const ext = fileName.split(".").pop().toLowerCase();
  switch (ext) {
    case "pdf":
      return "application/pdf";
    case "png":
      return "image/png";
    case "jpg":
    case "jpeg":
      return "image/jpeg";
    case "gif":
      return "image/gif";
    case "webp":
      return "image/webp";
    case "bmp":
      return "image/bmp";
    case "svg":
      return "image/svg+xml";
    case "doc":
      return "application/msword";
    case "docx":
      return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    case "xls":
      return "application/vnd.ms-excel";
    case "xlsx":
      return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    case "ppt":
      return "application/vnd.ms-powerpoint";
    case "pptx":
      return "application/vnd.openxmlformats-officedocument.presentationml.presentation";
    case "zip":
      return "application/zip";
    case "rar":
      return "application/vnd.rar";
    case "7z":
      return "application/x-7z-compressed";
    case "tar":
      return "application/x-tar";
    case "gz":
      return "application/gzip";
    case "txt":
      return "text/plain";
    case "csv":
      return "text/csv";
    case "json":
      return "application/json";
    case "mp4":
    case "m4v":
      return "video/mp4";
    case "mov":
      return "video/quicktime";
    case "avi":
      return "video/x-msvideo";
    case "webm":
      return "video/webm";
    case "mkv":
      return "video/x-matroska";
    case "3gp":
      return "video/3gpp";
    case "wmv":
      return "video/x-ms-wmv";
    case "flv":
      return "video/x-flv";
    case "ogv":
      return "video/ogg";
    case "mp3":
      return "audio/mpeg";
    case "wav":
      return "audio/wav";
    case "ogg":
      return "audio/ogg";
    case "m4a":
      return "audio/mp4";
    case "html":
    case "htm":
      return "text/html";
    default:
      return "application/octet-stream";
  }
};

export const isImageFileName = (fileName) => {
  if (!fileName || typeof fileName !== "string") return false;
  return /\.(png|jpe?g|gif|webp|bmp|svg)$/i.test(fileName.trim());
};

export const isVideoFileName = (fileName) => {
  if (!fileName || typeof fileName !== "string") return false;
  return /\.(mp4|mov|avi|webm|mkv|m4v|3gp|wmv|flv|ogv)$/i.test(fileName.trim());
};

export const prepareUploadFile = (file) => {
  if (!file || typeof File === "undefined" || !(file instanceof Blob)) return file;
  const name = file.name || `attachment_${Date.now()}`;
  const currentType = String(file.type || "").trim().toLowerCase();
  if (currentType && currentType !== "application/octet-stream") {
    return file;
  }
  const inferred = getMimeType(name);
  if (inferred && inferred !== "application/octet-stream") {
    try {
      return new File([file], name, {
        type: inferred,
        lastModified: file.lastModified || Date.now(),
      });
    } catch {
      return file;
    }
  }
  return file;
};

export const isDuplicateAttachment = (attachmentsList, file) => {
  if (!Array.isArray(attachmentsList) || !file) return false;
  const targetName = String(file.name || file.fileName || "").trim().toLowerCase();
  const targetSize = Number(file.size || 0);
  if (!targetName) return false;
  return attachmentsList.some((att) => {
    if (!att || att.uploadError) return false;
    const attName = getAttachmentFileName(att).toLowerCase();
    const attSize = Number(att.size || att.rawFile?.size || 0);
    return attName === targetName && (targetSize === 0 || attSize === 0 || attSize === targetSize);
  });
};

export const MAX_DB_DRAFT_SUBJECT_LENGTH = 250;

export const clampDraftSubject = (subject, fallback = "(No Subject)") => {
  const raw = typeof subject === "string" ? subject.trim() : "";
  const resolved = raw || fallback;
  return resolved.length > MAX_DB_DRAFT_SUBJECT_LENGTH
    ? resolved.slice(0, MAX_DB_DRAFT_SUBJECT_LENGTH)
    : resolved;
};

export const isStaleDraftError = (err) => {
  const status = err?.response?.status;
  if (status === 404) return true;
  const respData = err?.response?.data;
  const msg = String(
    (respData && typeof respData === "object"
      ? (respData.message || respData.error || "")
      : (typeof respData === "string" ? respData : "")) ||
    err?.message ||
    ""
  ).toLowerCase();
  if ((status === 400 || status === 403) && /draft not found|permission to modify this draft|invalid draft/.test(msg)) {
    return true;
  }
  return false;
};

const formatBytesShort = (bytes) => {
  const num = Number(bytes || 0);
  if (!Number.isFinite(num) || num <= 0) return "";
  if (num >= 1024 * 1024) return `${(num / (1024 * 1024)).toFixed(1)} MB`;
  if (num >= 1024) return `${Math.max(1, Math.round(num / 1024))} KB`;
  return `${num} B`;
};

export const uploadDraftAttachmentFile = async (draftId, file, { signal, onProgress } = {}) => {
  if (!draftId) {
    throw new Error("Missing draft ID for attachment upload");
  }
  const preparedFile = prepareUploadFile(file);
  if (preparedFile && Number(preparedFile.size) === 0) {
    throw new Error(`Cannot upload empty file "${preparedFile.name}".`);
  }
  const fileForm = new FormData();
  fileForm.append("file", preparedFile, preparedFile.name);

  const uploadRes = await mailAPI.uploadDraftAttachment(draftId, fileForm, {
    signal,
    onUploadProgress: (progressEvt) => {
      const totalBytes = progressEvt?.total || preparedFile.size || 0;
      if (totalBytes > 0 && typeof onProgress === "function") {
        const pct = Math.min(99, Math.max(1, Math.round((progressEvt.loaded * 100) / totalBytes)));
        onProgress(pct, progressEvt);
      }
    },
  });

  if (!uploadRes.data?.success || !uploadRes.data?.data) {
    throw new Error(uploadRes.data?.message || `Failed to upload ${preparedFile.name}`);
  }

  const info = uploadRes.data.data;
  const storedName = info.fileName || preparedFile.name;
  if (!info.filePath) {
    throw new Error(`Upload succeeded without server path for ${storedName}`);
  }
  if (preparedFile instanceof Blob) {
    storeInMemoryFile(storedName, preparedFile);
  }

  return {
    preparedFile,
    info,
    storedName,
    size: typeof info.size === "number" && info.size > 0 ? info.size : (preparedFile.size || 0),
  };
};

export const uploadDraftAttachmentWithRecovery = async ({
  file,
  ensureDraftId,
  invalidateDraftId,
  signal,
  onProgress,
  isAborted,
}) => {
  let activeDraftId = await ensureDraftId();
  if (typeof isAborted === "function" && isAborted()) {
    return { aborted: true, activeDraftId };
  }
  try {
    const result = await uploadDraftAttachmentFile(activeDraftId, file, { signal, onProgress });
    return { ...result, activeDraftId, aborted: false };
  } catch (err) {
    const isCanceled = err?.name === "CanceledError" || err?.code === "ERR_CANCELED" || err?.message === "canceled";
    if (!isCanceled && !(typeof isAborted === "function" && isAborted()) && isStaleDraftError(err) && typeof invalidateDraftId === "function") {
      invalidateDraftId(activeDraftId);
      activeDraftId = await ensureDraftId({ forceNew: true });
      if (typeof isAborted === "function" && isAborted()) {
        return { aborted: true, activeDraftId };
      }
      const retryResult = await uploadDraftAttachmentFile(activeDraftId, file, { signal, onProgress });
      return { ...retryResult, activeDraftId, aborted: false };
    }
    err._draftIdAttempted = activeDraftId;
    throw err;
  }
};

export const formatUploadErrorMessage = (err, fileName = "file", fileSize = 0) => {
  const status = err?.response?.status;
  const respData = err?.response?.data;
  const backendMsg =
    respData && typeof respData === "object"
      ? (respData.message || respData.error || respData.details || "")
      : (typeof respData === "string" ? respData.slice(0, 200).trim() : "");

  if (status === 413 || /maxuploadsizeexceeded|size limit|too large|entity too large/i.test(`${backendMsg} ${err?.message || ""}`)) {
    return `"${fileName}" exceeds the server upload size limit.`;
  }
  if (status === 415 || /unsupported media|unsupported file|file type/i.test(backendMsg)) {
    return backendMsg || `"${fileName}" format is not supported by the server.`;
  }
  if (status === 401 || status === 403) {
    return backendMsg || `Permission or session error while uploading "${fileName}".`;
  }
  if (isStaleDraftError(err)) {
    return backendMsg || `Draft session expired while uploading "${fileName}". Please retry.`;
  }
  if (err?.code === "ECONNABORTED" || /timeout/i.test(err?.message || "")) {
    return `Upload timed out for "${fileName}". Check your connection or try a smaller file.`;
  }
  if (err?.code === "ERR_NETWORK_OFFLINE" || err?.code === "ERR_NETWORK" || err?.message === "Network Error") {
    return `Network error while uploading "${fileName}". Check your internet connection and retry.`;
  }
  if (status >= 500) {
    const numericSize = Number(fileSize || 0);
    const sizeLabel = formatBytesShort(numericSize);
    if (numericSize > 10 * 1024 * 1024) {
      return `Server error (${status}) uploading "${fileName}" (${sizeLabel}): file likely exceeds the backend multipart upload limit or failed server processing.`;
    }
    return backendMsg
      ? `Server error (${status}) while uploading "${fileName}": ${backendMsg}`
      : `Server error (${status}) while uploading "${fileName}". Please try again.`;
  }
  if (backendMsg && typeof backendMsg === "string") {
    return backendMsg;
  }
  return err?.message || `Failed to upload "${fileName}".`;
};

export const getForwardableAttachmentNames = (originalEmail) => {
  if (!originalEmail || !Array.isArray(originalEmail.attachments)) return [];
  const fromLower = String(originalEmail.from || originalEmail.senderEmail || "").toLowerCase();
  const isBounce = fromLower.includes("mailer-daemon") || fromLower.includes("postmaster");
  const seen = new Set();
  const result = [];
  for (const item of originalEmail.attachments) {
    const fileName = getAttachmentFileName(item);
    if (!fileName) continue;
    if (isBounce && (fileName === "delivery_status.txt" || fileName === "original_message.eml")) {
      continue;
    }
    const key = fileName.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(fileName);
  }
  return result;
};

export const resolveEmailFolderForAttachment = (emailObj, fallbackFolder = "INBOX") => {
  if (!emailObj) return fallbackFolder || "INBOX";
  if (emailObj.folderName) return emailObj.folderName;
  const raw = String(fallbackFolder || "INBOX").toUpperCase();
  if (raw === "SENT") return "Sent";
  if (raw === "TRASH" || raw === "DELETED") return "Trash";
  if (raw === "SPAM") return "Spam";
  if (raw === "ARCHIVE") return "Archive";
  if (raw === "SNOOZED") return "Snoozed";
  if (raw === "DRAFT" || raw === "DRAFTS") return "Drafts";
  return "INBOX";
};

export const fetchOriginalAttachmentFile = async (originalEmail, fileName, fallbackFolder = "INBOX") => {
  const cleanName = getAttachmentFileName(fileName);
  if (!cleanName) {
    throw new Error("Missing attachment filename");
  }
  const mime = getMimeType(cleanName);
  const uid = originalEmail?.uid ?? originalEmail?.id;
  const folder = resolveEmailFolderForAttachment(originalEmail, fallbackFolder);

  const cachedBlob = (originalEmail?.isPendingUndo || originalEmail?.status === "PENDING_UNDO")
    ? getInMemoryFile(cleanName)
    : null;

  let blob = null;
  if (cachedBlob instanceof Blob && cachedBlob.size > 0) {
    blob = cachedBlob;
  } else if (uid !== undefined && uid !== null && String(uid) !== "") {
    try {
      const res = await mailAPI.downloadAttachment(uid, cleanName, folder);
      const rawData = res?.data;
      if (rawData instanceof Blob) {
        blob = rawData.type ? rawData : new Blob([rawData], { type: mime });
      } else if (rawData) {
        blob = new Blob([rawData], { type: mime });
      }
    } catch (dlErr) {
      const memFallback = getInMemoryFile(cleanName);
      if (memFallback instanceof Blob && memFallback.size > 0) {
        blob = memFallback;
      } else {
        throw dlErr;
      }
    }
  } else {
    const memFallback = getInMemoryFile(cleanName);
    if (memFallback instanceof Blob && memFallback.size > 0) {
      blob = memFallback;
    }
  }

  if (!(blob instanceof Blob)) {
    throw new Error(`Could not load original attachment "${cleanName}"`);
  }

  storeInMemoryFile(cleanName, blob);
  if (typeof File !== "undefined") {
    return new File([blob], cleanName, { type: blob.type || mime });
  }
  return blob;
};

export const buildCleanAttachmentsPayload = (attachmentsList) => {
  if (!Array.isArray(attachmentsList)) return [];
  const seen = new Set();
  const clean = [];
  for (const att of attachmentsList) {
    if (!att || att.uploading || att.uploadError) continue;
    const fileName = getAttachmentFileName(att);
    const filePath = String(att.filePath || "").trim();
    if (!fileName || !filePath) continue;
    const dedupeKey = `${fileName}::${filePath}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    clean.push({
      fileName,
      filePath,
      thumbnailPath: att.thumbnailPath || "",
      size: Number(att.size) || 0,
    });
  }
  return clean;
};

export const hasIncompleteOrMissingServerPath = (att) => {
  if (!att || att.uploading || att.uploadError) return false;
  return !String(att.filePath || "").trim();
};

export const MAX_ATTACHMENT_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB per file (backend multipart limit)
export const MAX_TOTAL_ATTACHMENTS_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB total per email

export const validateSingleAttachmentFile = (file, existingAttachments = [], pendingValidFiles = []) => {
  if (!file) return { valid: false, error: "Invalid file selected." };
  const fileName = file.name || "file";
  const fileSize = Number(file.size || 0);

  if (fileSize > MAX_ATTACHMENT_FILE_SIZE_BYTES) {
    const sizeLabel = formatBytesShort(fileSize);
    return {
      valid: false,
      error: `"${fileName}" (${sizeLabel}) exceeds the 10 MB maximum file size limit.`,
    };
  }

  const existingTotal = (Array.isArray(existingAttachments) ? existingAttachments : []).reduce(
    (sum, att) => sum + Number(att?.size || att?.rawFile?.size || 0),
    0
  );
  const pendingTotal = (Array.isArray(pendingValidFiles) ? pendingValidFiles : []).reduce(
    (sum, f) => sum + Number(f?.size || 0),
    0
  );

  if (existingTotal + pendingTotal + fileSize > MAX_TOTAL_ATTACHMENTS_SIZE_BYTES) {
    return {
      valid: false,
      error: `"${fileName}" cannot be attached because total attachments exceed the 25 MB email limit.`,
    };
  }

  return { valid: true, error: null };
};

export const validateAttachmentFiles = (files, existingAttachments = []) => {
  const validFiles = [];
  const errors = [];

  for (const file of Array.isArray(files) ? files : []) {
    const result = validateSingleAttachmentFile(file, existingAttachments, validFiles);
    if (result.valid) {
      validFiles.push(file);
    } else if (result.error) {
      errors.push({ file, message: result.error });
    }
  }

  return { validFiles, errors };
};
