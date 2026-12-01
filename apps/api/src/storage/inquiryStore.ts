import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { SupportInquiryInput, SupportInquiryReceipt } from '@cardoso/shared';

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
