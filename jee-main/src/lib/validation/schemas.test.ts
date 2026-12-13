import { describe, expect, it } from 'vitest';
import { backupEnvelopeSchema, mistakeSchema, practiceLogSchema, profileOnboardingSchema } from './schemas';

describe('Zod validation schemas', () => {
  it('validates onboarding profile with target_year 2028', () => {
    const ok = profileOnboardingSchema.safeParse({
      display_name: 'Rohan',
      target_year: 2028,
      target_exams: ['JEE Main', 'JEE Advanced'],
      prep_type: 'Dropper',
      timezone: 'Asia/Kolkata',
      daily_study_goal_hours: 10,
      coaching_name: 'Quizrr',
    });
    expect(ok.success).toBe(true);
  });

  it('rejects practice log when correct + incorrect > attempted', () => {
    const bad = practiceLogSchema.safeParse({
      subject: 'Physics',
      chapter_name: 'Kinematics',
      practice_date: '2026-12-13',
      source: 'PYQ',
      relevance: 'JEE Main',
      difficulty: 'Medium',
      attempted: 10,
      correct: 8,
      incorrect: 5,
      time_spent_minutes: 30,
    });
    expect(bad.success).toBe(false);
  });

  it('validates mistake entry categories', () => {
    const ok = mistakeSchema.safeParse({
      subject: 'Chemistry',
      chapter_name: 'Equilibrium',
      category: 'Formula',
      mistake_explanation: 'Used Kc instead of Kp without delta n.',
    });
    expect(ok.success).toBe(true);
  });

  it('validates CanonEvent v2 backup envelope', () => {
    const ok = backupEnvelopeSchema.safeParse({
      schemaVersion: 2,
      exportedAt: '2026-12-14T10:00:00.000Z',
      app: 'CanonEvent-2028',
      data: {
        tests: [],
      },
    });
    expect(ok.success).toBe(true);
  });
});
