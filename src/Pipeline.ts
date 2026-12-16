export namespace Pipeline {
  export type Handler<Input, Output> = (input: Input) => Output;
}

export abstract class Pipeline<Input, Output> {
  #handler?: Pipeline.Handler<Input, Output>;

  protected abstract compose(): Pipeline.Handler<Input, Output>;

  run(input: Input): Output {
    this.#handler ??= this.compose();

    return this.#handler(input);
  }
}
