/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  serverExternalPackages: ['@remotion/bundler', '@remotion/renderer', 'msedge-tts'],
};

export default nextConfig;
