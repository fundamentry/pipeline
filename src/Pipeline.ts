export namespace Pipeline {
  export type Handler<Input, Output> = (input: Input) => Output;
}

export class Pipeline<Input, Output> {
  readonly #handler: Pipeline.Handler<Input, Output>;

  constructor(handler: Pipeline.Handler<Input, Output>) {
    this.#handler = handler;
  }

  run(input: Input): Output {
    return this.#handler(input);
  }
}
