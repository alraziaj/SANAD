import { ar } from "./ar";

type DeepString<T> = T extends string
  ? string
  : T extends ReadonlyArray<infer U>
    ? readonly DeepString<U>[]
    : T extends object
      ? { -readonly [K in keyof T]: DeepString<T[K]> }
      : T;

/** Structure from `ar`; leaf values are `string` so locale files can use different copy. */
export type Messages = DeepString<typeof ar>;
