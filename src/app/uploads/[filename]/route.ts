import { NextRequest } from 'next/server';
import { GET as servePrivateFile } from '@/app/api/files/[filename]/route';

export const dynamic = 'force-dynamic';

export async function GET(
  req: NextRequest,
  context: { params: { filename: string } }
) {
  return servePrivateFile(req, context);
}
