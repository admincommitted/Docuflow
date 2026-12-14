/** Success answers: { success: true, message?, data }. */
export const ApiResponse = {
  success(res, data, message, statusCode = 200) {
    return res.status(statusCode).json({ success: true, ...(message && { message }), data });
  },

  created(res, data, message) {
    return ApiResponse.success(res, data, message, 201);
  },

  noContent(res) {
    return res.status(204).end();
  },
};
