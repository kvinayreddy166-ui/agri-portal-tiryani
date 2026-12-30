import { describe, expect, it } from 'vitest';
import {
  KNOWLEDGE_MAX_FILE_SIZE,
  computeFileHash,
  detectLanguage,
  formatFileSize,
  getExtension,
  validateKnowledgeFile,
} from './index';

describe('knowledge-base utils', () => {
  describe('getExtension', () => {
    it('extracts lowercase extension', () => {
      expect(getExtension('GO-123.PDF')).toBe('pdf');
      expect(getExtension('circular.v2.docx')).toBe('docx');
      expect(getExtension('README')).toBe('');
    });
  });

  describe('validateKnowledgeFile', () => {
    it('rejects empty files', () => {
      const empty = new File([], 'empty.pdf', { type: 'application/pdf' });
      expect(validateKnowledgeFile(empty)).toBe('The selected file is empty.');
    });

    it('rejects unsupported extensions', () => {
      const exe = new File(['abc'], 'notes.exe', { type: 'application/octet-stream' });
      expect(validateKnowledgeFile(exe)).toContain('Unsupported file type ".exe"');
    });

    it('rejects files over max size', () => {
      const oversized = { name: 'big.pdf', size: KNOWLEDGE_MAX_FILE_SIZE + 1 } as File;
      expect(validateKnowledgeFile(oversized)).toContain('Maximum size is 100 MB');
    });

    it('accepts valid pdf, docx, and txt files', () => {
      expect(validateKnowledgeFile(new File(['hi'], 'a.pdf'))).toBeNull();
      expect(validateKnowledgeFile(new File(['hi'], 'b.DOCX'))).toBeNull();
      expect(validateKnowledgeFile(new File(['hi'], 'c.txt'))).toBeNull();
    });
  });

  describe('formatFileSize', () => {
    it('formats empty, bytes, KB, and MB values', () => {
      expect(formatFileSize(null)).toBe('—');
      expect(formatFileSize(0)).toBe('—');
      expect(formatFileSize(512)).toBe('512 B');
      expect(formatFileSize(2048)).toBe('2.0 KB');
      expect(formatFileSize(5 * 1024 * 1024)).toBe('5.0 MB');
    });
  });

  describe('detectLanguage', () => {
    it('detects Telugu, Hindi, and English', () => {
      expect(detectLanguage('వ్యవసాయ శాఖ ఉత్తర్వులు')).toBe('te');
      expect(detectLanguage('कृषि विभाग आदेश')).toBe('hi');
      expect(detectLanguage('Fertilizer Control Order 1985')).toBe('en');
    });
  });

  describe('computeFileHash', () => {
    it('returns deterministic SHA-256 hex digest', async () => {
      const file = new File(['agronix'], 'test.txt', { type: 'text/plain' });
      const hash1 = await computeFileHash(file);
      const hash2 = await computeFileHash(file);
      expect(hash1).toMatch(/^[0-9a-f]{64}$/);
      expect(hash1).toBe(hash2);
    });
  });
});
