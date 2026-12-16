import { Pipeline } from './Pipeline.js';

export namespace OnionPipeline {
  export interface Middleware<Input, Output> {
    handle: (input: Input, next: Pipeline.Handler<Input, Output>) => Output;
  }
}

export class OnionPipeline<Input, Output> extends Pipeline<Input, Output> {
  readonly #middleware: readonly OnionPipeline.Middleware<Input, Output>[];

  readonly #terminal: Pipeline.Handler<Input, Output>;

  constructor(
    middleware: readonly OnionPipeline.Middleware<Input, Output>[],
    terminal: Pipeline.Handler<Input, Output>
  ) {
    super();

    this.#middleware = [...middleware];
    this.#terminal = terminal;
  }

  protected compose(): Pipeline.Handler<Input, Output> {
    return this.#middleware.reduceRight(
      (next, current) => input => current.handle(input, next),
      this.#terminal
    );
  }
}
