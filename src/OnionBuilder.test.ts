import { describe, it, expect, expectTypeOf, vi } from 'vitest';

import { type Middleware } from './Middleware.js';
import { type Pipeline } from './Pipeline.js';
import { Pipelines } from './Pipelines.js';

const mutate = ({ description }: symbol, label: string) =>
  Symbol(`${String(description)} -> ${label}`);

class Tracer implements Middleware<symbol, symbol> {
  readonly #label: string;

  constructor(label: string) {
    this.#label = label;
  }

  handle(input: symbol, next: Pipeline.Handler<symbol, symbol>): symbol {
    return mutate(next(mutate(input, this.#label)), this.#label);
  }
}

const asyncTracer = (label: string): Middleware<symbol, Promise<symbol>> => ({
  handle: async (input, next) =>
    mutate(await next(mutate(input, label)), label),
});

const describing: Middleware<symbol, symbol, string, string> = {
  handle: (input, next) => Symbol(next(String(input.description))),
};

const appending = (label: string): Middleware<string, string> => ({
  handle: (input, next) => `${next(`${input} -> ${label}`)} -> ${label}`,
});

describe('OnionBuilder', () => {
  describe('use', () => {
    it('must wrap each middleware inside the ones before it', () => {
      const terminal = vi.fn<Pipeline.Handler<symbol, symbol>>(value =>
        mutate(value, 'output')
      );

      const pipeline = Pipelines.onion<symbol, symbol>()
        .use(new Tracer('a'))
        .use(new Tracer('b'))
        .use(new Tracer('c'))
        .to(terminal);

      expect(pipeline.run(Symbol('input')).description).toBe(
        'input -> a -> b -> c -> output -> c -> b -> a'
      );
      expect(terminal).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ description: 'input -> a -> b -> c' })
      );
    });

    it('must let middleware change the types it passes on', () => {
      const terminal = vi.fn<Pipeline.Handler<string, string>>(
        value => `${value} -> output`
      );

      const pipeline = Pipelines.onion<symbol, symbol>()
        .use(new Tracer('a'))
        .use(describing)
        .use(appending('b'))
        .to(terminal);

      expectTypeOf(pipeline).toEqualTypeOf<Pipeline<symbol, symbol>>();
      expect(pipeline.run(Symbol('input')).description).toBe(
        'input -> a -> b -> output -> b -> a'
      );
      expect(terminal).toHaveBeenCalledExactlyOnceWith('input -> a -> b');
    });

    it('must leave the builder it was called on unchanged', () => {
      const base = Pipelines.onion<symbol, symbol>().use(new Tracer('a'));

      const short = base.to(value => mutate(value, 'output'));
      const long = base
        .use(new Tracer('b'))
        .to(value => mutate(value, 'output'));

      expect(short.run(Symbol('input')).description).toBe(
        'input -> a -> output -> a'
      );
      expect(long.run(Symbol('input')).description).toBe(
        'input -> a -> b -> output -> b -> a'
      );
    });

    it('must reject middleware that does not take the types passed on to it', () => {
      const builder = Pipelines.onion<symbol, symbol>().use(describing);

      // @ts-expect-error the middleware takes a symbol, but gets a string
      builder.use(new Tracer('a'));
    });
  });

  describe('use with several middleware', () => {
    it('must wrap the middleware in the order given, the first outermost', () => {
      const pipeline = Pipelines.onion<symbol, symbol>()
        .use(new Tracer('a'))
        .use(new Tracer('b'), new Tracer('c'))
        .use(new Tracer('d'))
        .to(value => mutate(value, 'output'));

      expect(pipeline.run(Symbol('input')).description).toBe(
        'input -> a -> b -> c -> d -> output -> d -> c -> b -> a'
      );
    });

    it('must accept a list built at runtime', () => {
      const middleware: Middleware<symbol, symbol>[] = [
        new Tracer('a'),
        new Tracer('b'),
      ];

      const builder = Pipelines.onion<symbol, symbol>().use(...middleware);

      middleware.push(new Tracer('late'));

      expect(
        builder.to(value => mutate(value, 'output')).run(Symbol('input'))
          .description
      ).toBe('input -> a -> b -> output -> b -> a');
    });

    it('must accept no middleware', () => {
      const pipeline = Pipelines.onion<symbol, symbol>()
        .use()
        .to(value => mutate(value, 'output'));

      expect(pipeline.run(Symbol('input')).description).toBe('input -> output');
    });

    it('must reject several middleware when one of them changes the types', () => {
      const builder = Pipelines.onion<symbol, symbol>();

      // @ts-expect-error several middleware must keep the types they are given
      builder.use(new Tracer('a'), describing);
    });
  });

  describe('to', () => {
    it('must use the terminal handler when no middleware is added', () => {
      const input = Symbol('input');

      const terminal = vi.fn<Pipeline.Handler<symbol, symbol>>(value =>
        mutate(value, 'output')
      );

      const pipeline = Pipelines.onion<symbol, symbol>().to(terminal);

      expect(pipeline.run(input).description).toBe('input -> output');
      expect(terminal).toHaveBeenCalledExactlyOnceWith(input);
    });

    it('must reject a terminal handler that does not take the innermost types', () => {
      const builder = Pipelines.onion<symbol, symbol>().use(describing);

      // @ts-expect-error the terminal handler takes a symbol, but gets a string
      builder.to((value: symbol) => value);
    });

    it('must let middleware short-circuit the pipeline without calling the next handler', () => {
      const input = Symbol('input');
      const output = Symbol('output');

      const handle = vi.fn<Middleware<symbol, symbol>['handle']>(() => output);

      const terminal = vi.fn<Pipeline.Handler<string, string>>();

      const pipeline = Pipelines.onion<symbol, symbol>()
        .use({ handle })
        .use(describing)
        .to(terminal);

      expect(pipeline.run(input)).toBe(output);
      expect(handle).toHaveBeenCalledExactlyOnceWith(
        input,
        expect.any(Function)
      );
      expect(terminal).not.toHaveBeenCalled();
    });

    it('must propagate an error thrown by the terminal handler through the middleware', () => {
      const error = new Error('Oops!');

      const pipeline = Pipelines.onion<symbol, symbol>()
        .use(new Tracer('a'))
        .use(describing)
        .to(() => {
          throw error;
        });

      expect(() => pipeline.run(Symbol('input'))).toThrow(error);
    });

    describe('with handlers that return promises', () => {
      it('must resolve to the output of the middleware and terminal handler', async () => {
        const pipeline = Pipelines.onion<symbol, Promise<symbol>>()
          .use(asyncTracer('a'))
          .use(asyncTracer('b'))
          .to(value => Promise.resolve(mutate(value, 'output')));

        const { description } = await pipeline.run(Symbol('input'));

        expect(description).toBe('input -> a -> b -> output -> b -> a');
      });

      it('must reject when the terminal handler rejects', async () => {
        const error = new Error('Oops!');

        const pipeline = Pipelines.onion<symbol, Promise<symbol>>()
          .use(asyncTracer('a'))
          .to(() => Promise.reject(error));

        await expect(pipeline.run(Symbol('input'))).rejects.toBe(error);
      });

      it('must not share state between concurrent runs', async () => {
        const gate = Promise.withResolvers<undefined>();

        const pipeline = Pipelines.onion<symbol, Promise<symbol>>()
          .use(asyncTracer('a'))
          .to(async value => {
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
