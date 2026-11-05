/**
 * Validate request parts with Zod schemas. Parsed (coerced, defaulted) values are
 * stored on `req.valid` because Express 5 makes `req.query` read-only.
 *
 *   router.get('/', validate({ query: listQuery }), handler)
 */
export function validate(schemas) {
  return (req, _res, next) => {
    req.valid ??= {};
    for (const part of ['params', 'query', 'body']) {
      if (!schemas[part]) continue;
      // Throws ZodError, which the error handler turns into a VALIDATION_ERROR response.
      req.valid[part] = schemas[part].parse(req[part] ?? {});
    }
    next();
  };
}
