export function findMatchingPreset<S extends object, T extends { style: Partial<S> }>(
  options: readonly T[],
  state: S,
) {
  return options.find(({ style }) => Object.entries(style).every(
    ([key, expected]) => state[key as keyof S] === expected,
  ));
}

export function getPresetSections<T extends { value: string }>(
  options: readonly T[],
  slotValue: string | undefined,
) {
  const featured = options.slice(0, 3);
  const featuredValues = new Set(featured.map((option) => option.value));
  const replaceable = options.find((option) => option.value === slotValue && !featuredValues.has(option.value))
    ?? options.slice(3).find((option) => !featuredValues.has(option.value));

  if (replaceable) featured.push(replaceable);

  const overflowValues = new Set(featured.map((option) => option.value));
  const overflow = options.filter((option) => !overflowValues.has(option.value));

  return { featured, overflow };
}

export function getInitialSlotValue<T extends string>(
  options: readonly { value: T }[],
  selectedValue: T | undefined,
) {
  return getPresetSections(options, selectedValue).featured[3]?.value;
}

export function getSlotValueOnCollapse<T extends string>(
  value: T | undefined,
  overflow: readonly { value: T }[],
) {
  return value !== undefined && overflow.some((option) => option.value === value)
    ? value
    : undefined;
}
