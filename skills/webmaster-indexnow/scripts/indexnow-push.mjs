#!/usr/bin/env node
import { run } from './indexnow.mjs';

run(process.argv.slice(2), process.env, fetch).catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
