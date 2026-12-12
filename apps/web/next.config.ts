import path from "node:path";
import type { NextConfig } from "next";
import { withEve } from "eve/next";

const nextConfig: NextConfig = {};

export default withEve(nextConfig, {
  eveRoot: path.resolve(import.meta.dirname, "../.."),
});
