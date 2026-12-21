[![make.fun · u-hazel-marten-61-8892-fastest-phone-normalizer-bf083984](https://make.fun/badge/u-hazel-marten-61-8892-fastest-phone-normalizer-bf083984.svg)](https://make.fun/bounty/u-hazel-marten-61-8892-fastest-phone-normalizer-bf083984?utm_source=github&utm_medium=readme&utm_campaign=u-hazel-marten-61-8892-fastest-phone-normalizer-bf083984)
[![rank](https://make.fun/badge/u-hazel-marten-61-8892-fastest-phone-normalizer-bf083984/ages1982/makefun-phone-normalizer-20261221/rank.svg)](https://make.fun/bounty/u-hazel-marten-61-8892-fastest-phone-normalizer-bf083984/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-hazel-marten-61-8892-fastest-phone-normalizer-bf083984)
[![reward](https://make.fun/badge/u-hazel-marten-61-8892-fastest-phone-normalizer-bf083984/ages1982/makefun-phone-normalizer-20261221/reward.svg)](https://make.fun/bounty/u-hazel-marten-61-8892-fastest-phone-normalizer-bf083984?utm_source=github&utm_medium=readme&utm_campaign=u-hazel-marten-61-8892-fastest-phone-normalizer-bf083984)

# One Pass Over the Bytes

One-pass byte program that normalizes messy international phone numbers to E.164 (or INVALID) by the brief's seven steps and 46-code table. Extension tails are dropped, noise is removed, + / 00 / 011 /
no-prefix and North-American ten-digit forms are read in the brief's order,
one trunk 0 is dropped where the table has one, and Italy keeps its 0.
The 46 calling codes are packed into one lookup array and answers are
written into one output buffer, with no per-line strings. main.ts is a
one-line import of solve.mjs so Node's type-stripping stays cheap.
Reads the only file in /input and writes the matching .out in /output;
with no /input it reads stdin and writes stdout.

## Run it

```sh
printf '+1 (415) 555-2671\n0044 20 7946 0958\n555-0199\n' | node main.ts
```
