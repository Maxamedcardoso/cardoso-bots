import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type {
  AdminSupportInquiryItem,
  SupportInquiryInput,
  SupportInquiryReceipt,
} from '@cardoso/shared';

export interface StoredSupportInquiry extends SupportInquiryInput {
  referenceId: string;
  receivedAt: string;
}

export async function saveSupportInquiry(
  dataDir: string,
  inquiry: SupportInquiryInput
): Promise<SupportInquiryReceipt> {
  await fs.mkdir(dataDir, { recursive: true });

  const receivedAt = new Date().toISOString();
  const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  const referenceId = `CB-${receivedAt.slice(0, 10).replace(/-/g, '')}-${suffix}`;

  const record: StoredSupportInquiry = {
    referenceId,
    receivedAt,
    ...inquiry,
  };

  const filePath = path.join(dataDir, 'support-inquiries.jsonl');
  await fs.appendFile(filePath, `${JSON.stringify(record)}\n`, 'utf8');

  return {
    referenceId,
    receivedAt,
    topic: inquiry.topic,
    storageMode: 'local-jsonl-phase-1 (migrates to PostgreSQL in Phase 3)',
    message: 'Your inquiry has been validated and recorded locally by the CARDOSO BOTS API.',
  };
}

export async function listSupportInquiries(
  dataDir: string,
  limit = 50
): Promise<AdminSupportInquiryItem[]> {
  const filePath = path.join(dataDir, 'support-inquiries.jsonl');
  try {
    const raw = await fs.readFile(filePath, 'utf8');
    const items: AdminSupportInquiryItem[] = [];
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      try {
        const parsed = JSON.parse(trimmed) as AdminSupportInquiryItem;
        if (parsed.referenceId && parsed.email) {
          items.push(parsed);
        }
      } catch {
        // Skip corrupted line cleanly
      }
    }
    return items.reverse().slice(0, Math.max(1, Math.min(200, limit)));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return [];
    }
    throw error;
  }
}
