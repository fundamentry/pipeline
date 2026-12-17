import { type Pipeline } from './Pipeline.js';

export interface Middleware<
  Input,
  Output,
  NextInput = Input,
  NextOutput = Output,
> {
  handle: (
    input: Input,
    next: Pipeline.Handler<NextInput, NextOutput>
  ) => Output;
}
