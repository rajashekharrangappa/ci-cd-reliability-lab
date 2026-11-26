/*!
 * tiny-emitter-lite 2.1.0 (vendored)
 * Minimal event emitter. Vendored to avoid a runtime npm dependency in the
 * browser bundle.
 */
'use strict';

function Emitter() {
  this._events = Object.create(null);
}

Emitter.prototype.on = function (name, handler) {
  (this._events[name] || (this._events[name] = [])).push(handler);
  var self = this;
  return function off() {
    self.off(name, handler);
  };
};

Emitter.prototype.once = function (name, handler) {
  var self = this;
  var off = this.on(name, function wrapped() {
    off();
    handler.apply(self, arguments);
  });
  return off;
};

Emitter.prototype.off = function (name, handler) {
  var list = this._events[name];
  if (!list) return;
  var index = list.indexOf(handler);
  if (index !== -1) list.splice(index, 1);
  if (!list.length) delete this._events[name];
};

Emitter.prototype.emit = function (name) {
  var list = this._events[name];
  if (!list) return 0;
  var args = Array.prototype.slice.call(arguments, 1);
  var handlers = list.slice();
  for (var i = 0; i < handlers.length; i++) handlers[i].apply(this, args);
  return handlers.length;
};

module.exports = Emitter;
