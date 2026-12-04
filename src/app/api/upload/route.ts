import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { writeFile, mkdir } from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import {
  ALLOWED_UPLOAD_EXTENSIONS,
  MAX_UPLOAD_FILE_SIZE,
  getUploadDir,
  validateUploadedFileContent,
} from '@/lib/storage';
import { isReadOnlySupervisor } from '@/lib/permissions';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });
    }

    if (isReadOnlySupervisor(user)) {
      return NextResponse.json(
        { error: 'Gerência/Supervisão possui permissão apenas de visualização.' },
        { status: 403 }
      );
    }

    const formData = await req.formData();
    const files = formData
      .getAll('files')
      .filter((entry): entry is File => entry instanceof File && Boolean(entry.name));

    if (files.length === 0) {
      const singleFile = formData.get('file');
      if (singleFile instanceof File && singleFile.name) {
        files.push(singleFile);
      }
    }

    if (files.length === 0) {
      return NextResponse.json(
        { error: 'Nenhum arquivo enviado.' },
        { status: 400 }
      );
    }

    if (files.length > 20) {
      return NextResponse.json(
        { error: 'Limite máximo de 20 arquivos por envio.' },
        { status: 400 }
      );
    }

    const uploadDir = getUploadDir();
    await mkdir(uploadDir, { recursive: true });

    const uploadedResults = [];

    for (const file of files) {
      if (file.size > MAX_UPLOAD_FILE_SIZE) {
        return NextResponse.json(
          { error: `O arquivo ${file.name} excede o limite máximo de 30MB.` },
          { status: 400 }
        );
      }

      const originalName = path.basename(file.name);
      const ext = path.extname(originalName).toLowerCase();

      if (!ALLOWED_UPLOAD_EXTENSIONS.has(ext)) {
        return NextResponse.json(
          {
            error: `Extensão '${ext}' não permitida. Apenas PDF, XML, Planilhas (XLSX, XLS, CSV), Documentos e Imagens são aceitos.`,
          },
          { status: 400 }
        );
      }

      const arrayBuffer = await file.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);

      const contentCheck = validateUploadedFileContent(ext, buffer);
      if (!contentCheck.valid) {
        return NextResponse.json(
          { error: contentCheck.error || 'Conteúdo de arquivo inválido.' },
          { status: 400 }
        );
      }

      const hash = crypto.randomBytes(8).toString('hex');
      const sanitizedBase =
        originalName
          .slice(0, originalName.length - ext.length)
          .replace(/[^a-zA-Z0-9_-]/g, '_')
          .substring(0, 40) || 'arquivo';
      const uniqueFileName = `${Date.now()}-${hash}-${sanitizedBase}${ext}`;
      const filePath = path.join(uploadDir, uniqueFileName);

      await writeFile(filePath, buffer);

      uploadedResults.push({
        url: `/api/files/${uniqueFileName}`,
        name: originalName,
        size: file.size,
      });
    }

    return NextResponse.json({
      success: true,
      files: uploadedResults,
      file: uploadedResults[0] || null,
    });
  } catch (error) {
    console.error('Erro no upload de arquivo:', error);
    return NextResponse.json(
      { error: 'Erro interno ao processar upload de arquivo.' },
      { status: 500 }
    );
  }
}
