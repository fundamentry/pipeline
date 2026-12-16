import { describe, it, expect, vi } from 'vitest';

import { OnionPipeline } from './OnionPipeline.js';
import { type Pipeline } from './Pipeline.js';

const mutate = ({ description }: symbol, label: string) =>
  Symbol(`${String(description)} -> ${label}`);

class Tracer implements OnionPipeline.Middleware<symbol, symbol> {
  readonly #label: string;

  constructor(label: string) {
    this.#label = label;
  }

  handle(input: symbol, next: Pipeline.Handler<symbol, symbol>): symbol {
    return mutate(next(mutate(input, this.#label)), this.#label);
  }
}

const asyncTracer = (
  label: string
): OnionPipeline.Middleware<symbol, Promise<symbol>> => ({
  handle: async (input, next) =>
    mutate(await next(mutate(input, label)), label),
});

describe('OnionPipeline', () => {
  describe('run', () => {
    it('must use the terminal handler when there is no middleware', () => {
      const input = Symbol('input');

      const terminal = vi.fn<Pipeline.Handler<symbol, symbol>>(value =>
        mutate(value, 'output')
      );

      const pipeline = new OnionPipeline([], terminal);

      expect(pipeline.run(input).description).toBe('input -> output');
      expect(terminal).toHaveBeenCalledExactlyOnceWith(input);
    });

    it('must wrap the middleware around the terminal handler, the first outermost', () => {
      const terminal = vi.fn<Pipeline.Handler<symbol, symbol>>(value =>
        mutate(value, 'output')
      );

      const pipeline = new OnionPipeline(
        [new Tracer('a'), new Tracer('b'), new Tracer('c')],
        terminal
      );

      expect(pipeline.run(Symbol('input')).description).toBe(
        'input -> a -> b -> c -> output -> c -> b -> a'
      );
      expect(terminal).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ description: 'input -> a -> b -> c' })
      );
    });

    it('must let middleware short-circuit the pipeline without calling the next handler', () => {
      const input = Symbol('input');
      const output = Symbol('output');

      const handle = vi.fn<OnionPipeline.Middleware<symbol, symbol>['handle']>(
        () => output
      );

      const terminal = vi.fn<Pipeline.Handler<symbol, symbol>>();

      const pipeline = new OnionPipeline([{ handle }], terminal);

      expect(pipeline.run(input)).toBe(output);
      expect(handle).toHaveBeenCalledExactlyOnceWith(input, terminal);
      expect(terminal).not.toHaveBeenCalled();
    });

    it('must propagate an error thrown by a handler through the middleware', () => {
      const error = new Error('Oops!');

      const pipeline = new OnionPipeline([new Tracer('a')], () => {
        throw error;
      });

      expect(() => pipeline.run(Symbol('input'))).toThrow(error);
    });

    it('must keep the middleware given at construction', () => {
      const input = Symbol('input');

      const late = vi.fn<OnionPipeline.Middleware<symbol, symbol>['handle']>();

      const middleware: OnionPipeline.Middleware<symbol, symbol>[] = [];

      const pipeline = new OnionPipeline(middleware, value => value);

      middleware.push({ handle: late });

      expect(pipeline.run(input)).toBe(input);
      expect(late).not.toHaveBeenCalled();
    });

    describe('with handlers that return promises', () => {
      it('must resolve to the output of the middleware and terminal handler', async () => {
        const pipeline = new OnionPipeline(
          [asyncTracer('a'), asyncTracer('b')],
          value => Promise.resolve(mutate(value, 'output'))
        );

        const { description } = await pipeline.run(Symbol('input'));

        expect(description).toBe('input -> a -> b -> output -> b -> a');
      });

      it('must reject when the terminal handler rejects', async () => {
        const error = new Error('Oops!');

        const pipeline = new OnionPipeline([asyncTracer('a')], () =>
          Promise.reject(error)
        );

        await expect(pipeline.run(Symbol('input'))).rejects.toBe(error);
      });

      it('must not share state between concurrent runs', async () => {
        const gate = Promise.withResolvers<undefined>();

        const pipeline = new OnionPipeline([asyncTracer('a')], async value => {
          if (value.description === 'first -> a') {
            await gate.promise;
          }

          return mutate(value, 'output');
        });

        const first = pipeline.run(Symbol('first'));
        const second = pipeline.run(Symbol('second'));

        expect((await second).description).toBe('second -> a -> output -> a');

        gate.resolve(undefined);

        expect((await first).description).toBe('first -> a -> output -> a');
      });
    });
  });
});
