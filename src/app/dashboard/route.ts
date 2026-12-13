import dashboardDocument from './document';

export const dynamic = 'force-dynamic';

export function GET() {
  const document = dashboardDocument
    .replace('</head>', '<link rel="stylesheet" href="/dashboard-enhancements.css?v=compact-20261213"></head>')
    .replace('</body>', '<script src="/dashboard-visualizations.js?v=compact-20261213" defer></script><script src="/dashboard-enhancements.js?v=compact-20261213" defer></script><script src="/dashboard-selects.js?v=compact-20261213" defer></script></body>');
  return new Response(document, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
