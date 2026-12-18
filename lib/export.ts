import { isSafeHttpUrl } from '@/lib/format';

type ResearchPayload = {
  title?: string;
  competitor?: string;
  overview?: string;
  positioning?: string;
  offerings?: { name: string; description: string }[];
  strengths?: string[];
  opportunitiesForPalisson?: string[];
  recommendedActions?: string[];
  sources?: { title?: string; url: string }[];
  searchMeta?: {
    totalQueries: number;
    succeeded: number;
    failed: number;
    failedQueries?: { query: string; error: string }[];
  };
};

function pdfSafe(input: string): string {
  return (input ?? '')
    .replace(/\u2192/g, '->')
    .replace(/\u2190/g, '<-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2026/g, '...')
    .replace(/[\u2022\u25CF]/g, '-')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u00A0/g, ' ')
    .replace(/[^\x09\x0A\x0D\x20-\x7E\xA0-\xFF]/g, '');
}

export async function researchToPdf(payload: ResearchPayload): Promise<Blob> {
  const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib');
  const pdfDoc = await PDFDocument.create();
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const bold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const pageSize: [number, number] = [595.28, 841.89];
  const margin = 48;
  const ink = rgb(0.07, 0.1, 0.12);
  const muted = rgb(0.24, 0.28, 0.32);

  let page = pdfDoc.addPage(pageSize);
  let y = page.getSize().height - margin;
  const maxWidth = page.getSize().width - margin * 2;

  function newPage() {
    page = pdfDoc.addPage(pageSize);
    y = page.getSize().height - margin;
  }

  function ensure(heightNeeded: number) {
    if (y - heightNeeded < margin) newPage();
  }

  function wrap(text: string, f: any, size: number, width: number): string[] {
    const paragraphs = text.split(/\r?\n/);
    const lines: string[] = [];
    for (const para of paragraphs) {
      if (!para.trim()) {
        lines.push('');
        continue;
      }
      const words = para.split(/\s+/);
      let line = '';
      for (const w of words) {
        const test = line ? `${line} ${w}` : w;
        if (f.widthOfTextAtSize(test, size) <= width) {
          line = test;
        } else {
          if (line) lines.push(line);
          line = w;
        }
      }
      if (line) lines.push(line);
    }
    return lines;
  }

  function drawWrapped(
    text: string,
    opts: {
      f: any;
      size: number;
      lineHeight: number;
      gapBefore?: number;
      gapAfter?: number;
      color?: any;
    }
  ) {
    if (opts.gapBefore) {
      ensure(opts.gapBefore);
      y -= opts.gapBefore;
    }
    const lines = wrap(pdfSafe(text), opts.f, opts.size, maxWidth);
    for (const line of lines) {
      ensure(opts.lineHeight);
      if (line) {
        page.drawText(line, {
          x: margin,
          y: y - opts.size,
          size: opts.size,
          font: opts.f,
          color: opts.color ?? ink,
        });
      }
      y -= opts.lineHeight;
    }
    if (opts.gapAfter) y -= opts.gapAfter;
  }

  const title =
    payload.title ||
    (payload.competitor
      ? `Competitor Research: ${payload.competitor}`
      : 'Competitor Research');

  drawWrapped(title, { f: bold, size: 17, lineHeight: 22, gapAfter: 6 });

  if (payload.searchMeta && payload.searchMeta.failed > 0) {
    drawWrapped(
      `Note: ${payload.searchMeta.failed} of ${payload.searchMeta.totalQueries} search queries failed; this document may be incomplete.`,
      { f: font, size: 9.5, lineHeight: 13, gapAfter: 8, color: muted }
    );
  }

  function heading(t: string) {
    drawWrapped(t, {
      f: bold,
      size: 12.5,
      lineHeight: 16,
      gapBefore: 10,
      gapAfter: 3,
    });
  }

  function paragraph(t: string) {
    drawWrapped(t, { f: font, size: 10.5, lineHeight: 14.5, gapAfter: 4 });
  }

  function bullet(t: string) {
    drawWrapped(`- ${t}`, { f: font, size: 10.5, lineHeight: 14.5, gapAfter: 2 });
  }

  if (payload.overview) {
    heading('Overview');
    paragraph(payload.overview);
  }
  if (payload.positioning) {
    heading('Positioning');
    paragraph(payload.positioning);
  }
  if (payload.offerings?.length) {
    heading('Offerings');
    for (const o of payload.offerings) bullet(`${o.name}: ${o.description}`);
  }
  if (payload.strengths?.length) {
    heading('Strengths');
    for (const s of payload.strengths) bullet(s);
  }
  if (payload.opportunitiesForPalisson?.length) {
    heading('Opportunities for Palisson Tech & Media');
    for (const o of payload.opportunitiesForPalisson) bullet(o);
  }
  if (payload.recommendedActions?.length) {
    heading('Recommended actions');
    for (const a of payload.recommendedActions) bullet(a);
  }

  const safeSources = (payload.sources ?? []).filter((s) => isSafeHttpUrl(s.url));
  if (safeSources.length) {
    heading('Sources');
    safeSources.forEach((s, i) => {
      drawWrapped(`${i + 1}. ${s.title || s.url}`, {
        f: font,
        size: 10,
        lineHeight: 13.5,
        gapAfter: 1,
      });
      if (s.title && s.title !== s.url) {
        drawWrapped(s.url, {
          f: font,
          size: 8.5,
          lineHeight: 11,
          gapAfter: 3,
          color: muted,
        });
      }
    });
  }

  const bytes = await pdfDoc.save();
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  return new Blob([buffer], { type: 'application/pdf' });
}

