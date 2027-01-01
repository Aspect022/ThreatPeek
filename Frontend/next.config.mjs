/** @type {import('next').NextConfig} */
const nextConfig = {
  async redirects() {
    return [{ source: '/dashboard/:page(logs|alerts|advance)', destination: '/logwatch', permanent: false }]
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
  typescript: {
    ignoreBuildErrors: true,
  },
  images: {
    unoptimized: true,
  },
}

export default nextConfig
