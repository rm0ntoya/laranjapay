import { describe, it, expect } from 'vitest';
import { FREE_RETRY_MODELS, isCuratedFreeModel } from './model-catalog';

describe('model-catalog', () => {
  it('lista curada tem exatamente os 4 modelos aprovados, na ordem de preferência', () => {
    expect(FREE_RETRY_MODELS).toEqual([
      'qwen/qwen3-coder:free',
      'qwen/qwen3-next-80b-a3b-instruct:free',
      'google/gemma-4-31b-it:free',
      'tencent/hy3:free',
    ]);
  });

  it('isCuratedFreeModel reconhece só os da lista curada', () => {
    expect(isCuratedFreeModel('qwen/qwen3-coder:free')).toBe(true);
    expect(isCuratedFreeModel('meta-llama/llama-3.3-70b-instruct:free')).toBe(false);
  });
});
