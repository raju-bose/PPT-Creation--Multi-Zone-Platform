const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  async headers() {
    return [{ source: '/assets/:path*', headers: [{ key: 'Cache-Control', value: 'no-cache' }] }, { source: '/assets/:path*', has: [{ type: 'query', key: 'v' }], headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] }, { source: '/', headers: [{ key: 'Cache-Control', value: 'no-cache' }] }, { source: '/platform.html', headers: [{ key: 'Cache-Control', value: 'no-cache' }] }, { source: '/projects', headers: [{ key: 'Cache-Control', value: 'no-cache' }] }, { source: '/projects.html', headers: [{ key: 'Cache-Control', value: 'no-cache' }] }, { source: '/coord/:path*', headers: [{ key: 'Cache-Control', value: 'no-cache' }] }, { source: '/app-sw.js', headers: [{ key: 'Cache-Control', value: 'no-cache' }, { key: 'Service-Worker-Allowed', value: '/' }] }, { source: '/clearance/:path*', headers: [{ key: 'Cache-Control', value: 'no-store, must-revalidate' }] }, { source: '/clearance/sw.js', headers: [{ key: 'Cache-Control', value: 'no-store, must-revalidate' }, { key: 'Service-Worker-Allowed', value: '/clearance' }] }, { source: '/clearance', headers: [{ key: 'Cache-Control', value: 'no-store, must-revalidate' }] }];
  },
  async rewrites() {
    return { beforeFiles: [], afterFiles: [
      { source: '/projects', destination: '/projects.html' },
      { source: '/site-certificate', destination: '/site-certificate/index.html' },
      { source: '/materials', destination: '/materials/index.html' },
      { source: '/irp', destination: '/irp/index.html' },
      { source: '/site-cert', destination: '/site-cert/index.html' },
      { source: '/site-cert/', destination: '/site-cert/index.html' },
      { source: '/coord', destination: '/coord/index.html' },
      { source: '/reco', destination: '/reco/index.html' },
      { source: '/pending', destination: '/pending/index.html' },
      { source: '/clearance', destination: '/clearance/index.html' },
      { source: '/signoff', destination: '/signoff/index.html' },
      { source: '/portal', destination: '/portal/index.html' },
      { source: '/activity', destination: '/activity/index.html' },
      { source: '/users', destination: '/users/index.html' },
      { source: '/mateval', destination: '/mateval/index.html' },
      { source: '/mateval/', destination: '/mateval/index.html' },
      { source: '/dpr', destination: '/dpr/index.html' },
    ],
    // every path that matches no page, file or API ends in the security trap (it answers 404)
    fallback: [{ source: '/:path*', destination: '/api/sec?p=/:path*' }] };
  },
};

export default nextConfig;
