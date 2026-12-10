import path from 'path';
import { RecursiveCharacterTextSplitter } from '@langchain/textsplitters';
import WordExtractor from 'word-extractor';
import { toFile } from 'groq-sdk';
import { getSupabaseAdmin } from '../config/supabase.ts';
import { GROQ_TRANSCRIBE_MODEL, getGroqClient } from '../config/groq.ts';
import { embedTexts } from '../config/localEmbeddings.ts';
import { downloadFromSupabaseStorage } from './storageService.ts';

export type ProcessingStatus =
  | 'Uploaded'
  | 'Processing'
  | 'Transcription in progress'
  | 'Extracting text'
  | 'Generating embeddings'
  | 'Indexed successfully'
  | 'Failed';

interface TranscriptSegment {
  segmentIndex: number;
  startSec: number;
  endSec: number;
  text: string;
}

const textSplitter = new RecursiveCharacterTextSplitter({
  chunkSize: 900,
  chunkOverlap: 160,
  separators: ['\n\n', '\n', '. ', '? ', '! ', ' ', ''],
});

async function updateDocumentStatus(
  documentId: string,
  status: ProcessingStatus,
  extra: { errorMessage?: string | null; chunkCount?: number } = {}
) {
  const admin = getSupabaseAdmin();
  if (!admin) return;
  await admin
    .from('documents')
    .update({
      processing_status: status,
      error_message: extra.errorMessage !== undefined ? extra.errorMessage : null,
      ...(extra.chunkCount !== undefined ? { chunk_count: extra.chunkCount } : {}),
      updated_at: new Date().toISOString(),
    })
    .eq('id', documentId);
}

