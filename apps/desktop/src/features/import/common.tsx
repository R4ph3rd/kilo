import {
  Banner,
  Button,
  DataTable,
  FileField,
  Inline,
  Select,
  Stack,
  Text,
  type DataTableColumn,
  type DataTableRow,
} from '@kilo/design-system';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { navigate } from '../../app/router';
import { useServices } from '../../app/services';
import { t } from '../../i18n';
import { createParser, type FileSummary, type Parser } from './parser';

export const SOURCES = ['geskopro', 'autre'] as const;

export const sourceLabel = (source: string): string =>
  (SOURCES as readonly string[]).includes(source) ? t(`import.source.${source}`) : source;

export function SourceSelect({
  value,
  onChange,
}: {
  value: string;
  onChange: (source: string) => void;
}) {
  return (
    <Select
      label={t('import.source.label')}
      hint={t('import.source.hint')}
      options={SOURCES.map((s) => ({ value: s, label: sourceLabel(s) }))}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

/** One parser per wizard: the files are forgotten when it closes. */
export function useParser(): Parser {
  const [parser] = useState(createParser);
  useEffect(() => () => parser.dispose(), [parser]);
  return parser;
}

export function FileErrorBanner({ file }: { file: FileSummary }) {
  if (!file.error) return null;
  return (
    <Banner tone="danger" title={t(`import.file.${file.error}`, { name: file.name })}>
      {t(`import.file.${file.error}.body`)}
    </Banner>
  );
}

export const FILE_ACCEPT = '.csv,.txt,.tsv,.xlsx,.xlsm,.xls,.ods';

export function CsvPicker({
  label,
  hint,
  multiple,
  busy,
  onFiles,
}: {
  label: string;
  hint?: string;
  multiple?: boolean;
  busy?: boolean;
  onFiles: (files: File[]) => void;
}) {
  return (
    <FileField
      label={label}
      hint={hint}
      accept={FILE_ACCEPT}
      multiple={multiple}
      busy={busy}
      busyLabel={t('import.files.reading')}
      onFiles={onFiles}
    />
  );
}

/** True while the open ticket slot holds lines; `check` reads it again just before writing. */
export function useOpenTicket() {
  const { drafts } = useServices();
  const [open, setOpen] = useState(false);
  const alive = useRef(true);
  const check = async () => {
    const slot = await drafts.loadOpen().catch(() => null);
    const has = (slot?.draft.lines.length ?? 0) > 0;
    if (alive.current) setOpen(has);
    return has;
  };
  useEffect(() => {
    alive.current = true;
    void check();
    return () => {
      alive.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drafts]);
  return { open, check };
}

export function TicketOpenBanner() {
  return (
    <Banner
      tone="warning"
      title={t('import.ticket.title')}
      data-testid="import-ticket-open"
      action={
        <Button variant="secondary" onClick={() => navigate('sale')}>
          {t('import.ticket.action')}
        </Button>
      }
    >
      {t('import.ticket.body')}
    </Banner>
  );
}

const PAGE = 50;
const LIST_PAGE = 20;

/** Previous and next, with where one is. Nothing when everything fits on one page. */
function Pager({
  page,
  pages,
  count,
  onPage,
}: {
  page: number;
  pages: number;
  count: number;
  onPage: (page: number) => void;
}) {
  if (pages < 2) return null;
  return (
    <Inline gap={3} align="center">
      <Button variant="secondary" disabled={page === 0} onClick={() => onPage(page - 1)}>
        {t('import.page.previous')}
      </Button>
      <Text variant="caption" as="span">
        {t('import.page.position', { page: page + 1, pages, count })}
      </Text>
      <Button variant="secondary" disabled={page === pages - 1} onClick={() => onPage(page + 1)}>
        {t('import.page.next')}
      </Button>
    </Inline>
  );
}

function usePage(count: number, size: number) {
  const [page, setPage] = useState(0);
  const pages = Math.max(1, Math.ceil(count / size));
  const current = Math.min(page, pages - 1);
  return { current, pages, setPage, from: current * size, to: (current + 1) * size };
}

/** A list of blocks that only draws one page. */
export function PagedList<T>({ items, render }: { items: T[]; render: (item: T) => ReactNode }) {
  const p = usePage(items.length, LIST_PAGE);
  return (
    <Stack gap={4}>
      {items.slice(p.from, p.to).map(render)}
      <Pager page={p.current} pages={p.pages} count={items.length} onPage={p.setPage} />
    </Stack>
  );
}

/** A table that only draws one page: a large file never floods the screen. */
export function PagedTable({
  columns,
  rows,
  caption,
}: {
  columns: DataTableColumn[];
  rows: DataTableRow[] | (() => DataTableRow[]);
  caption?: string;
}) {
  const all = typeof rows === 'function' ? rows() : rows;
  const p = usePage(all.length, PAGE);
  return (
    <Stack gap={2}>
      <DataTable caption={caption} columns={columns} rows={all.slice(p.from, p.to)} />
      <Pager page={p.current} pages={p.pages} count={all.length} onPage={p.setPage} />
    </Stack>
  );
}
