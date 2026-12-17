import { describe, it, expectTypeOf } from 'vitest';

import { type OnionBuilder } from './OnionBuilder.js';
import { Pipelines } from './Pipelines.js';

describe('Pipelines', () => {
  describe('onion', () => {
    it('must start an onion pipeline for the given input and output', () => {
      expectTypeOf(Pipelines.onion<symbol, string>()).toEqualTypeOf<
        OnionBuilder<symbol, string, symbol, string>
      >();
    });
  });
});
