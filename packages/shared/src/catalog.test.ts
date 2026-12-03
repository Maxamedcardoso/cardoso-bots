import { describe, expect, it } from 'vitest';
import { CARDOSO_BOTS, DEVELOPMENT_PHASES, FREE_FIRST_MATRIX, getBotBySlug } from './index.js';

describe('@cardoso/shared catalog integrity', () => {
  it('defines all 11 required CARDOSO bots with unique slugs and ids', () => {
    expect(CARDOSO_BOTS).toHaveLength(11);

    const ids = new Set(CARDOSO_BOTS.map((b) => b.id));
    const slugs = new Set(CARDOSO_BOTS.map((b) => b.slug));
    expect(ids.size).toBe(11);
    expect(slugs.size).toBe(11);

    const expectedNames = [
      'CARDOSO AI',
      'CARDOSO VOICE AI',
      'CARDOSO MODERATOR',
      'CARDOSO TICKETS',
      'CARDOSO WELCOME',
      'CARDOSO TRANSLATOR',
      'CARDOSO GAMING',
      'CARDOSO MUSIC',
      'CARDOSO AUTOMATION',
      'CARDOSO ANALYTICS',
      'CARDOSO QURAN',
    ];
    expect(CARDOSO_BOTS.map((b) => b.name)).toEqual(expectedNames);
  });

  it('retrieves individual bots cleanly by slug and returns undefined for invalid slugs', () => {
    const voiceBot = getBotBySlug('cardoso-voice-ai');
    expect(voiceBot?.name).toBe('CARDOSO VOICE AI');
    expect(voiceBot?.privacyGuarantees.length).toBeGreaterThan(0);
    expect(getBotBySlug('non-existent-bot')).toBeUndefined();
  });

  it('defines all 8 development phases and free-first transparency matrix', () => {
    expect(DEVELOPMENT_PHASES).toHaveLength(8);
    expect(DEVELOPMENT_PHASES[0]?.status).toBe('completed');
    expect(DEVELOPMENT_PHASES[1]?.status).toBe('completed');
    expect(DEVELOPMENT_PHASES[2]?.status).toBe('completed');
    expect(DEVELOPMENT_PHASES[3]?.status).toBe('completed');
    expect(DEVELOPMENT_PHASES[4]?.status).toBe('completed');
    expect(DEVELOPMENT_PHASES[5]?.status).toBe('completed');
    expect(DEVELOPMENT_PHASES[6]?.status).toBe('completed');
    expect(DEVELOPMENT_PHASES[7]?.status).toBe('completed');
    expect(FREE_FIRST_MATRIX.length).toBeGreaterThanOrEqual(5);
  });
});
