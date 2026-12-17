import { describe, it, expect, vi } from 'vitest';

import { Pipeline } from './Pipeline.js';

const mutate = ({ description }: symbol, label: string) =>
  Symbol(`${String(description)} -> ${label}`);

describe('Pipeline', () => {
  describe('run', () => {
    it('must run the handler on every run', () => {
      const handler = vi.fn<Pipeline.Handler<symbol, symbol>>(value =>
        mutate(value, 'output')
      );

      const pipeline = new Pipeline(handler);

      expect(pipeline.run(Symbol('first')).description).toBe('first -> output');
      expect(pipeline.run(Symbol('second')).description).toBe(
        'second -> output'
      );
      expect(handler).toHaveBeenCalledTimes(2);
    });

    it('must propagate an error thrown by the handler', () => {
      const error = new Error('Oops!');

      const pipeline = new Pipeline<symbol, symbol>(() => {
        throw error;
      });

      expect(() => pipeline.run(Symbol('input'))).toThrow(error);
    });

    describe('with a handler that returns promises', () => {
      it('must resolve to the output of the handler', async () => {
        const pipeline = new Pipeline((value: symbol) =>
          Promise.resolve(mutate(value, 'output'))
        );

        const { description } = await pipeline.run(Symbol('input'));

        expect(description).toBe('input -> output');
      });

      it('must reject when the handler rejects', async () => {
        const error = new Error('Oops!');

        const pipeline = new Pipeline<symbol, Promise<symbol>>(() =>
          Promise.reject(error)
        );

        await expect(pipeline.run(Symbol('input'))).rejects.toBe(error);
      });

      it('must not turn a throw into a rejection', () => {
        const error = new Error('Oops!');

        const pipeline = new Pipeline<symbol, Promise<symbol>>(() => {
          throw error;
        });

        expect(() => pipeline.run(Symbol('input'))).toThrow(error);
      });
    });
  });
});
