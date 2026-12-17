import { type Middleware } from './Middleware.js';
import { Pipeline } from './Pipeline.js';

export namespace OnionBuilder {
  export type Stack<Input, Output, NextInput, NextOutput> = (
    next: Pipeline.Handler<NextInput, NextOutput>
  ) => Pipeline.Handler<Input, Output>;
}

export class OnionBuilder<Input, Output, NextInput, NextOutput> {
  readonly #stack: OnionBuilder.Stack<Input, Output, NextInput, NextOutput>;

  constructor(stack: OnionBuilder.Stack<Input, Output, NextInput, NextOutput>) {
    this.#stack = stack;
  }

  use<InnerInput = NextInput, InnerOutput = NextOutput>(
    middleware: Middleware<NextInput, NextOutput, InnerInput, InnerOutput>
  ): OnionBuilder<Input, Output, InnerInput, InnerOutput>;

  use(
    ...middleware: readonly Middleware<NextInput, NextOutput>[]
  ): OnionBuilder<Input, Output, NextInput, NextOutput>;

  use(...middleware: readonly Middleware<NextInput, NextOutput>[]) {
    return new OnionBuilder((next: Pipeline.Handler<NextInput, NextOutput>) =>
      this.#stack(
        middleware.reduceRight(
          (inner, current) => input => current.handle(input, inner),
          next
        )
      )
    );
  }

  to(
    terminal: Pipeline.Handler<NextInput, NextOutput>
  ): Pipeline<Input, Output> {
    return new Pipeline(this.#stack(terminal));
  }
}
