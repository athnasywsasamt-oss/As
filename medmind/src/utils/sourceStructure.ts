import { DocumentPage, SMR_SEQUENCE, TopicOutline } from '../types';

const ALL_CATEGORIES = SMR_SEQUENCE.map((s) => s.id);

interface DetectedHeading {
  title: string;
  level: 1 | 2;
  pageNumber: number;
  snippet: string;
}

function classifyHeadingLine(rawLine: string): { title: string; level: 1 | 2 } | null {
  const line = rawLine.trim();
  if (line.length < 4 || line.length > 95) return null;
  if (/^[-*•·]/.test(line)) return null;
  if (/^---/.test(line)) return null;
  if (/[.,;]$/.test(line)) return null;

  // Markdown headings (#, ##, ###)
  const mdMatch = line.match(/^(#{1,3})\s+(.+)$/);
  if (mdMatch) {
    return {
      title: mdMatch[2].trim(),
      level: mdMatch[1].length === 1 ? 1 : 2,
    };
  }

  // Numbered subheadings (e.g., 1.1 Definition, 2.3 Risk Factors)
  if (/^\d+\.\d+(\.\d+)?\s+\S+/.test(line)) {
    return { title: line, level: 2 };
  }

  // Chapter / Section / Numbered main headings (e.g., "Chapter 14: ...", "2. Risk Factors ...")
  if (/^(chapter|section|part|unit|module)\s+[\dIVXLC]+[:.\s-]/i.test(line)) {
    return { title: line, level: 1 };
  }
  if (/^\d+\.\s+[A-Z\u0600-\u06FF]/.test(line) && line.length <= 75) {
    return { title: line, level: 1 };
  }

  // Uppercase headings (e.g., "CLINICAL PRESENTATION")
  const alphaOnly = line.replace(/[^A-Za-z]/g, '');
  if (
    alphaOnly.length >= 4 &&
    alphaOnly === alphaOnly.toUpperCase() &&
    line.split(/\s+/).length <= 8
  ) {
    return { title: line, level: 1 };
  }

  return null;
}

/**
 * Deterministic source-structure parser:
 * Preserves the uploaded source's exact headings, subheadings, sequence, and content
 * without inventing, renaming, classifying, or omitting any sections.
 */
export function buildPreservedSourceOutline(
  documentId: string,
  title: string,
  subject: string,
  pages: DocumentPage[],
): TopicOutline[] {
  const totalPages = Math.max(1, pages.length);

  const fullArticleEntry: TopicOutline = {
    id: `topic_${documentId}_full`,
    documentId,
    title,
    subject: subject || 'Uploaded Medical Source',
    summary: `Complete original uploaded source (${totalPages} ${
      totalPages === 1 ? 'page' : 'pages'
    }, all original headings preserved in sequence).`,
    pageStart: 1,
    pageEnd: totalPages,
    categoriesAvailable: ALL_CATEGORIES,
    structureKind: 'full_article',
  };

  const detected: DetectedHeading[] = [];
  const seenKey = new Set<string>();

  for (const page of pages) {
    const lines = page.text.split('\n');
    for (let i = 0; i < lines.length; i++) {
      const match = classifyHeadingLine(lines[i]);
      if (!match) continue;
      const dedupeKey = `${page.pageNumber}_${match.title.toLowerCase()}`;
      if (seenKey.has(dedupeKey)) continue;
      seenKey.add(dedupeKey);

      const nextLine = lines
        .slice(i + 1)
        .find((l) => l.trim().length > 10)
        ?.trim()
        .slice(0, 140);

      detected.push({
        title: match.title,
        level: match.level,
        pageNumber: page.pageNumber,
        snippet: nextLine || `Original section on page ${page.pageNumber}`,
      });
    }
  }

  const sectionEntries: TopicOutline[] = detected.map((h, idx) => {
    // End at the page where the next same-or-higher level heading begins (inclusive if same page)
    let pageEnd = totalPages;
    for (let j = idx + 1; j < detected.length; j++) {
      if (detected[j].level <= h.level && detected[j].pageNumber > h.pageNumber) {
        pageEnd = detected[j].pageNumber - 1;
        break;
      }
      if (detected[j].level <= h.level && detected[j].pageNumber === h.pageNumber) {
        pageEnd = h.pageNumber;
        break;
      }
    }

    return {
      id: `sec_${documentId}_${idx + 1}`,
      documentId,
      title: h.title,
      subject: subject || 'Original Section',
      summary: h.snippet,
      pageStart: h.pageNumber,
      pageEnd: Math.max(h.pageNumber, pageEnd),
      categoriesAvailable: ALL_CATEGORIES,
      structureKind: 'original_section',
      sectionLevel: h.level,
    };
  });

  return [fullArticleEntry, ...sectionEntries];
}
