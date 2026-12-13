import dashboardDocument from './document';

export const dynamic = 'force-dynamic';

export function GET() {
  const document = dashboardDocument
    .replace('</head>', '<link rel="stylesheet" href="/dashboard-enhancements.css"></head>')
    .replace('</body>', '<script src="/dashboard-visualizations.js" defer></script><script src="/dashboard-enhancements.js" defer></script><script src="/dashboard-selects.js" defer></script></body>');
  return new Response(document, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
