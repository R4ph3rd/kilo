/** EAN-13 of a weighed label: prefix 2, 5-digit item code, 6-digit value (cents or grams). */
export function labelCode(itemCode, value) {
  const body = `2${itemCode}${String(value).padStart(6, '0')}`;
  const sum = [...body].reduce((a, d, i) => a + Number(d) * (i % 2 ? 3 : 1), 0);
  return `${body}${(10 - (sum % 10)) % 10}`;
}
