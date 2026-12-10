const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  async headers() {
    return [{ source: '/clearance/:path*', headers: [{ key: 'Cache-Control', value: 'no-store, must-revalidate' }] }, { source: '/clearance', headers: [{ key: 'Cache-Control', value: 'no-store, must-revalidate' }] }];
  },
  async rewrites() {
    return [
      { source: '/projects', destination: '/projects.html' },
      { source: '/site-certificate', destination: '/site-certificate/index.html' },
      { source: '/materials', destination: '/materials/index.html' },
      { source: '/clearance', destination: '/clearance/index.html' },
    ];
  },
};

export default nextConfig;
