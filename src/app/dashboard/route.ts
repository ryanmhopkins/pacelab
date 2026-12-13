import dashboardDocument from './document';

export const dynamic = 'force-dynamic';

export function GET() {
  return new Response(dashboardDocument, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
