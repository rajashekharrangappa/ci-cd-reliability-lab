'use strict';

class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.details = details || undefined;
  }
}

const badRequest = (message, details) => new HttpError(400, message, details);
const notFound = (message = 'Not found') => new HttpError(404, message);
const conflict = (message, details) => new HttpError(409, message, details);
const methodNotAllowed = () => new HttpError(405, 'Method not allowed');
const payloadTooLarge = () => new HttpError(413, 'Payload too large');

module.exports = { HttpError, badRequest, notFound, conflict, methodNotAllowed, payloadTooLarge };
