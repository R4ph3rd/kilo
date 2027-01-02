# Design system changelog

## Unreleased

### Breaking

- Figma component sets: the `story` variant property is removed. Variants are now the component's real props, plus `Exemple` for the drawings no prop gives. Figma files built before this change must be rebuilt: instances that select a variant by `story` do not carry over.