export async function researchToDocx(payload: ResearchPayload): Promise<Blob> {
  const docx = await import('docx');
  const { Document, Packer, Paragraph, TextRun, HeadingLevel, ExternalHyperlink } = docx;

  const children: any[] = [];

  const title =
    payload.title ||
    (payload.competitor
      ? `Competitor Research: ${payload.competitor}`
      : 'Competitor Research');

  children.push(new Paragraph({ text: title, heading: HeadingLevel.HEADING_1 }));

  if (payload.searchMeta && payload.searchMeta.failed > 0) {
    children.push(
      new Paragraph({
        children: [
          new TextRun({
            text: `Note: ${payload.searchMeta.failed} of ${payload.searchMeta.totalQueries} search queries failed; this document may be incomplete.`,
            italics: true,
          }),
        ],
      })
    );
  }

  const addHeading = (text: string) =>
    children.push(new Paragraph({ text, heading: HeadingLevel.HEADING_2 }));

  const addPara = (text: string) =>
    children.push(new Paragraph({ children: [new TextRun({ text: text ?? '' })] }));

  const addBullet = (text: string) =>
    children.push(new Paragraph({ text, bullet: { level: 0 } }));

  if (payload.overview) {
    addHeading('Overview');
    addPara(payload.overview);
  }
  if (payload.positioning) {
    addHeading('Positioning');
    addPara(payload.positioning);
  }
  if (payload.offerings?.length) {
    addHeading('Offerings');
    for (const o of payload.offerings) addBullet(`${o.name}: ${o.description}`);
  }
  if (payload.strengths?.length) {
    addHeading('Strengths');
    for (const s of payload.strengths) addBullet(s);
  }
  if (payload.opportunitiesForPalisson?.length) {
    addHeading('Opportunities for Palisson Tech & Media');
    for (const o of payload.opportunitiesForPalisson) addBullet(o);
  }
  if (payload.recommendedActions?.length) {
    addHeading('Recommended actions');
    for (const a of payload.recommendedActions) addBullet(a);
  }

  const safeSources = (payload.sources ?? []).filter((s) => isSafeHttpUrl(s.url));
  if (safeSources.length) {
    addHeading('Sources');
    safeSources.forEach((s, i) => {
      children.push(
        new Paragraph({
          children: [
            new TextRun({ text: `${i + 1}. ` }),
            new ExternalHyperlink({
              link: s.url,
              children: [
                new TextRun({ text: s.title || s.url, style: 'Hyperlink' }),
              ],
            }),
          ],
        })
      );
    });
  }

  const doc = new Document({
    sections: [{ properties: {}, children }],
  });

  return await Packer.toBlob(doc);
}