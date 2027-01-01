// Story parameters for the states a component takes in the apps: the width of the area it sits in
// and the viewport that drives the media queries. The Figma generator renders each at that size, so
// that screens are instances of these stories.
const at = (width: number, viewport: 'kiloPhone390' | 'kiloDesktop1440') => ({
  kiloWidth: width,
  viewport: { defaultViewport: viewport },
});

/** On a phone, 358 px is the page column (390 px less the gutters). */
export const phone = (width = 358) => at(width, 'kiloPhone390');
/** On a desktop, 1200 px is the page column. */
export const desk = (width = 1200) => at(width, 'kiloDesktop1440');
