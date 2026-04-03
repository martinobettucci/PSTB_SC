export function stringifyJson(value) {
  return JSON.stringify(value, null, 2)
}

export function replaceTemplatePlaceholders(value, replacements) {
  if (Array.isArray(value)) {
    return value.map((entry) => replaceTemplatePlaceholders(entry, replacements))
  }

  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [
        key,
        replaceTemplatePlaceholders(entry, replacements),
      ]),
    )
  }

  if (typeof value === 'string') {
    return Object.entries(replacements).reduce(
      (nextValue, [placeholder, replacement]) =>
        nextValue.split(placeholder).join(replacement ?? ''),
      value,
    )
  }

  return value
}
