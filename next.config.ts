import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  logging: {
    // Server actions receive form payloads (including passwords) as
    // arguments. Disable Next.js' invocation logging so those payloads
    // are never printed to the terminal.
    serverFunctions: false,
  },
};

export default nextConfig;
