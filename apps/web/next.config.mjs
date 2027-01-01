/** @type {import('next').NextConfig} */
const config = {
  devIndicators: false,
  poweredByHeader: false,
  experimental: { cpus: 1 },
  async rewrites() {
    const backend = process.env.PLANTIQ_API_ORIGIN;
    if ((backend || process.env.NETLIFY === "true") &&
        (!backend || !/^https:\/\/[a-z0-9.-]+$/i.test(backend))) {
      throw new Error("Set PLANTIQ_API_ORIGIN to the HTTPS origin of the PlantIQ API.");
    }
    return [{ source: "/api/:path*", destination: `${backend || "http://127.0.0.1:8100"}/api/:path*` }];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
          {
            key: "Content-Security-Policy",
            value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'",
          },
        ],
      },
    ];
  },
};
export default config;
