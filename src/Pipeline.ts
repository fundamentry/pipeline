export namespace Pipeline {
  export type Handler<Input, Output> = (input: Input) => Promise<Output>;
}

export abstract class Pipeline<Input, Output> {
  protected abstract compose(): Pipeline.Handler<Input, Output>;

  async run(input: Input): Promise<Output> {
    return this.compose()(input);
  }
}
