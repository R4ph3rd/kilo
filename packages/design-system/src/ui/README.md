# Base layer (shadcn/ui)

Internal building blocks of `@kilo/design-system`. **Not exported.** Apps import indexed components from
`@kilo/design-system` only, never from `src/ui/` (RULES.md R-A1, R-M6).

## Source and licence

Ported from [shadcn-ui/ui](https://github.com/shadcn-ui/ui), registry `new-york-v4`
(`apps/v4/registry/new-york-v4/ui/{button,badge,card,dialog,sheet}.tsx`), commit
`7d685c2bd1f478c9227ccf762c5724d98d15bbcd`.

```
MIT License

Copyright (c) 2023 shadcn

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## What changes against upstream

- Tailwind classes are replaced by design-system classes (`kl-*`) in `styles/`, built from tokens.
  No Tailwind, no `tailwind-merge`: `cn` is `clsx`.
- `radix-ui` imports become the two installed packages, `@radix-ui/react-slot` and
  `@radix-ui/react-dialog`.
- Variants are the Kilo ones (`primary`, `pay`, tones...), not the upstream ones.
- No Portal: see `dialog.tsx`.

| File | Used by |
| --- | --- |
| `button.tsx` | `Button`, `IconButton` |
| `badge.tsx` | `Badge` |
| `card.tsx` | `ProductCard` |
| `dialog.tsx` | `Dialog` |
| `sheet.tsx` | `CartDrawer` |
