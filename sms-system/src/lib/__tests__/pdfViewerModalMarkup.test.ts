import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

// The Report Card, Progress Report and Report Builder modals render through components/reports/PdfViewerModal.tsx,
// which is the shared dialog's fullscreen look (components/DialogShell.tsx). The QA institution has no report cards,
// so they can't be opened in a browser there; this renders each modal to HTML, with the PDF engine and the document
// components stubbed, and checks what each puts in the viewer: the title in the dark bar, the download link with its
// file name, and the document filling the rest.

vi.mock('@react-pdf/renderer', async () => {
  const { createElement: h } = await import('react');
  return {
    PDFDownloadLink: ({ fileName, className, children }: { fileName: string; className?: string; children: (s: { loading: boolean }) => unknown }) =>
      h('a', { 'data-file': fileName, className }, children({ loading: false }) as never),
    PDFViewer: ({ width, height, showToolbar, children }: { width: string; height: string; showToolbar: boolean; children: unknown }) =>
      h('div', { 'data-viewer': `${width} ${height} ${showToolbar}` }, children as never),
  };
});
vi.mock('../../components/reportCard/ReportCardPDF', () => ({ ReportCardPDF: () => null }));
vi.mock('../../components/progressReport/ProgressReportPDF', () => ({ ProgressReportPDF: () => null }));
vi.mock('../../components/reportCard/ReportBuilderPDF', () => ({ ReportBuilderPDF: () => null }));

const { default: ReportCardPDFModal } = await import('../../components/reportCard/ReportCardPDFModal');
const { default: ProgressReportPDFModal } = await import('../../components/progressReport/ProgressReportPDFModal');
const { default: ReportBuilderPDFModal } = await import('../../components/reportCard/ReportBuilderPDFModal');

const expectViewer = (html: string, title: string, file: string) => {
  expect(html).toContain('role="dialog"');
  expect(html).toContain('data-fullscreen="true"');
  expect(html).toContain('data-variant="fullscreen"');
  const bar = html.slice(html.indexOf('dialog-fullscreen-bar'));
  // the title, then the download link, then the X, in the dark bar
  expect(bar.indexOf(`${title}</h2>`)).toBeGreaterThan(-1);
  expect(bar.indexOf(`<a data-file="${file}" class="text-sky-300 hover:underline text-xs">Download PDF</a>`)).toBeGreaterThan(
    bar.indexOf(`${title}</h2>`),
  );
  expect(bar.indexOf('aria-label="Close"')).toBeGreaterThan(bar.indexOf('Download PDF'));
  expect(html).toContain('<div class="min-h-0 flex-1"><div data-viewer="100% 100% false"></div></div>');
};

describe('the three PDF modals open in the fullscreen viewer', () => {
  it('Report Card', () => {
    const html = renderToStaticMarkup(
      createElement(ReportCardPDFModal, { data: { studentName: 'Lee, Ann', termName: 'Term 1' } as never, onClose: () => undefined }),
    );
    expectViewer(html, 'Report Card — Lee, Ann · Term 1', 'report-card-Lee-Ann-Term-1.pdf');
  });

  it('Progress Report', () => {
    const html = renderToStaticMarkup(
      createElement(ProgressReportPDFModal, { data: { studentName: 'Ann Lee', termName: 'Easter Term' } as never, onClose: () => undefined }),
    );
    expectViewer(html, 'Progress Report — Ann Lee · Easter Term', 'progress-report-Ann-Lee-Easter-Term.pdf');
  });

  it('Report Builder, with and without a term', () => {
    const base = { displayColumns: [], result: {}, institutionName: 'S', generatedBy: 'G', onClose: () => undefined } as never;
    const withTerm = renderToStaticMarkup(
      createElement(ReportBuilderPDFModal, { ...(base as object), config: { name: 'Honour Roll!' }, termName: 'Term 2' } as never),
    );
    expectViewer(withTerm, 'Honour Roll! · Term 2', 'honour-roll-term-2.pdf');
    const noTerm = renderToStaticMarkup(
      createElement(ReportBuilderPDFModal, { ...(base as object), config: { name: 'Honour Roll!' }, termName: '' } as never),
    );
    expectViewer(noTerm, 'Honour Roll!', 'honour-roll.pdf');
  });
});
