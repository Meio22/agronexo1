import workerSrc from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

export const MAX_PAGINAS_FOTO = 15;
const parou = (s: AbortSignal) => { if (s.aborted) throw new DOMException('Leitura parada', 'AbortError'); };

/** Texto do PDF. Se ele for uma foto do papel, reconhece as letras aqui mesmo, no navegador. */
export async function lerPdf(arquivo: File, avisar: (t: string) => void, signal: AbortSignal): Promise<{ texto: string; escaneado: boolean; paginas: number }> {
  avisar('Abrindo o PDF...');
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = workerSrc;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await arquivo.arrayBuffer()), isEvalSupported: false }).promise.catch((e: Error) => {
    throw new Error(e.name === 'PasswordException' ? 'Este PDF tem senha. Salve uma cópia sem senha e envie de novo.' : 'Não foi possível abrir este PDF. Confira o arquivo.');
  });
  try {
    let texto = '';
    for (let n = 1; n <= doc.numPages; n++) {
      parou(signal);
      avisar(`Lendo a página ${n} de ${doc.numPages}...`);
      const c = await (await doc.getPage(n)).getTextContent();
      texto += c.items.map((i) => ('str' in i ? i.str + (i.hasEOL ? '\n' : ' ') : '')).join('') + '\n\n';
    }
    if (texto.replace(/\s/g, '').length >= 300 * Math.min(doc.numPages, 2)) return { texto, escaneado: false, paginas: doc.numPages };

    avisar('O PDF é uma foto do papel. Preparando o reconhecimento das letras...');
    const { createWorker } = await import('tesseract.js');
    // Só o leitor é baixado da internet; as páginas não saem do computador
    const worker = await createWorker('por').catch(() => { throw new Error('Não foi possível carregar o leitor de PDF escaneado. Confira a internet e tente de novo.'); });
    try {
      texto = '';
      const total = Math.min(doc.numPages, MAX_PAGINAS_FOTO);
      for (let n = 1; n <= total; n++) {
        parou(signal);
        avisar(`Reconhecendo as letras da página ${n} de ${total}...`);
        const pagina = await doc.getPage(n), v1 = pagina.getViewport({ scale: 1 });
        const viewport = pagina.getViewport({ scale: Math.min(3, 2400 / Math.max(v1.width, v1.height)) });
        const canvas = document.createElement('canvas');
        canvas.width = viewport.width; canvas.height = viewport.height;
        await pagina.render({ canvasContext: canvas.getContext('2d')!, viewport }).promise;
        texto += (await worker.recognize(canvas)).data.text + '\n\n';
      }
      return { texto, escaneado: true, paginas: doc.numPages };
    } finally { await worker.terminate(); }
  } finally { void doc.destroy(); }
}
