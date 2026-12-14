'use strict';

const fs = require('fs');
const path = require('path');

/**
 * Tiny JSON file store used for settings, queue, history and downloads.
 */
class JsonStore {
  constructor(dir, name, defaults = {}) {
    this.file = path.join(dir, name);
    this.defaults = defaults;
    this.data = this._load();
    this._timer = null;
  }

  _load() {
    try {
      const raw = fs.readFileSync(this.file, 'utf8');
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        return Array.isArray(this.defaults) ? parsed : { ...this.defaults, ...parsed };
      }
    } catch (err) {
      // file missing or corrupt -> defaults
    }
    return Array.isArray(this.defaults) ? [...this.defaults] : { ...this.defaults };
  }

  get() {
    return this.data;
  }

  set(value) {
    this.data = value;
    this.save();
    return this.data;
  }

  patch(partial) {
    if (Array.isArray(this.data)) {
      this.data = partial;
    } else {
      this.data = { ...this.data, ...partial };
    }
    this.save();
    return this.data;
  }

  save() {
    clearTimeout(this._timer);
    this._timer = setTimeout(() => this.flush(), 120);
  }

  flush() {
    clearTimeout(this._timer);
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      const tmp = this.file + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2));
      fs.renameSync(tmp, this.file);
    } catch (err) {
      console.error('store save failed', this.file, err.message);
    }
  }
}

module.exports = { JsonStore };
