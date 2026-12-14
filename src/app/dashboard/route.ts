import dashboardDocument from './document';

export const dynamic = 'force-dynamic';

export function GET() {
  const document = dashboardDocument
    .replace('</head>', '<link rel="stylesheet" href="/dashboard-enhancements.css?v=workspace-20261214-r2"><link rel="stylesheet" href="/dashboard-shell.css?v=workspace-20261214-r2"></head>')
    .replace('</body>', '<script src="/dashboard-visualizations.js?v=workspace-20261214-r2" defer></script><script src="/dashboard-enhancements.js?v=workspace-20261214-r2" defer></script><script src="/dashboard-shell.js?v=workspace-20261214-r2" defer></script><script src="/dashboard-selects.js?v=workspace-20261214-r2" defer></script></body>');
  return new Response(document, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
