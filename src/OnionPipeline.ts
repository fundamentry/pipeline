import { Pipeline } from './Pipeline.js';

export namespace OnionPipeline {
  export type Middleware<Input, Output> = (
    next: Pipeline.Handler<Input, Output>
  ) => Pipeline.Handler<Input, Output>;
}

export class OnionPipeline<Input, Output> extends Pipeline<Input, Output> {
  readonly #middleware: readonly OnionPipeline.Middleware<Input, Output>[];

  readonly #terminal: Pipeline.Handler<Input, Output>;

  constructor(
    middleware: readonly OnionPipeline.Middleware<Input, Output>[],
    terminal: Pipeline.Handler<Input, Output>
  ) {
    super();

    this.#middleware = middleware;
    this.#terminal = terminal;
  }

  protected compose(): Pipeline.Handler<Input, Output> {
    return this.#middleware.reduceRight(
      (next, current) => current(next),
      this.#terminal
    );
  }
}
