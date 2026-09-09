import { describe, it, expect, vi } from 'vitest';

import { OnionPipeline } from './OnionPipeline.js';
import { type Pipeline } from './Pipeline.js';

const mutate = ({ description }: symbol, marker: string) =>
  Symbol(`${String(description)} -> ${marker}`);

type Hook = () => void;

interface Hooks {
  readonly before?: Hook;
  readonly after?: Hook;
}

const around =
  <Args extends unknown[], Output>(
    handler: (...args: Args) => Promise<Output>,
    { before, after }: Hooks = {}
  ) =>
  async (...args: Args) => {
    before?.();

    const output = await handler(...args);

    after?.();

    return output;
  };

const wrap =
  (
    middleware: OnionPipeline.Middleware<symbol, symbol>,
    hooks: Hooks = {}
  ): OnionPipeline.Middleware<symbol, symbol> =>
  next =>
    around(middleware(next), hooks);

describe('OnionPipeline', () => {
  describe('run', () => {
    it('must use the terminal handler when there is no middleware', async () => {
      const input = Symbol('input');

      const terminal = vi.fn<Pipeline.Handler<symbol, symbol>>(value =>
        Promise.resolve(mutate(value, 'output'))
      );

      const pipeline = new OnionPipeline<symbol, symbol>([], terminal);

      expect((await pipeline.run(input)).description).toBe('input -> output');
      expect(terminal).toHaveBeenCalledExactlyOnceWith(input);
    });

    it('must reject when the terminal handler rejects and there is no middleware', async () => {
      const input = Symbol('input');
      const error = new Error('Oops!');

      const terminal = vi.fn<Pipeline.Handler<symbol, symbol>>(() =>
        Promise.reject(error)
      );

      const pipeline = new OnionPipeline<symbol, symbol>([], terminal);

      await expect(pipeline.run(input)).rejects.toBe(error);
      expect(terminal).toHaveBeenCalledExactlyOnceWith(input);
    });

    it('must reject when a handler throws synchronously instead of returning a rejected promise', async () => {
      const input = Symbol('input');
      const error = new Error('Oops!');

      const terminal = vi.fn<Pipeline.Handler<symbol, symbol>>(() => {
        throw error;
      });

      const pipeline = new OnionPipeline<symbol, symbol>([], terminal);

      await expect(pipeline.run(input)).rejects.toBe(error);
      expect(terminal).toHaveBeenCalledExactlyOnceWith(input);
    });

    it('must compose middleware into nested layers around the terminal handler', async () => {
      const input = Symbol('input');

      const trace = vi.fn<(step: string) => void>();

      const middleware = (marker: string) =>
        wrap(next => value => next(value), {
          before: () => trace(`before:${marker}`),
          after: () => trace(`after:${marker}`),
        });

      const terminal = vi.fn<Pipeline.Handler<symbol, symbol>>(
        around(value => Promise.resolve(value), {
          before: () => trace('terminal'),
        })
      );

      const pipeline = new OnionPipeline<symbol, symbol>(
        [middleware('a'), middleware('b'), middleware('c')],
        terminal
      );

      await expect(pipeline.run(input)).resolves.toBe(input);

      expect(trace.mock.calls.flat()).toEqual([
        'before:a',
        'before:b',
        'before:c',
        'terminal',
        'after:c',
        'after:b',
        'after:a',
      ]);
      expect(terminal).toHaveBeenCalledExactlyOnceWith(input);
    });

    it('must let middleware transform the input and output', async () => {
      const input = Symbol('input');

      const transformingMiddleware = vi.fn<
        OnionPipeline.Middleware<symbol, symbol>
      >(
        next => async value =>
          mutate(await next(mutate(value, 'before')), 'after')
      );

      const terminal = vi.fn<Pipeline.Handler<symbol, symbol>>(value =>
        Promise.resolve(mutate(value, 'output'))
      );

      const pipeline = new OnionPipeline<symbol, symbol>(
        [transformingMiddleware],
        terminal
      );

      const { description: output } = await pipeline.run(input);

      expect(output).toBe('input -> before -> output -> after');
      expect(transformingMiddleware).toHaveBeenCalledExactlyOnceWith(terminal);
      expect(terminal).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ description: 'input -> before' })
      );
    });

    it('must let middleware short-circuit the pipeline without calling the next handler', async () => {
      const input = Symbol('input');
      const output = Symbol('output');

      const shortCircuitingMiddleware = vi.fn<
        OnionPipeline.Middleware<symbol, symbol>
      >(() => () => Promise.resolve(output));

      const terminal = vi.fn<Pipeline.Handler<symbol, symbol>>(value =>
        Promise.resolve(value)
      );

      const pipeline = new OnionPipeline<symbol, symbol>(
        [shortCircuitingMiddleware],
        terminal
      );

      await expect(pipeline.run(input)).resolves.toBe(output);
      expect(shortCircuitingMiddleware).toHaveBeenCalledExactlyOnceWith(
        terminal
      );
      expect(terminal).not.toHaveBeenCalled();
    });

    it('must skip the after hook of a middleware when the terminal handler rejects', async () => {
      const input = Symbol('input');
      const error = new Error('Oops!');

      const after = vi.fn();

      const passThroughMiddleware = vi.fn(
        wrap(next => value => next(value), { after })
      );

      const terminal = vi.fn<Pipeline.Handler<symbol, symbol>>(() =>
        Promise.reject(error)
      );

      const pipeline = new OnionPipeline<symbol, symbol>(
        [passThroughMiddleware],
        terminal
      );

      await expect(pipeline.run(input)).rejects.toBe(error);
      expect(passThroughMiddleware).toHaveBeenCalledExactlyOnceWith(terminal);
      expect(terminal).toHaveBeenCalledExactlyOnceWith(input);
      expect(after).not.toHaveBeenCalled();
    });

    it('must not share state between independent run invocations', async () => {
      const first = Symbol('first');
      const second = Symbol('second');

      const middleware = vi.fn<OnionPipeline.Middleware<symbol, symbol>>(
        next => value => next(value)
      );

      const terminal = vi.fn<Pipeline.Handler<symbol, symbol>>(value =>
        Promise.resolve(value)
      );

      const pipeline = new OnionPipeline<symbol, symbol>(
        [middleware],
        terminal
      );

      await expect(pipeline.run(first)).resolves.toBe(first);
      await expect(pipeline.run(second)).resolves.toBe(second);

      expect(middleware).toHaveBeenNthCalledWith(1, terminal);
      expect(middleware).toHaveBeenNthCalledWith(2, terminal);
      expect(terminal).toHaveBeenCalledTimes(2);
      expect(terminal).toHaveBeenNthCalledWith(1, first);
      expect(terminal).toHaveBeenNthCalledWith(2, second);
    });
  });
});
