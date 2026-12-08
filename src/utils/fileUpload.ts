import { AiAttachmentInput } from '../types/ai';

export const ALL_DOCUMENT_ACCEPT =
  'image/png,image/jpeg,image/webp,application/pdf,.pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.csv,.txt,.md,.ipynb,.zip,.py,.js,.ts,.tsx,.java,.c,.cpp,.json';

const MAX_FILE_SIZE_BYTES = 15 * 1024 * 1024; // 15 MB

export function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIndex = result.indexOf(',');
      resolve(commaIndex >= 0 ? result.slice(commaIndex + 1) : result);
    };
    reader.onerror = () => reject(new Error(`Gagal membaca file ${file.name}`));
    reader.readAsDataURL(file);
  });
}

function fileToText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error(`Gagal membaca teks dari ${file.name}`));
    reader.readAsText(file);
  });
}

function classifyFileCategory(fileName: string, mimeType: string): string {
  const lower = fileName.toLowerCase();
  if (mimeType.startsWith('image/') || /\.(png|jpe?g|webp|gif)$/i.test(lower)) {
    return 'Gambar';
  }
  if (mimeType === 'application/pdf' || lower.endsWith('.pdf')) {
    return 'PDF';
  }
  if (/\.(docx?|odt|rtf)$/i.test(lower)) {
    return 'Dokumen Word';
  }
  if (/\.(pptx?|odp)$/i.test(lower)) {
    return 'Slide Presentasi';
  }
  if (/\.(xlsx?|csv|ods)$/i.test(lower)) {
    return 'Spreadsheet / Data';
  }
  if (/\.(py|js|ts|tsx|java|c|cpp|go|rs|sql|sh|ipynb)$/i.test(lower)) {
    return 'Kode Sumber';
  }
  return 'Dokumen Materi';
}

function isPlainTextReadable(fileName: string, mimeType: string): boolean {
  const lower = fileName.toLowerCase();
  return (
    mimeType.startsWith('text/') ||
    /\.(txt|md|csv|json|py|js|ts|tsx|java|c|cpp|go|rs|sql|sh|ipynb|html|css|xml|yaml|yml)$/i.test(
      lower
    )
  );
}

export async function prepareChatAttachments(
  files: FileList | File[],
  existingCount = 0
): Promise<{ attachments: AiAttachmentInput[]; warnings: string[] }> {
  const list = Array.from(files);
  const attachments: AiAttachmentInput[] = [];
  const warnings: string[] = [];
  const remainingSlots = Math.max(0, 5 - existingCount);

  if (list.length > remainingSlots) {
    warnings.push('Maksimal 5 dokumen lampiran per pesan.');
  }

  for (const file of list.slice(0, remainingSlots)) {
    if (file.size > MAX_FILE_SIZE_BYTES) {
      warnings.push(`File ${file.name} melebihi batas 15 MB dan dilewati.`);
      continue;
    }

    const mimeType = file.type || 'application/octet-stream';
    const categoryLabel = classifyFileCategory(file.name, mimeType);
    const id = `att-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    if (isPlainTextReadable(file.name, mimeType)) {
      const extractedText = (await fileToText(file)).slice(0, 40000);
      attachments.push({
        id,
        fileName: file.name,
        mimeType,
        fileSizeBytes: file.size,
        categoryLabel,
        extractedText,
      });
    } else {
      const base64Data = await fileToBase64(file);
      attachments.push({
        id,
        fileName: file.name,
        mimeType,
        fileSizeBytes: file.size,
        categoryLabel,
        base64Data,
      });
    }
  }

  return { attachments, warnings };
}
