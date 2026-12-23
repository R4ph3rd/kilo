import { useEffect, useRef } from 'react';
import { t } from '../i18n';

let firstPage = true;

/** Test hook: the first page of a session does not steal focus, the next ones do. */
export function resetFirstPage(): void {
  firstPage = true;
}

/** True when focus should move to the heading: every page but the first of the session. Uses up the exemption. */
export function consumeFocusTurn(): boolean {
  const move = !firstPage;
  firstPage = false;
  return move;
}

interface Props {
  /** Visible heading, the one `h1` of the page. */
  title: string;
  /** Text of the browser tab, defaults to the heading. */
  tabTitle?: string;
  storeName: string;
  /** False on the loading and error screens: they must not use up the first-page exemption. */
  manageFocus?: boolean;
}

/** The page `h1`. Sets the tab title and moves focus here on every route change (not on first load). */
export function PageTitle({ title, tabTitle, storeName, manageFocus = true }: Props) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!manageFocus) return;
    if (!firstPage) ref.current?.focus({ preventScroll: false });
    firstPage = false;
  }, [manageFocus]);
  useEffect(() => {
    document.title = `${tabTitle ?? title} · ${storeName || t('error.siteName')}`;
  }, [tabTitle, title, storeName]);
  return (
    <h1 className="display-lg" tabIndex={-1} ref={ref}>
      {title}
    </h1>
  );
}
