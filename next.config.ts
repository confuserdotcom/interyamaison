import type { NextConfig } from "next";

const config: NextConfig = {
  // one drawn 404 for every address that matches nothing (the root layout sits under [lang])
  experimental: { globalNotFound: true },
  async redirects() {
    return [{ source: "/", destination: "/fr", permanent: false }];
  },
};

export default config;
