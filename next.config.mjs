const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  async rewrites() {
    return [{ source: '/projects', destination: '/projects.html' }];
  },
};

export default nextConfig;
