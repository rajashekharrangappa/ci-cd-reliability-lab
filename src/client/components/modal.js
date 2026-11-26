'use strict';

var dom = require('../lib/dom');

/** Opens a modal dialog; resolves with the form values or null when dismissed. */
function openForm(options) {
  return new Promise(function (resolve) {
    var form = dom.h('form', { className: 'modal', role: 'dialog', 'aria-modal': 'true' });
    var backdrop = dom.h('div', { className: 'modal-backdrop' }, form);

    function close(result) {
      document.removeEventListener('keydown', onKey);
      if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop);
      resolve(result);
    }
    function onKey(e) {
      if (e.key === 'Escape') close(null);
    }

    dom.append(form, [
      dom.h('h2', null, options.title),
      options.fields.map(function (field) {
        var id = 'field-' + field.name;
        var input;
        if (field.options) {
          input = dom.h('select', { id: id, name: field.name, required: field.required || null },
            field.options.map(function (opt) {
              return dom.h('option', { value: opt.value, selected: opt.value === field.value || null }, opt.label);
            }));
        } else if (field.multiline) {
          input = dom.h('textarea', { id: id, name: field.name, rows: 3 }, field.value || '');
        } else {
          input = dom.h('input', { id: id, name: field.name, type: field.type || 'text', value: field.value || '', required: field.required || null });
        }
        return dom.h('div', { className: 'field' }, [dom.h('label', { for: id }, field.label), input]);
      }),
      dom.h('div', { className: 'actions' }, [
        dom.h('button', { type: 'button', onclick: function () { close(null); } }, 'Cancel'),
        dom.h('button', { type: 'submit', className: 'primary' }, options.submitLabel || 'Save'),
      ]),
    ]);

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var values = {};
      options.fields.forEach(function (field) {
        values[field.name] = form.elements[field.name].value;
      });
      close(values);
    });
    backdrop.addEventListener('click', function (e) {
      if (e.target === backdrop) close(null);
    });
    document.addEventListener('keydown', onKey);
    document.body.appendChild(backdrop);
    var first = form.querySelector('input, select, textarea');
    if (first) first.focus();
  });
}

module.exports = { openForm: openForm };
