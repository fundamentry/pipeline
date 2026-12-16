import { describe, it, expect, vi } from 'vitest';

import { Pipeline } from './Pipeline.js';

const mutate = ({ description }: symbol, label: string) =>
  Symbol(`${String(description)} -> ${label}`);

class Probe<Input, Output> extends Pipeline<Input, Output> {
  readonly #compose: () => Pipeline.Handler<Input, Output>;

  constructor(compose: () => Pipeline.Handler<Input, Output>) {
    super();

    this.#compose = compose;
  }

  protected compose(): Pipeline.Handler<Input, Output> {
    return this.#compose();
  }
}

describe('Pipeline', () => {
  describe('run', () => {
    it('must not compose before the first run', () => {
      const compose = vi.fn<() => Pipeline.Handler<symbol, symbol>>();

      expect(new Probe(compose)).toBeInstanceOf(Pipeline);
      expect(compose).not.toHaveBeenCalled();
    });

    it('must compose once and reuse the handler on every run', () => {
      const handler = vi.fn<Pipeline.Handler<symbol, symbol>>(value =>
        mutate(value, 'output')
      );

      const compose = vi.fn(() => handler);

      const pipeline = new Probe(compose);

      expect(pipeline.run(Symbol('first')).description).toBe('first -> output');
      expect(pipeline.run(Symbol('second')).description).toBe(
        'second -> output'
      );
      expect(compose).toHaveBeenCalledOnce();
      expect(handler).toHaveBeenCalledTimes(2);
    });

    it('must propagate an error thrown by the handler', () => {
      const error = new Error('Oops!');

      const pipeline = new Probe<symbol, symbol>(() => () => {
        throw error;
      });

      expect(() => pipeline.run(Symbol('input'))).toThrow(error);
    });

    describe('with a handler that returns promises', () => {
      it('must resolve to the output of the handler', async () => {
        const pipeline = new Probe(
          () => (value: symbol) => Promise.resolve(mutate(value, 'output'))
        );

        const { description } = await pipeline.run(Symbol('input'));

        expect(description).toBe('input -> output');
      });

      it('must reject when the handler rejects', async () => {
        const error = new Error('Oops!');

        const pipeline = new Probe<symbol, Promise<symbol>>(
          () => () => Promise.reject(error)
        );

        await expect(pipeline.run(Symbol('input'))).rejects.toBe(error);
      });

      it('must throw synchronously when the handler throws instead of returning a rejected promise', () => {
        const error = new Error('Oops!');

        const pipeline = new Probe<symbol, Promise<symbol>>(() => () => {
          throw error;
        });

        expect(() => pipeline.run(Symbol('input'))).toThrow(error);
      });
    });
  });
});
