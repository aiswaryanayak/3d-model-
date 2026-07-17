/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  
  // Use Turbopack (default in Next.js 16+)
  // Empty config to acknowledge we're using Turbopack
  turbopack: {},
  
  // Configure webpack for ONNX Runtime Web (fallback if needed)
  webpack: (config, { isServer }) => {
    if (!isServer) {
      // Ignore node-specific modules in browser builds
      config.resolve.fallback = {
        ...config.resolve.fallback,
        fs: false,
        path: false,
        crypto: false,
      }
    }
    
    return config
  },
  
  // Allow WASM files to be served
  async headers() {
    return [
      {
        source: '/(.*).wasm',
        headers: [
          {
            key: 'Content-Type',
            value: 'application/wasm',
          },
        ],
      },
      {
        source: '/models/(.*)',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable',
          },
        ],
      },
    ]
  },
}

module.exports = nextConfig
