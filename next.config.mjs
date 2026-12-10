const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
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