function cleanExtractedText(raw: string): string {
  return raw
    .replace(/\r\n/g, '\n')
    .replace(/\u0000/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

async function extractPdfText(buffer: Buffer): Promise<string> {
  // Dynamically import pdf-parse to support both v2 (PDFParse class) and v1 (default function)
  const mod = (await import('pdf-parse')) as unknown as {
    PDFParse?: new (opts: { data: Uint8Array | Buffer }) => {
      getText: () => Promise<{ text: string }>;
      destroy?: () => Promise<void>;
    };
    default?: (buf: Buffer) => Promise<{ text: string }>;
  };

  if (typeof mod.PDFParse === 'function') {
    const parser = new mod.PDFParse({ data: new Uint8Array(buffer) });
    try {
      const result = await parser.getText();
      return cleanExtractedText(result.text ?? '');
    } finally {
      if (typeof parser.destroy === 'function') {
        await parser.destroy();
      }
    }
  }

  if (typeof mod.default === 'function') {
    const result = await mod.default(buffer);
    return cleanExtractedText(result.text ?? '');
  }

  throw new Error('PDF parser library could not be initialized.');
}

async function extractWordText(buffer: Buffer): Promise<string> {
  const document = await new WordExtractor().extract(buffer);
  return cleanExtractedText(document.getBody());
}

function parseTimestampToSec(mmss: string): number {
  const parts = mmss.split(':').map((p) => Number(p) || 0);
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return parts[0] ?? 0;
}

function parseTimestampedTranscript(rawTranscript: string): TranscriptSegment[] {
  const lines = rawTranscript
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const segments: TranscriptSegment[] = [];
  const tsRegex = /^\[?(\d{1,2}:\d{2}(?::\d{2})?)\]?\s*[-–:]?\s*(.+)$/;

  lines.forEach((line, idx) => {
    const match = line.match(tsRegex);
    if (match) {
      const startSec = parseTimestampToSec(match[1]);
      segments.push({
        segmentIndex: segments.length,
        startSec,
        endSec: startSec + 45,
        text: match[2].trim(),
      });
    } else if (segments.length > 0) {
      segments[segments.length - 1].text += ` ${line}`;
    } else {
      segments.push({
        segmentIndex: idx,
        startSec: idx * 30,
        endSec: (idx + 1) * 30,
        text: line,
      });
    }
  });

  // Backfill endSec from next segment start
  for (let i = 0; i < segments.length - 1; i++) {
    segments[i].endSec = Math.max(segments[i].startSec + 5, segments[i + 1].startSec);
  }
  return segments;
}

async function transcribeLectureMedia(buffer: Buffer, mimeType: string): Promise<string> {
  const groq = getGroqClient();
  if (!groq) {
    throw new Error('GROQ_API_KEY is not configured; speech-to-text transcription cannot run.');
  }

  if (buffer.byteLength > 25 * 1024 * 1024) {
    throw new Error(
      'Uploaded audio/video exceeds Groq transcription\'s 25 MB file limit. Please upload a compressed audio track or attach a timestamped transcript.'
    );
  }

  const normalizedMime = mimeType.startsWith('audio/') || mimeType.startsWith('video/')
    ? mimeType
    : 'audio/mpeg';
  const knownExtensions: Record<string, string> = {
    'audio/mpeg': 'mp3',
    'audio/mp3': 'mp3',
    'audio/wav': 'wav',
    'audio/x-wav': 'wav',
    'audio/mp4': 'm4a',
    'audio/webm': 'webm',
    'audio/ogg': 'ogg',
    'video/mp4': 'mp4',
    'video/webm': 'webm',
    'video/quicktime': 'mov',
  };
  const extension = knownExtensions[normalizedMime] ?? 'mp3';
  const filename = `lecture.${extension}`;
  const file = await toFile(buffer, filename, { type: normalizedMime });
  const response: unknown = await groq.audio.transcriptions.create({
    model: GROQ_TRANSCRIBE_MODEL,
    file,
    prompt: 'Accurately transcribe this MIT Manipal engineering lecture. Preserve technical formulas, terminology, and names.',
    response_format: 'verbose_json',
    timestamp_granularities: ['segment'],
  });

  const segments =
    typeof response === 'object' && response !== null && 'segments' in response
      ? response.segments
      : null;
  const timestampedText = Array.isArray(segments)
    ? segments
        .flatMap((segment: unknown) => {
          if (
            typeof segment !== 'object' ||
            segment === null ||
            !('start' in segment) ||
            !('text' in segment) ||
            typeof segment.start !== 'number' ||
            typeof segment.text !== 'string'
          ) {
            return [];
          }
          return [`[${formatSec(segment.start)}] ${segment.text.trim()}`];
        })
        .join('\n')
    : '';
  const responseText =
    typeof response === 'object' &&
    response !== null &&
    'text' in response &&
    typeof response.text === 'string'
      ? response.text
      : '';
  const text = cleanExtractedText(timestampedText || responseText);
  if (!text) {
    throw new Error('Groq speech-to-text returned an empty transcript.');
  }
  return text;
}

export async function purgeDocumentVectors(documentId: string): Promise<void> {
  const admin = getSupabaseAdmin();
  if (!admin) return;
  await admin.from('document_chunks').delete().eq('document_id', documentId);
}

async function runIngestionPipeline(params: {
  documentId: string;
  buffer?: Buffer;
  lectureId?: string | null;
  manualTranscript?: string | null;
}): Promise<void> {
  const admin = getSupabaseAdmin();
  if (!admin) return;

  try {
    await updateDocumentStatus(params.documentId, 'Processing');

    const { data: doc, error: docErr } = await admin
      .from('documents')
      .select('*')
      .eq('id', params.documentId)
      .single();

    if (docErr || !doc) {
      throw new Error(docErr?.message || 'Document record not found.');
    }

    // Remove any previous chunks before re-indexing so stale vectors never persist
    await purgeDocumentVectors(doc.id);

    const fileBuffer =
      params.buffer ??
      (doc.storage_path
        ? await downloadFromSupabaseStorage(doc.storage_bucket, doc.storage_path)
        : null);

    let chunkDrafts: Array<{
      content: string;
      timestampStartSec: number | null;
      timestampEndSec: number | null;
      chunkIndex: number;
    }> = [];

    const isMedia =
      doc.document_type === 'lecture_transcript' ||
      (doc.mime_type ?? '').startsWith('video/') ||
      (doc.mime_type ?? '').startsWith('audio/');

    if (isMedia) {
      await updateDocumentStatus(doc.id, 'Transcription in progress');

      let rawTranscript = (params.manualTranscript ?? '').trim();
      if (!rawTranscript && fileBuffer && fileBuffer.byteLength > 0) {
        if ((doc.mime_type ?? '').startsWith('text/')) {
          rawTranscript = cleanExtractedText(fileBuffer.toString('utf-8'));
        } else {
          rawTranscript = await transcribeLectureMedia(fileBuffer, doc.mime_type);
        }
      }

      if (!rawTranscript) {
        throw new Error(
          'No audio/video buffer or transcript text was provided to generate a lecture transcript.'
        );
      }

      const segments = parseTimestampedTranscript(rawTranscript);
      if (params.lectureId && segments.length > 0) {
        await admin.from('lecture_transcripts').delete().eq('lecture_id', params.lectureId);
        await admin.from('lecture_transcripts').insert(
          segments.map((seg) => ({
            lecture_id: params.lectureId,
            segment_index: seg.segmentIndex,
            start_sec: seg.startSec,
            end_sec: seg.endSec,
            transcript_text: seg.text,
          }))
        );
      }

      // Group consecutive transcript segments into ~900-char chunks preserving start/end timestamps
      let accText = '';
      let chunkStart: number | null = null;
      let chunkEnd: number | null = null;

      for (const seg of segments) {
        const line = `[${formatSec(seg.startSec)}] ${seg.text}`;
        if (accText.length + line.length > 900 && accText.length > 0) {
          chunkDrafts.push({
            content: accText.trim(),
            timestampStartSec: chunkStart,
            timestampEndSec: chunkEnd,
            chunkIndex: chunkDrafts.length,
          });
          accText = line;
          chunkStart = seg.startSec;
          chunkEnd = seg.endSec;
        } else {
          if (chunkStart === null) chunkStart = seg.startSec;
          chunkEnd = seg.endSec;
          accText = accText ? `${accText}\n${line}` : line;
        }
      }
      if (accText.trim()) {
        chunkDrafts.push({
          content: accText.trim(),
          timestampStartSec: chunkStart,
          timestampEndSec: chunkEnd,
          chunkIndex: chunkDrafts.length,
        });
      }
    } else {
      // Document / PDF / PYQ extraction pipeline
      await updateDocumentStatus(doc.id, 'Extracting text');
      if (!fileBuffer || fileBuffer.byteLength === 0) {
        throw new Error('Uploaded file content is empty.');
      }

      const sourceExtension = path.extname(doc.source_filename ?? '').toLowerCase();
      const isPdf = doc.mime_type === 'application/pdf' || sourceExtension === '.pdf';
      const isWordDocument = sourceExtension === '.doc' || sourceExtension === '.docx';
      const isPlainText =
        sourceExtension === '.txt' ||
        sourceExtension === '.md' ||
        (doc.mime_type ?? '').startsWith('text/');

      let extractedText: string;
      if (isPdf) {
        extractedText = await extractPdfText(fileBuffer);
      } else if (isWordDocument) {
        extractedText = await extractWordText(fileBuffer);
      } else if (isPlainText) {
        extractedText = cleanExtractedText(fileBuffer.toString('utf-8'));
      } else {
        throw new Error(
          `Unsupported file format for semantic indexing: "${sourceExtension || 'unknown'}".`
        );
      }

      if (!extractedText || extractedText.length < 15) {
        throw new Error(
          'Could not extract readable text from this file. For PDFs, make sure it contains selectable text rather than scanned images.'
        );
      }

      const splitDocs = await textSplitter.createDocuments([extractedText]);
      chunkDrafts = splitDocs
        .map((d, idx) => ({
          content: d.pageContent.trim(),
          timestampStartSec: null,
          timestampEndSec: null,
          chunkIndex: idx,
        }))
        .filter((c) => c.content.length > 0);
    }

    if (chunkDrafts.length === 0) {
      throw new Error('Text splitting produced zero indexable chunks.');
    }

    // Generate one local embedding per chunk in the database's 768-dimension format.
    await updateDocumentStatus(doc.id, 'Generating embeddings');
    const vectors = await embedTexts(chunkDrafts.map((c) => c.content));

    // Persist chunks + pgvector embeddings + complete metadata
    const rowsToInsert = chunkDrafts.map((chunk, i) => ({
      document_id: doc.id,
      chunk_index: chunk.chunkIndex,
      content: chunk.content,
      embedding: `[${vectors[i].join(',')}]`,
      document_type: doc.document_type,
      academic_year_id: doc.academic_year_id,
      semester_id: doc.semester_id,
      subject_id: doc.subject_id,
      professor_id: doc.professor_id,
      lecture_id: params.lectureId ?? null,
      topic: doc.topic ?? doc.title,
      source_filename: doc.source_filename,
      timestamp_start_sec: chunk.timestampStartSec,
      timestamp_end_sec: chunk.timestampEndSec,
      access_permissions: doc.access_permissions ?? { roles: ['admin', 'teacher', 'student'] },
      metadata: {
        document_title: doc.title,
        document_type: doc.document_type,
        source_filename: doc.source_filename,
        topic: doc.topic ?? doc.title,
        timestamp_label:
          chunk.timestampStartSec !== null ? formatSec(chunk.timestampStartSec) : null,
      },
    }));

    // Insert in batches of 50 to avoid payload limits
    for (let i = 0; i < rowsToInsert.length; i += 50) {
      const slice = rowsToInsert.slice(i, i + 50);
      const { error: insertErr } = await admin.from('document_chunks').insert(slice);
      if (insertErr) {
        throw new Error(`Failed to store vector chunks in pgvector: ${insertErr.message}`);
      }
    }

    await updateDocumentStatus(doc.id, 'Indexed successfully', {
      errorMessage: null,
      chunkCount: rowsToInsert.length,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Document ingestion failed unexpectedly.';
    await updateDocumentStatus(params.documentId, 'Failed', {
      errorMessage: message.slice(0, 800),
    });
  }
}

export function enqueueDocumentIngestion(params: {
  documentId: string;
  buffer?: Buffer;
  lectureId?: string | null;
  manualTranscript?: string | null;
}): void {
  // Schedule non-blocking background execution so HTTP upload returns immediately
  setImmediate(() => {
    void runIngestionPipeline(params);
  });
}

export async function retryDocumentIngestion(documentId: string): Promise<void> {
  const admin = getSupabaseAdmin();
  if (!admin) throw new Error('Supabase is not configured.');

  const { data: lecture } = await admin
    .from('lectures')
    .select('id')
    .eq('document_id', documentId)
    .maybeSingle();

  await updateDocumentStatus(documentId, 'Uploaded', { errorMessage: null });
  enqueueDocumentIngestion({
    documentId,
    lectureId: lecture?.id ?? null,
  });
}

export function formatSec(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
