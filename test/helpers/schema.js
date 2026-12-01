// A small JSON Schema checker: enough for the keywords the passport schema uses.
export function validate(schema, value, path = '$', errors = []) {
  if ('const' in schema && value !== schema.const) errors.push(`${path}: expected ${schema.const}`);
  if (schema.enum && !schema.enum.includes(value)) errors.push(`${path}: not in enum`);
  if (schema.type) {
    const types = [].concat(schema.type);
    const is = (t) => (t === 'null' ? value === null : t === 'array' ? Array.isArray(value) : t === 'integer' ? Number.isInteger(value) : t === 'number' ? typeof value === 'number' : t === 'object' ? value !== null && typeof value === 'object' && !Array.isArray(value) : typeof value === t);
    if (!types.some(is)) { errors.push(`${path}: expected ${types.join(' or ')}, got ${JSON.stringify(value)}`.slice(0, 160)); return errors; }
  }
  if (value === null) return errors;
  if (schema.pattern && typeof value === 'string' && !new RegExp(schema.pattern).test(value)) errors.push(`${path}: pattern`);
  if (schema.required && typeof value === 'object') for (const k of schema.required) if (!(k in value)) errors.push(`${path}: missing ${k}`);
  if (schema.properties && typeof value === 'object' && !Array.isArray(value)) for (const [k, s] of Object.entries(schema.properties)) if (k in value) validate(s, value[k], `${path}.${k}`, errors);
  if (schema.additionalProperties && typeof schema.additionalProperties === 'object' && typeof value === 'object') for (const [k, v] of Object.entries(value)) if (!schema.properties || !(k in schema.properties)) validate(schema.additionalProperties, v, `${path}.${k}`, errors);
  if (schema.items && Array.isArray(value)) value.forEach((v, i) => validate(schema.items, v, `${path}[${i}]`, errors));
  return errors;
}
