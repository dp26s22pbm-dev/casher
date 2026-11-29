import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";

// Lets `next dev` use the local D1 database defined in wrangler.jsonc.
initOpenNextCloudflareForDev();

/** @type {import("next").NextConfig} */
export default { reactStrictMode: true };
