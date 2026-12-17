import { OnionBuilder } from './OnionBuilder.js';

export class Pipelines {
  static onion<Input, Output>(): OnionBuilder<Input, Output, Input, Output> {
    return new OnionBuilder<Input, Output, Input, Output>(handler => handler);
  }
}
