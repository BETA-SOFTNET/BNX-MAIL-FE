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
