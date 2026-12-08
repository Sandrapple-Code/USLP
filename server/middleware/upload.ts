import multer from 'multer';
import path from 'path';

const storage = multer.memoryStorage();

const ALLOWED_DOCUMENT_EXTS = new Set(['.pdf', '.txt', '.md', '.doc', '.docx']);
const ALLOWED_SPREADSHEET_EXTS = new Set(['.csv', '.xlsx', '.xls']);
const ALLOWED_MEDIA_EXTS = new Set(['.mp4', '.webm', '.mov', '.mp3', '.wav', '.m4a', '.ogg']);
const ALLOWED_SUBMISSION_EXTS = new Set(['.pdf', '.zip', '.docx', '.xlsx', '.txt', '.png', '.jpg', '.jpeg']);

function makeFilter(allowedExts: Set<string>, label: string): multer.Options['fileFilter'] {
  return (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!allowedExts.has(ext)) {
      cb(
        new Error(
          `Unsupported ${label} file format "${ext || 'unknown'}". Allowed: ${Array.from(allowedExts).join(', ')}`
        )
      );
      return;
    }
    cb(null, true);
  };
}

export const uploadDocumentFile = multer({
  storage,
  limits: { fileSize: 25 * 1024 * 1024 }, // 25 MB
  fileFilter: makeFilter(ALLOWED_DOCUMENT_EXTS, 'document'),
});

export const uploadSpreadsheetFile = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB
  fileFilter: makeFilter(ALLOWED_SPREADSHEET_EXTS, 'spreadsheet'),
});

export const uploadLectureMediaFile = multer({
  storage,
  limits: { fileSize: 100 * 1024 * 1024 }, // 100 MB
  fileFilter: makeFilter(ALLOWED_MEDIA_EXTS, 'lecture media'),
});

export const uploadSubmissionFile = multer({
  storage,
  limits: { fileSize: 25 * 1024 * 1024 }, // 25 MB
  fileFilter: makeFilter(ALLOWED_SUBMISSION_EXTS, 'submission'),
});
