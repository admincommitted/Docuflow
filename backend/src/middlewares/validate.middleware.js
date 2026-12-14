const PARTS = ['params', 'query', 'body'];

/**
 * Checks the request with zod before the controller runs; the parsed values are in req.valid.
 *   router.post('/', validate({ body: loginBody }), login)
 * A bad request ends in errorHandler as a 400 with the field messages.
 */
export const validate = (schemas) => (req, res, next) => {
  req.valid = {};
  for (const part of PARTS) {
    if (schemas[part]) req.valid[part] = schemas[part].parse(req[part] ?? {});
  }
  next();
};
